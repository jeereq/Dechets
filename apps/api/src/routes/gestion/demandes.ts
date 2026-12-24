import { apresTerminee } from '../../lib/dus.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerDroit, pagination } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { compterParCommune } from '../../lib/zones.js';
import { prisma } from '../../prisma.js';
import { alerterMenage } from '../../services/alertes.js';

const STATUTS = ['RECUE', 'PLANIFIEE', 'TERMINEE', 'ANNULEE'] as const;

export async function demandesGestion(app: FastifyInstance) {
  const voir = { preHandler: exigerDroit('demandes.voir') };
  const chef = { preHandler: exigerDroit('demandes.traiter') };
  const id = (request: unknown) => lire(z.object({ id: z.string().min(1) }), (request as { params: unknown }).params).id;

  const filtreDemandes = z.object({ statut: z.enum(STATUTS).optional(), communeSlug: z.string().trim().min(1).optional() });
  const statutDemandes = (statut?: (typeof STATUTS)[number]) => (statut ? { statut } : { statut: { in: ['RECUE' as const, 'PLANIFIEE' as const] } });

  app.get('/demandes', voir, async (request, reply) => {
    const { statut, communeSlug } = lire(filtreDemandes.passthrough(), request.query);
    const { take, skip, page, taille } = pagination(request.query);
    const where = { ...statutDemandes(statut), ...(communeSlug ? { menage: { commune: { slug: communeSlug } } } : {}) };
    const [total, demandes] = await Promise.all([prisma.demandeCollecte.count({ where }), prisma.demandeCollecte.findMany({
      where,
      orderBy: [{ statut: 'asc' }, { creeLe: 'asc' }, { id: 'asc' }],
      take,
      skip,
      include: {
        menage: {
          select: { id: true, nom: true, photo: true, code: true, telephone: true, avenue: true, parcelle: true, repere: true, commune: { select: { nom: true, slug: true } } },
        },
        equipe: { select: { id: true, nom: true } },
      },
    })]);
    return reply.send({ data: { elements: demandes, total, page, taille } });
  });

  /** Combien de demandes par commune (même filtre d'état) : pour choisir une zone. */
  app.get('/demandes/zones', voir, async (request, reply) => {
    const { statut } = lire(filtreDemandes, request.query);
    const lignes = await prisma.demandeCollecte.findMany({
      where: statutDemandes(statut),
      select: { menage: { select: { commune: { select: { slug: true, nom: true } } } } },
    });
    return reply.send({ data: compterParCommune(lignes.map((l) => l.menage.commune)) });
  });

  /** Fixe (ou deplace) le jour du passage et previent le menage. */
  app.post('/demandes/:id/planifier', chef, async (request, reply) => {
    const demandeId = id(request);
    const corps = lire(
      z.object({ datePlanifiee: z.coerce.date(), equipeId: z.string().min(1).nullable().optional() }),
      request.body,
    );

    const change = await prisma.demandeCollecte.updateMany({
      where: { id: demandeId, statut: { in: ['RECUE', 'PLANIFIEE'] } },
      data: {
        statut: 'PLANIFIEE',
        datePlanifiee: corps.datePlanifiee,
        ...(corps.equipeId !== undefined ? { equipeId: corps.equipeId } : {}),
      },
    });
    if (change.count === 0) throw new ErreurMetier(409, 'Cette demande ne peut plus être planifiée.');

    const demande = await prisma.demandeCollecte.findUniqueOrThrow({
      where: { id: demandeId },
      include: { menage: true },
    });
    const date = corps.datePlanifiee.toLocaleDateString(demande.menage.langue === 'EN' ? 'en-GB' : 'fr-FR', {
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
    void alerterMenage(demande.menage, 'demande_planifiee', { reference: demande.reference, date });
    return reply.send({ data: { id: demande.id, statut: demande.statut, datePlanifiee: demande.datePlanifiee } });
  });

  app.post('/demandes/:id/terminer', chef, async (request, reply) => {
    const demandeId = id(request);
    const change = await prisma.demandeCollecte.updateMany({
      where: { id: demandeId, statut: 'PLANIFIEE' },
      data: { statut: 'TERMINEE' },
    });
    if (change.count === 0) throw new ErreurMetier(409, 'Seule une demande planifiée peut être terminée.');
    const d = await prisma.demandeCollecte.findUniqueOrThrow({ where: { id: demandeId }, select: { menageId: true } });
    await apresTerminee([d.menageId]);
    return reply.send({ data: { id: demandeId, statut: 'TERMINEE' } });
  });

  /** Annulation par l'equipe : le cout est rendu au credit, comme pour le menage. */
  app.post('/demandes/:id/annuler', chef, async (request, reply) => {
    const demandeId = id(request);
    const demande = await prisma.$transaction(async (tx) => {
      const change = await tx.demandeCollecte.updateMany({
        where: { id: demandeId, statut: { in: ['RECUE', 'PLANIFIEE'] } },
        data: { statut: 'ANNULEE' },
      });
      if (change.count === 0) return null;
      const d = await tx.demandeCollecte.findUniqueOrThrow({ where: { id: demandeId } });
      // Rendu seulement ce qui a été payé (pris sur le crédit) ; un passage « payé après » n'a rien coûté.
      if (d.cout > 0 && d.regleeLe) await tx.menage.update({ where: { id: d.menageId }, data: { credit: { increment: d.cout } } });
      return d;
    });
    if (!demande) throw new ErreurMetier(409, 'Cette demande ne peut plus être annulée.');

    const menage = await prisma.menage.findUniqueOrThrow({ where: { id: demande.menageId } });
    void alerterMenage(menage, 'demande_annulee', { reference: demande.reference, montant: String(demande.cout), rendu: demande.regleeLe ? 'oui' : 'non' });
    return reply.send({ data: { id: demande.id, statut: 'ANNULEE' } });
  });
}
