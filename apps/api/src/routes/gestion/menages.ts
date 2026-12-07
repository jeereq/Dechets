import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { agentDe, estChef, exigerPoste, pagination } from '../../lib/acces.js';
import { prochaineReference } from '../../lib/references.js';
import { telephoneSchema } from '../../lib/telephone.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';
import { alerterMenage } from '../../services/alertes.js';

const filtres = z.object({
  q: z.string().trim().max(80).optional(),
  communeSlug: z.string().trim().optional(),
  statut: z.enum(['A_VALIDER', 'ACTIF', 'SUSPENDU', 'RESILIE']).optional(),
});

const corpsMaj = z
  .object({
    statut: z.enum(['ACTIF', 'SUSPENDU', 'RESILIE']),
    equipeId: z.string().min(1).nullable(),
    formule: z.enum(['PAR_PASSAGE', 'MENSUELLE']),
    nom: z.string().trim().min(2).max(120),
    repere: z.string().trim().max(200).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Rien a modifier');

const corpsCreation = z.object({
  nom: z.string().trim().min(2, 'Le nom du ménage').max(120),
  telephone: telephoneSchema,
  communeSlug: z.string().trim().min(1, 'Choisissez la commune'),
  avenue: z.string().trim().min(2, 'Le nom de l’avenue').max(120),
  parcelle: z.string().trim().min(1, 'Le numéro de parcelle').max(40),
  repere: z.string().trim().max(200).nullable().optional(),
  formule: z.enum(['PAR_PASSAGE', 'MENSUELLE']).default('MENSUELLE'),
  equipeId: z.string().min(1).nullable().optional(),
  langue: z.enum(['FR', 'EN']).default('FR'),
  alerteSms: z.boolean().default(true),
  alerteWa: z.boolean().default(true),
});

export async function menagesGestion(app: FastifyInstance) {
  /**
   * Inscription faite par l'equipe (au bureau ou chez l'abonne). L'adresse est connue de la personne qui
   * enregistre : le compte est actif tout de suite, sans passer par la validation. L'abonne recoit un SMS
   * de bienvenue avec son numero. Seuls les chefs choisissent l'equipe de passage.
   */
  app.post('/menages', async (request, reply) => {
    const agent = agentDe(request);
    const c = lire(corpsCreation, request.body);
    if (c.equipeId && !estChef(agent.poste)) throw new ErreurMetier(403, 'Seul un superviseur choisit l’équipe de passage.');

    const commune = await prisma.commune.findUnique({ where: { slug: c.communeSlug } });
    if (!commune) throw new ErreurMetier(404, 'Commune inconnue.');
    if (c.equipeId && !(await prisma.equipe.findUnique({ where: { id: c.equipeId } }))) throw new ErreurMetier(404, 'Équipe introuvable.');

    let menage;
    try {
      menage = await prisma.$transaction(async (tx) =>
        tx.menage.create({
          data: {
            code: await prochaineReference(tx, 'MN'),
            nom: c.nom,
            telephone: c.telephone,
            communeId: commune.id,
            avenue: c.avenue,
            parcelle: c.parcelle,
            repere: c.repere || null,
            formule: c.formule,
            langue: c.langue,
            alerteSms: c.alerteSms,
            alerteWa: c.alerteWa,
            equipeId: c.equipeId ?? null,
            statut: 'ACTIF',
            valideLe: new Date(),
            attendOuverture: commune.statut !== 'OUVERTE',
          },
        }),
      );
    } catch (erreur) {
      if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === 'P2002') {
        throw new ErreurMetier(409, 'Ce numéro de téléphone a déjà un compte d’abonné.');
      }
      throw erreur;
    }
    if (commune.statut === 'FERMEE') {
      await prisma.commune.update({ where: { id: commune.id }, data: { statut: 'DEMANDES_RECUES' } });
    }
    void alerterMenage(menage, 'bienvenue', { nom: menage.nom, code: menage.code });
    return reply.status(201).send({
      data: { id: menage.id, code: menage.code, communeDesservie: commune.statut === 'OUVERTE' },
    });
  });

  app.get('/menages', async (request, reply) => {
    const f = lire(filtres, request.query);
    const { take, skip, page, taille } = pagination(request.query);

    const where: Prisma.MenageWhereInput = {
      ...(f.statut ? { statut: f.statut } : {}),
      ...(f.communeSlug ? { commune: { slug: f.communeSlug } } : {}),
      ...(f.q
        ? {
            OR: [
              { nom: { contains: f.q, mode: 'insensitive' } },
              { code: { contains: f.q, mode: 'insensitive' } },
              { telephone: { contains: f.q.replace(/\s/g, '') } },
              { avenue: { contains: f.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, aValider, lignes] = await Promise.all([
      prisma.menage.count({ where }),
      prisma.menage.count({ where: { statut: 'A_VALIDER' } }),
      prisma.menage.findMany({
        where,
        orderBy: { creeLe: 'desc' },
        take,
        skip,
        include: { commune: { select: { nom: true, slug: true } }, equipe: { select: { id: true, nom: true } } },
      }),
    ]);

    return reply.send({
      data: {
        total,
        /** Comptes qui attendent la validation de l'equipe, quel que soit le filtre. */
        aValider,
        page,
        taille,
        elements: lignes.map((m) => ({
          id: m.id,
          code: m.code,
          nom: m.nom,
          telephone: m.telephone,
          commune: m.commune,
          avenue: m.avenue,
          parcelle: m.parcelle,
          formule: m.formule,
          credit: m.credit,
          statut: m.statut,
          equipe: m.equipe,
          creeLe: m.creeLe,
          valideLe: m.valideLe,
        })),
      },
    });
  });

  /** Combien d'abonnés par commune (même filtre d'état) : pour choisir une zone. */
  app.get('/menages/zones', async (request, reply) => {
    const { statut } = lire(filtres.pick({ statut: true }), request.query);
    const groupes = await prisma.menage.groupBy({ by: ['communeId'], where: statut ? { statut } : {}, _count: { _all: true } });
    const communes = await prisma.commune.findMany({ where: { id: { in: groupes.map((g) => g.communeId) } }, select: { id: true, slug: true, nom: true } });
    const nombre = new Map(groupes.map((g) => [g.communeId, g._count._all]));
    return reply.send({
      data: communes.map((c) => ({ slug: c.slug, nom: c.nom, nombre: nombre.get(c.id) ?? 0 })).sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom)),
    });
  });

  app.get('/menages/:id', async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const m = await prisma.menage.findUnique({
      where: { id },
      include: {
        commune: { select: { nom: true, slug: true, statut: true } },
        equipe: { select: { id: true, nom: true } },
        demandes: { orderBy: { creeLe: 'desc' }, take: 15 },
        paiements: { orderBy: { creeLe: 'desc' }, take: 15 },
        passages: { orderBy: { date: 'desc' }, take: 15 },
        notifications: { orderBy: { creeLe: 'desc' }, take: 10 },
      },
    });
    if (!m) throw new ErreurMetier(404, 'Abonné introuvable.');
    return reply.send({ data: m });
  });

  app.patch('/menages/:id', { preHandler: exigerPoste('SUPERVISEUR') }, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const corps = lire(corpsMaj, request.body);
    if (corps.equipeId) {
      const equipe = await prisma.equipe.findUnique({ where: { id: corps.equipeId } });
      if (!equipe) throw new ErreurMetier(404, 'Equipe introuvable');
    }
    try {
      const m = await prisma.menage.update({ where: { id }, data: corps });
      return reply.send({ data: { id: m.id, statut: m.statut, equipeId: m.equipeId, formule: m.formule } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        throw new ErreurMetier(404, 'Abonné introuvable.');
      }
      throw e;
    }
  });

  /**
   * Validation d'un compte cree par l'abonne : l'equipe a verifie l'adresse. Ouvert aux superviseurs et a
   * la direction. Dans une commune pas encore desservie le compte est valide quand meme : le service
   * demarrera a l'ouverture de la commune, et l'abonne en est prevenu.
   */
  app.post('/menages/:id/valider', { preHandler: exigerPoste('SUPERVISEUR') }, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const { equipeId } = lire(z.object({ equipeId: z.string().min(1).nullable().optional() }), request.body ?? {});

    const m = await prisma.menage.findUnique({ where: { id }, include: { commune: { select: { nom: true, statut: true } } } });
    if (!m) throw new ErreurMetier(404, 'Abonné introuvable.');
    if (m.statut !== 'A_VALIDER') throw new ErreurMetier(409, "Ce compte n'attend pas de validation.");
    if (equipeId && !(await prisma.equipe.findUnique({ where: { id: equipeId } }))) {
      throw new ErreurMetier(404, 'Equipe introuvable');
    }

    const maj = await prisma.menage.update({
      where: { id },
      data: { statut: 'ACTIF', valideLe: new Date(), ...(equipeId ? { equipeId } : {}) },
    });
    void alerterMenage(maj, 'compte_valide', {
      code: m.code,
      commune: m.commune.nom,
      desservie: m.commune.statut === 'OUVERTE' ? 'oui' : 'non',
    });
    return reply.send({ data: { id: maj.id, statut: maj.statut, valideLe: maj.valideLe, communeDesservie: m.commune.statut === 'OUVERTE' } });
  });

  /** Refus : l'adresse est introuvable ou fausse. Le compte est clos et l'abonne est prevenu, avec le motif. */
  app.post('/menages/:id/refuser', { preHandler: exigerPoste('SUPERVISEUR') }, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const { motif } = lire(z.object({ motif: z.string().trim().max(160).optional() }), request.body ?? {});

    const m = await prisma.menage.findUnique({ where: { id } });
    if (!m) throw new ErreurMetier(404, 'Abonné introuvable.');
    if (m.statut !== 'A_VALIDER') throw new ErreurMetier(409, "Ce compte n'attend pas de validation.");

    const maj = await prisma.menage.update({ where: { id }, data: { statut: 'RESILIE', attendOuverture: false } });
    void alerterMenage(maj, 'compte_refuse', { code: m.code, motif: motif ?? '' });
    return reply.send({ data: { id: maj.id, statut: maj.statut } });
  });
}
