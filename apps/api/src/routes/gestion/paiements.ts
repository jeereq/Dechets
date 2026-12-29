import { aDroit } from '../../lib/acces.js';
import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { exigerDroit, pagination } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';
import { confirmerPaiement, echouerPaiement } from '../../services/paiements.js';

const filtres = z.object({
  statut: z.enum(['EN_ATTENTE', 'RECU', 'A_RAPPROCHER', 'ECHEC', 'A_VERIFIER']).optional(),
  mode: z.enum(['AIRTEL_MONEY', 'ORANGE_MONEY', 'M_PESA', 'AFRIMONEY', 'CARTE', 'CASH', 'VIREMENT']).optional(),
  q: z.string().trim().max(60).optional(),
});

export type GroupeDevise = { deviseCode: string | null; _sum: { montant: number | null; montantDevise: number | null }; _count: { _all: number } };

/** Un total par devise de perception, les francs d'abord ; montant dans la devise, francs = contre-valeur. */
export function regrouperParDevise(groupes: GroupeDevise[]) {
  const totaux = new Map<string, { devise: string; montant: number; francs: number; nombre: number }>();
  for (const g of groupes) {
    const code = g.deviseCode ?? 'CDF';
    const t = totaux.get(code) ?? { devise: code, montant: 0, francs: 0, nombre: 0 };
    // Les anciens paiements en francs n'ont pas de montant en devise : leur montant est déjà en francs.
    t.montant += g.deviseCode ? (g._sum.montantDevise ?? 0) : (g._sum.montant ?? 0);
    t.francs += g._sum.montant ?? 0;
    t.nombre += g._count._all;
    totaux.set(code, t);
  }
  return [...totaux.values()]
    .map((t) => ({ ...t, montant: Math.round(t.montant * 100) / 100 }))
    .sort((a, b) => (a.devise === 'CDF' ? -1 : b.devise === 'CDF' ? 1 : a.devise.localeCompare(b.devise)));
}

export async function paiementsGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('paiements.rapprocher') };

  app.get('/paiements', { preHandler: exigerDroit('paiements.voir') }, async (request, reply) => {
    const f = lire(filtres, request.query);
    const { take, skip, page, taille } = pagination(request.query);
    const where: Prisma.PaiementWhereInput = {
      ...(f.statut ? { statut: f.statut } : {}),
      ...(f.mode ? { mode: f.mode } : {}),
      ...(f.q
        ? {
            OR: [
              { reference: { contains: f.q, mode: 'insensitive' } },
              { menage: { nom: { contains: f.q, mode: 'insensitive' } } },
              { menage: { code: { contains: f.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    // Les totaux de tous les paiements sont des montants globaux : réservés à « finances.voir ».
    const totaux = aDroit(request, 'finances.voir');
    const [total, somme, groupes, lignes] = await Promise.all([
      prisma.paiement.count({ where }),
      totaux ? prisma.paiement.aggregate({ _sum: { montant: true }, where: { ...where, statut: f.statut ?? 'RECU' } }) : null,
      // Totaux par monnaie de perception : sans devise enregistrée, c'est un paiement en francs.
      totaux
        ? prisma.paiement.groupBy({
            by: ['deviseCode'],
            _sum: { montant: true, montantDevise: true },
            _count: { _all: true },
            where: { ...where, statut: f.statut ?? 'RECU' },
          })
        : [],
      prisma.paiement.findMany({
        where,
        orderBy: { creeLe: 'desc' },
        take,
        skip,
        include: { menage: { select: { id: true, code: true, nom: true } }, agent: { select: { nom: true } } },
      }),
    ]);
    return reply.send({
      data: {
        total,
        page,
        taille,
        somme: somme ? (somme._sum.montant ?? 0) : null,
        parDevise: totaux ? regrouperParDevise(groupes as GroupeDevise[]) : null,
        elements: lignes.map((p) => ({
          id: p.id,
          reference: p.reference,
          montant: p.montant,
          montantDevise: p.montantDevise,
          devise: p.deviseCode ?? 'CDF',
          /** Le montant tel que perçu, dans sa devise. */
          montantPercu: p.montantDevise ?? p.montant,
          mode: p.mode,
          objet: p.objet,
          moisCouvert: p.moisCouvert,
          statut: p.statut,
          flexpayMessage: p.flexpayMessage,
          creeLe: p.creeLe,
          menage: p.menage,
          agent: p.agent?.nom ?? null,
        })),
      },
    });
  });

  /**
   * Rapproche un virement avec le releve bancaire. Un paiement mobile ou carte
   * ne se confirme a la main que s'il est « a verifier » (FlexPay dit paye, mais
   * le montant, la devise ou la reference ne correspondent pas) : une personne a regarde.
   */
  app.post('/paiements/:id/confirmer', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const p = await prisma.paiement.findUnique({ where: { id } });
    if (!p) throw new ErreurMetier(404, 'Paiement introuvable');
    if (!['VIREMENT', 'CASH'].includes(p.mode) && p.statut !== 'A_VERIFIER') {
      throw new ErreurMetier(409, 'Un paiement mobile ou par carte est confirmé par FlexPay, pas à la main.');
    }
    const resultat = await confirmerPaiement(id);
    return reply.send({ data: { id, resultat } });
  });

  app.post('/paiements/:id/rejeter', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const p = await prisma.paiement.findUnique({ where: { id } });
    if (!p) throw new ErreurMetier(404, 'Paiement introuvable');
    if ((!['VIREMENT', 'CASH'].includes(p.mode) && p.statut !== 'A_VERIFIER') || p.statut === 'RECU') {
      throw new ErreurMetier(409, 'Ce paiement ne peut pas être rejeté.');
    }
    await echouerPaiement(id);
    return reply.send({ data: { id, statut: 'ECHEC' } });
  });
}
