import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../../env.js';
import { exigerDroit, pagination } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';
import { alerterMenage } from '../../services/alertes.js';
import { envoyerSms } from '../../services/notifications.js';

export async function zonesGestion(app: FastifyInstance) {
  const voir = { preHandler: exigerDroit('zones.voir') };
  const chef = { preHandler: exigerDroit('zones.gerer') };

  app.get('/communes', { preHandler: exigerDroit('zones.voir', 'tournees.gerer', 'zones.gerer') }, async (_request, reply) => {
    const [communes, leads, inscrits] = await Promise.all([
      prisma.commune.findMany({ orderBy: { nom: 'asc' }, include: { _count: { select: { menages: true } } } }),
      prisma.lead.groupBy({ by: ['communeId'], where: { prevenuLe: null }, _count: { _all: true } }),
      prisma.menage.groupBy({ by: ['communeId'], where: { attendOuverture: true }, _count: { _all: true } }),
    ]);
    // « A prevenir » = les numeros laisses + les abonnes inscrits avant l'ouverture.
    const enAttente = new Map<string, number>();
    for (const l of leads) enAttente.set(l.communeId, (enAttente.get(l.communeId) ?? 0) + l._count._all);
    for (const m of inscrits) enAttente.set(m.communeId, (enAttente.get(m.communeId) ?? 0) + m._count._all);
    return reply.send({
      data: communes.map((c) => ({
        slug: c.slug,
        nom: c.nom,
        statut: c.statut,
        ouverteLe: c.ouverteLe,
        menages: c._count.menages,
        leadsEnAttente: enAttente.get(c.id) ?? 0,
      })),
    });
  });

  app.patch('/communes/:slug', chef, async (request, reply) => {
    const { slug } = lire(z.object({ slug: z.string().min(1) }), request.params);
    const { statut } = lire(z.object({ statut: z.enum(['OUVERTE', 'DEMANDES_RECUES', 'FERMEE']) }), request.body);
    const commune = await prisma.commune.findUnique({ where: { slug } });
    if (!commune) throw new ErreurMetier(404, 'Commune inconnue');
    await prisma.commune.update({
      where: { slug },
      data: { statut, ...(statut === 'OUVERTE' && !commune.ouverteLe ? { ouverteLe: new Date() } : {}) },
    });
    return reply.send({ data: { slug, statut } });
  });

  /** Previent par SMS ceux qui avaient laisse leur numero, et les abonnes inscrits avant l'ouverture. */
  app.post('/communes/:slug/prevenir', chef, async (request, reply) => {
    const { slug } = lire(z.object({ slug: z.string().min(1) }), request.params);
    const commune = await prisma.commune.findUnique({ where: { slug } });
    if (!commune) throw new ErreurMetier(404, 'Commune inconnue');
    if (commune.statut !== 'OUVERTE') {
      throw new ErreurMetier(409, "Ouvrez d'abord la commune avant de prévenir les personnes en attente.");
    }

    const leads = await prisma.lead.findMany({ where: { communeId: commune.id, prevenuLe: null } });
    let envoyes = 0;
    let echecs = 0;
    for (const lead of leads) {
      const texte = `BENIME : nous passons maintenant a ${commune.nom}. Inscrivez-vous : ${env.SITE_URL}/fr/espace`;
      const resultat = await envoyerSms({ telephone: lead.telephone, texte });
      if (resultat.envoye) {
        envoyes++;
        await prisma.lead.update({ where: { id: lead.id }, data: { prevenuLe: new Date() } });
      } else {
        echecs++;
      }
    }

    // Les abonnes deja inscrits (compte a valider ou actif) : message dans leur langue, avec leurs preferences d'alerte.
    const inscrits = await prisma.menage.findMany({ where: { communeId: commune.id, attendOuverture: true } });
    for (const m of inscrits) {
      await alerterMenage(m, 'commune_ouverte', { commune: commune.nom, code: m.code, valide: m.statut === 'ACTIF' ? 'oui' : 'non' });
      await prisma.menage.update({ where: { id: m.id }, data: { attendOuverture: false } });
      envoyes++;
    }
    return reply.send({ data: { envoyes, echecs } });
  });

  app.get('/leads', voir, async (_request, reply) => {
    const leads = await prisma.lead.findMany({
      where: { prevenuLe: null },
      orderBy: { creeLe: 'desc' },
      take: 200,
      include: { commune: { select: { nom: true, slug: true } } },
    });
    return reply.send({ data: leads });
  });

  app.get('/contacts', voir, async (request, reply) => {
    const { take, skip, page, taille } = pagination(request.query);
    const [total, aTraiter, messages] = await Promise.all([
      prisma.messageContact.count(),
      prisma.messageContact.count({ where: { traiteLe: null } }),
      prisma.messageContact.findMany({ orderBy: [{ traiteLe: { sort: 'asc', nulls: 'first' } }, { creeLe: 'desc' }, { id: 'asc' }], take, skip }),
    ]);
    return reply.send({ data: { elements: messages, total, aTraiter, page, taille } });
  });

  app.post('/contacts/:id/traiter', voir, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const change = await prisma.messageContact.updateMany({ where: { id, traiteLe: null }, data: { traiteLe: new Date() } });
    if (change.count === 0) throw new ErreurMetier(409, 'Ce message est déjà traité.');
    return reply.send({ data: { id } });
  });
}
