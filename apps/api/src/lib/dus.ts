import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../prisma.js';
import { prevenirPassagesFaits } from './rappels.js';

/**
 * Passages en plus payés plus tard (« après le passage » ou « à la fin du mois ») :
 * ce que l'abonné doit, et leur règlement automatique dès que son crédit le permet
 * (un paiement reçu recharge le crédit, qui solde d'abord ces passages).
 */

type Client = PrismaClient | Prisma.TransactionClient;

const NON_PAYES = { reglement: { not: 'CREDIT' as const }, regleeLe: null, statut: { not: 'ANNULEE' as const } };

/** À payer maintenant (passages faits) et à venir (demandes pas encore servies). */
export async function dusDe(menageId: string, client: Client = prisma) {
  const lignes = await client.demandeCollecte.findMany({
    where: { menageId, ...NON_PAYES },
    orderBy: { creeLe: 'asc' },
    select: { id: true, reference: true, cout: true, statut: true, reglement: true, datePlanifiee: true, creeLe: true },
  });
  const aPayer = lignes.filter((l) => l.statut === 'TERMINEE');
  return {
    aPayer: aPayer.reduce((t, l) => t + l.cout, 0),
    aVenir: lignes.filter((l) => l.statut !== 'TERMINEE').reduce((t, l) => t + l.cout, 0),
    finDeMois: lignes.filter((l) => l.reglement === 'FIN_DE_MOIS').reduce((t, l) => t + l.cout, 0),
    lignes,
  };
}

/**
 * Solde, avec le crédit disponible, les passages faits qui restent à payer (les plus anciens d'abord).
 * Chaque passage n'est payé qu'une fois, même si deux paiements arrivent en même temps.
 */
export async function reglerDus(client: Client, menageId: string): Promise<number> {
  const dus = await client.demandeCollecte.findMany({
    where: { menageId, ...NON_PAYES, statut: 'TERMINEE' },
    orderBy: { creeLe: 'asc' },
    select: { id: true, cout: true },
  });
  let regles = 0;
  for (const d of dus) {
    const pris = await client.menage.updateMany({ where: { id: menageId, credit: { gte: d.cout } }, data: { credit: { decrement: d.cout } } });
    if (pris.count === 0) break;
    const marque = await client.demandeCollecte.updateMany({ where: { id: d.id, regleeLe: null }, data: { regleeLe: new Date() } });
    if (marque.count === 0) {
      // Déjà payé par un autre paiement entre-temps : on rend le crédit pris.
      await client.menage.update({ where: { id: menageId }, data: { credit: { increment: d.cout } } });
      continue;
    }
    regles++;
  }
  return regles;
}

/** Après le passage d'une demande (demande terminée) : payée tout de suite si le crédit suffit. */
export async function apresTerminee(menageIds: string[]) {
  const ids = [...new Set(menageIds)];
  for (const id of ids) await reglerDus(prisma, id).catch(() => 0);
  // Ce qui reste à payer : l'abonné est prévenu (montant, et comment payer).
  await prevenirPassagesFaits(ids).catch(() => 0);
}
