import { etatMois, moisPayables } from '../../lib/abonnement.js';
import { dusDe } from '../../lib/dus.js';
import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { aDroit, agentDe, exigerDroit, pagination } from '../../lib/acces.js';
import { arrondir, corpsPosition } from '../../lib/position.js';
import { prochaineReference } from '../../lib/references.js';
import { equipePourAdresse } from '../../lib/secteurs.js';
import { telephoneSchema } from '../../lib/telephone.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';
import { alerterMenage } from '../../services/alertes.js';

const filtres = z.object({
  q: z.string().trim().max(80).optional(),
  communeSlug: z.string().trim().optional(),
  statut: z.enum(['A_VALIDER', 'ACTIF', 'SUSPENDU', 'RESILIE']).optional(),
});

/** Type d'abonné (ligne de la grille), prix convenu et rythme de passage. */
const champsAbonnement = {
  tarifId: z.string().min(1).nullable().optional(),
  prix: z.coerce.number().positive('Le prix doit être positif').max(1_000_000_000).nullable().optional(),
  prixDevise: z.string().trim().toUpperCase().min(3).max(6).nullable().optional(),
  evacuationsParSemaine: z.coerce.number().int().min(1, 'Au moins une évacuation par semaine').max(7).nullable().optional(),
  joursPassage: z.array(z.number().int().min(1).max(7)).max(7).optional(),
};

type Abonnement = {
  formule: 'PAR_PASSAGE' | 'MENSUELLE';
  tarifId?: string | null;
  prix?: number | null;
  prixDevise?: string | null;
  evacuationsParSemaine?: number | null;
  joursPassage?: number[];
};

/**
 * Vérifie et prépare le type d'abonné, le prix et le rythme de passage :
 * - le type est une ligne de la grille de la même formule (son libellé est recopié) ;
 * - le prix, prérempli depuis la grille, peut être négocié ; sa devise vient de la liste des devises ;
 * - en formule mensuelle, autant de jours que d'évacuations par semaine. En « par passage », pas de rythme.
 */
async function preparerAbonnement(a: Abonnement) {
  let typeAbonne: string | null | undefined;
  let prix = a.prix;
  let prixDevise = a.prixDevise;
  if (a.tarifId !== undefined) {
    if (a.tarifId === null) typeAbonne = null;
    else {
      const t = await prisma.tarif.findUnique({ where: { id: a.tarifId } });
      if (!t) throw new ErreurMetier(404, 'Type d’abonné introuvable dans la grille tarifaire.');
      if (t.formule !== a.formule) throw new ErreurMetier(400, 'Ce type d’abonné appartient à l’autre formule.');
      typeAbonne = t.nomFr;
      // Sans prix saisi, celui de la grille.
      if (prix == null) {
        prix = t.montant;
        prixDevise = t.deviseCode;
      }
    }
  }
  if (prix != null) {
    const code = prixDevise ?? 'CDF';
    const d = await prisma.devise.findUnique({ where: { code } });
    if (!d || !d.active) throw new ErreurMetier(400, `La devise ${code} n’est pas dans la liste des devises actives.`);
    prixDevise = code;
  } else if (a.prix === null) prixDevise = null;

  const jours = a.joursPassage ? [...new Set(a.joursPassage)].sort() : undefined;
  if (a.formule === 'PAR_PASSAGE') {
    return { typeAbonne, prix, prixDevise, evacuationsParSemaine: null, joursPassage: [] as number[] };
  }
  const n = a.evacuationsParSemaine;
  if (jours && jours.length && n != null && jours.length !== n) {
    throw new ErreurMetier(400, `Choisissez ${n} jour${n > 1 ? 's' : ''} de passage pour ${n} évacuation${n > 1 ? 's' : ''} par semaine.`);
  }
  return { typeAbonne, prix, prixDevise, evacuationsParSemaine: n ?? (jours?.length || undefined), joursPassage: jours };
}

const corpsMaj = z
  .object({
    statut: z.enum(['ACTIF', 'SUSPENDU', 'RESILIE']),
    equipeId: z.string().min(1).nullable(),
    formule: z.enum(['PAR_PASSAGE', 'MENSUELLE']),
    nom: z.string().trim().min(2).max(120),
    telephone: telephoneSchema,
    communeSlug: z.string().trim().min(1),
    quartier: z.string().trim().max(80).nullable(),
    avenue: z.string().trim().min(2, 'Le nom de l’avenue').max(120),
    parcelle: z.string().trim().min(1, 'Le numéro de parcelle').max(40),
    repere: z.string().trim().max(200).nullable(),
    langue: z.enum(['FR', 'EN']),
    alerteSms: z.boolean(),
    alerteWa: z.boolean(),
    /** Position placée ou corrigée sur la carte par le bureau (null : l'effacer). */
    position: corpsPosition.nullable(),
    ...champsAbonnement,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Rien à modifier');

const corpsCreation = z.object({
  nom: z.string().trim().min(2, 'Le nom du ménage').max(120),
  telephone: telephoneSchema,
  communeSlug: z.string().trim().min(1, 'Choisissez la commune'),
  quartier: z.string().trim().max(80).nullable().optional(),
  avenue: z.string().trim().min(2, 'Le nom de l’avenue').max(120),
  parcelle: z.string().trim().min(1, 'Le numéro de parcelle').max(40),
  repere: z.string().trim().max(200).nullable().optional(),
  formule: z.enum(['PAR_PASSAGE', 'MENSUELLE']).default('MENSUELLE'),
  ...champsAbonnement,
  equipeId: z.string().min(1).nullable().optional(),
  langue: z.enum(['FR', 'EN']).default('FR'),
  alerteSms: z.boolean().default(true),
  alerteWa: z.boolean().default(true),
});

const chiffresTel = (q: string) => q.replace(/\D/g, '').replace(/^(243|0)/, '');

export async function menagesGestion(app: FastifyInstance) {
  /**
   * Inscription faite par l'equipe (au bureau ou chez l'abonne). L'adresse est connue de la personne qui
   * enregistre : le compte est actif tout de suite, sans passer par la validation. L'abonne recoit un SMS
   * de bienvenue avec son numero. Seuls les chefs choisissent l'equipe de passage.
   */
  app.post('/menages', { preHandler: exigerDroit('abonnes.inscrire') }, async (request, reply) => {
    const agent = agentDe(request);
    const c = lire(corpsCreation, request.body);
    if (c.equipeId && !aDroit(request, 'abonnes.gerer')) throw new ErreurMetier(403, 'Seul un superviseur choisit l’équipe de passage.');

    const commune = await prisma.commune.findUnique({ where: { slug: c.communeSlug } });
    if (!commune) throw new ErreurMetier(404, 'Commune inconnue.');
    const abonnement = await preparerAbonnement(c);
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
            quartier: c.quartier || null,
            avenue: c.avenue,
            parcelle: c.parcelle,
            repere: c.repere || null,
            formule: c.formule,
            tarifId: c.tarifId ?? null,
            typeAbonne: abonnement.typeAbonne ?? null,
            prix: abonnement.prix ?? null,
            prixDevise: abonnement.prixDevise ?? null,
            evacuationsParSemaine: abonnement.evacuationsParSemaine ?? null,
            joursPassage: abonnement.joursPassage ?? [],
            langue: c.langue,
            alerteSms: c.alerteSms,
            alerteWa: c.alerteWa,
            // Sans équipe choisie : celle dont le secteur couvre l'adresse.
            equipeId: c.equipeId ?? (await equipePourAdresse(commune.id, c.quartier, c.avenue, tx)),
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

  app.get('/menages', { preHandler: exigerDroit('abonnes.voir') }, async (request, reply) => {
    const f = lire(filtres, request.query);
    const montants = aDroit(request, 'abonnes.montants');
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
              // « 0819 000 097 » ou « 243819… » : les numéros sont enregistrés en +243…
              ...(chiffresTel(f.q).length >= 4 ? [{ telephone: { contains: chiffresTel(f.q) } }] : []),
              { avenue: { contains: f.q, mode: 'insensitive' } },
              { quartier: { contains: f.q, mode: 'insensitive' } },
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
          quartier: m.quartier,
          avenue: m.avenue,
          parcelle: m.parcelle,
          formule: m.formule,
          typeAbonne: m.typeAbonne,
          // Sans le droit « voir les montants », ni prix ni crédit ne quittent le serveur.
          prix: montants ? m.prix : null,
          prixDevise: montants ? m.prixDevise : null,
          credit: montants ? m.credit : null,
          statut: m.statut,
          equipe: m.equipe,
          creeLe: m.creeLe,
          valideLe: m.valideLe,
          aPosition: m.latitude !== null && m.longitude !== null,
          inscritSurTerrain: m.inscritParId !== null,
        })),
      },
    });
  });

  /** La carte des abonnés : ceux dont la position est connue, et combien n'en ont pas encore. */
  app.get('/menages/carte', { preHandler: exigerDroit('abonnes.voir') }, async (request, reply) => {
    const f = lire(filtres.pick({ statut: true, communeSlug: true }).extend({ equipeId: z.string().min(1).optional() }), request.query);
    const where: Prisma.MenageWhereInput = {
      ...(f.statut ? { statut: f.statut } : { statut: { not: 'RESILIE' } }),
      ...(f.communeSlug ? { commune: { slug: f.communeSlug } } : {}),
      ...(f.equipeId ? { equipeId: f.equipeId === 'aucune' ? null : f.equipeId } : {}),
    };
    const [points, sansPosition] = await Promise.all([
      prisma.menage.findMany({
        where: { ...where, latitude: { not: null }, longitude: { not: null } },
        take: 5000,
        select: {
          id: true,
          code: true,
          nom: true,
          statut: true,
          avenue: true,
          parcelle: true,
          latitude: true,
          longitude: true,
          positionSource: true,
          equipe: { select: { id: true, nom: true } },
          commune: { select: { nom: true } },
        },
      }),
      prisma.menage.count({ where: { ...where, OR: [{ latitude: null }, { longitude: null }] } }),
    ]);
    return reply.send({ data: { points, sansPosition } });
  });

  /** Combien d'abonnés par commune (même filtre d'état) : pour choisir une zone. */
  app.get('/menages/zones', { preHandler: exigerDroit('abonnes.voir') }, async (request, reply) => {
    const { statut } = lire(filtres.pick({ statut: true }), request.query);
    const groupes = await prisma.menage.groupBy({ by: ['communeId'], where: statut ? { statut } : {}, _count: { _all: true } });
    const communes = await prisma.commune.findMany({ where: { id: { in: groupes.map((g) => g.communeId) } }, select: { id: true, slug: true, nom: true } });
    const nombre = new Map(groupes.map((g) => [g.communeId, g._count._all]));
    return reply.send({
      data: communes.map((c) => ({ slug: c.slug, nom: c.nom, nombre: nombre.get(c.id) ?? 0 })).sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom)),
    });
  });

  app.get('/menages/:id', { preHandler: exigerDroit('abonnes.voir') }, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const m = await prisma.menage.findUnique({
      where: { id },
      include: {
        commune: { select: { nom: true, slug: true, statut: true } },
        equipe: { select: { id: true, nom: true } },
        inscritPar: { select: { nom: true } },
        demandes: { orderBy: { creeLe: 'desc' }, take: 15 },
        paiements: { orderBy: { creeLe: 'desc' }, take: 15 },
        passages: { orderBy: { date: 'desc' }, take: 15 },
        notifications: { orderBy: { creeLe: 'desc' }, take: 10 },
        _count: { select: { appareils: true } },
      },
    });
    if (!m) throw new ErreurMetier(404, 'Abonné introuvable.');
    const dus = await dusDe(m.id);
    // Abonné mensuel : l'état de ses derniers mois (payé, en cours, à payer).
    const moisAbonnement = m.formule === 'MENSUELLE' ? await etatMois(m.id, moisPayables()) : [];
    if (!aDroit(request, 'abonnes.montants')) {
      return reply.send({
        data: { ...m, prix: null, prixDevise: null, credit: null, moisAbonnement, paiements: m.paiements.map((p) => ({ ...p, montant: null, montantDevise: null })) },
      });
    }
    return reply.send({ data: { ...m, moisAbonnement, dus: { aPayer: dus.aPayer, aVenir: dus.aVenir, finDeMois: dus.finDeMois } } });
  });

  app.patch('/menages/:id', { preHandler: exigerDroit('abonnes.gerer') }, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const corps = lire(corpsMaj, request.body);
    if (corps.equipeId) {
      const equipe = await prisma.equipe.findUnique({ where: { id: corps.equipeId } });
      if (!equipe) throw new ErreurMetier(404, 'Équipe introuvable');
    }
    const actuel = await prisma.menage.findUnique({ where: { id }, select: { formule: true, evacuationsParSemaine: true, joursPassage: true, telephone: true } });
    if (!actuel) throw new ErreurMetier(404, 'Abonné introuvable.');
    const { tarifId, prix, prixDevise, evacuationsParSemaine, joursPassage, position, communeSlug, telephone, ...simples } = corps;
    let communeId: string | undefined;
    if (communeSlug) {
      const commune = await prisma.commune.findUnique({ where: { slug: communeSlug }, select: { id: true } });
      if (!commune) throw new ErreurMetier(404, 'Commune inconnue.');
      communeId = commune.id;
    }
    const nouveauTel = telephone && telephone !== actuel.telephone ? telephone : undefined;
    if (nouveauTel && (await prisma.menage.findUnique({ where: { telephone: nouveauTel }, select: { id: true } }))) {
      throw new ErreurMetier(409, 'Ce numéro de téléphone a déjà un compte d’abonné.');
    }
    const formule = corps.formule ?? actuel.formule;
    const touche = [tarifId, prix, prixDevise, evacuationsParSemaine, joursPassage].some((v) => v !== undefined) || corps.formule !== undefined;
    const abonnement = touche
      ? await preparerAbonnement({
          formule,
          tarifId,
          prix,
          prixDevise,
          evacuationsParSemaine: evacuationsParSemaine !== undefined ? evacuationsParSemaine : actuel.evacuationsParSemaine,
          joursPassage: joursPassage ?? actuel.joursPassage,
        })
      : null;
    try {
      const m = await prisma.menage.update({
        where: { id },
        data: {
          ...simples,
          ...(communeId ? { communeId } : {}),
          ...(nouveauTel ? { telephone: nouveauTel, telephoneModifieLe: new Date() } : {}),
          ...(position === null
            ? { latitude: null, longitude: null, positionLe: null, positionSource: null }
            : position
              ? { latitude: arrondir(position.latitude), longitude: arrondir(position.longitude), positionLe: new Date(), positionSource: 'BUREAU' as const }
              : {}),
          ...(abonnement
            ? {
                ...(tarifId !== undefined ? { tarifId, typeAbonne: abonnement.typeAbonne ?? null } : {}),
                ...(abonnement.prix !== undefined ? { prix: abonnement.prix, prixDevise: abonnement.prixDevise ?? null } : {}),
                evacuationsParSemaine: abonnement.evacuationsParSemaine ?? null,
                ...(abonnement.joursPassage ? { joursPassage: abonnement.joursPassage } : {}),
              }
            : {}),
        },
      });
      // Nouveau numéro : le mot de passe suit l'abonné (s'il n'existe pas déjà pour ce numéro).
      if (nouveauTel) {
        const ancien = await prisma.identifiant.findUnique({ where: { telephone: actuel.telephone } });
        if (ancien && !(await prisma.identifiant.findUnique({ where: { telephone: nouveauTel } }))) {
          await prisma.identifiant.update({ where: { telephone: actuel.telephone }, data: { telephone: nouveauTel } });
        }
      }
      return reply.send({ data: { id: m.id, statut: m.statut, equipeId: m.equipeId, formule: m.formule } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        throw new ErreurMetier(404, 'Abonné introuvable.');
      }
      throw e;
    }
  });

  /**
   * Supprimer un abonné : seulement s'il n'a encore rien (ni paiement, ni passage, ni demande, ni achat) ;
   * sinon on le résilie, pour garder son historique et la comptabilité.
   */
  app.delete('/menages/:id', { preHandler: exigerDroit('abonnes.gerer') }, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const m = await prisma.menage.findUnique({
      where: { id },
      select: { id: true, telephone: true, _count: { select: { paiements: true, passages: true, demandes: true, ventes: true, avis: true } } },
    });
    if (!m) throw new ErreurMetier(404, 'Abonné introuvable.');
    const c = m._count;
    if (c.paiements + c.passages + c.demandes + c.ventes + c.avis > 0) {
      throw new ErreurMetier(409, 'Cet abonné a déjà un historique (paiements, passages ou demandes) : résiliez-le au lieu de le supprimer.');
    }
    // Le mot de passe est rangé par numéro : on le garde si un membre du personnel a le même numéro.
    const aussiPersonnel = (await prisma.personnel.count({ where: { telephone: m.telephone } })) > 0;
    await prisma.$transaction([
      prisma.notification.deleteMany({ where: { menageId: id } }),
      prisma.menage.delete({ where: { id } }),
      ...(aussiPersonnel
        ? []
        : [prisma.identifiant.deleteMany({ where: { telephone: m.telephone } }), prisma.codeConnexion.deleteMany({ where: { telephone: m.telephone } })]),
    ]);
    return reply.send({ data: { supprime: true } });
  });

  /**
   * Validation d'un compte cree par l'abonne : l'equipe a verifie l'adresse. Ouvert aux superviseurs et a
   * la direction. Dans une commune pas encore desservie le compte est valide quand meme : le service
   * demarrera a l'ouverture de la commune, et l'abonne en est prevenu.
   */
  app.post('/menages/:id/valider', { preHandler: exigerDroit('abonnes.gerer') }, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const { equipeId } = lire(z.object({ equipeId: z.string().min(1).nullable().optional() }), request.body ?? {});

    const m = await prisma.menage.findUnique({ where: { id }, include: { commune: { select: { nom: true, statut: true } } } });
    if (!m) throw new ErreurMetier(404, 'Abonné introuvable.');
    if (m.statut !== 'A_VALIDER') throw new ErreurMetier(409, "Ce compte n'attend pas de validation.");
    if (equipeId && !(await prisma.equipe.findUnique({ where: { id: equipeId } }))) {
      throw new ErreurMetier(404, 'Équipe introuvable');
    }

    const maj = await prisma.menage.update({
      where: { id },
      data: {
        statut: 'ACTIF',
        valideLe: new Date(),
        // Sans équipe choisie ni déjà rattachée : celle dont le secteur couvre l'adresse.
        ...(equipeId ? { equipeId } : m.equipeId ? {} : { equipeId: await equipePourAdresse(m.communeId, m.quartier, m.avenue) }),
      },
    });
    void alerterMenage(maj, 'compte_valide', {
      code: m.code,
      commune: m.commune.nom,
      desservie: m.commune.statut === 'OUVERTE' ? 'oui' : 'non',
    });
    return reply.send({ data: { id: maj.id, statut: maj.statut, valideLe: maj.valideLe, communeDesservie: m.commune.statut === 'OUVERTE' } });
  });

  /** Refus : l'adresse est introuvable ou fausse. Le compte est clos et l'abonne est prevenu, avec le motif. */
  app.post('/menages/:id/refuser', { preHandler: exigerDroit('abonnes.gerer') }, async (request, reply) => {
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
