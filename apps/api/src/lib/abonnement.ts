import type { Menage, Prisma } from '@prisma/client';
import { prisma } from '../prisma.js';

/**
 * Abonnement mensuel payé « en lieu et place du crédit » : le paiement règle un mois précis,
 * au prix convenu, et ne recharge pas le crédit (qui sert aux passages en plus).
 */

/** Mois « AAAA-MM » à Kinshasa (UTC+1), décalé de `decalage` mois. */
export function moisKinshasa(decalage = 0, maintenant = new Date()): string {
  const d = new Date(maintenant.getTime() + 3600_000);
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + decalage;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Les mois que l'abonné peut payer lui-même : les deux précédents, le mois en cours et le suivant. */
export const moisPayables = (maintenant = new Date()) => [-2, -1, 0, 1].map((n) => moisKinshasa(n, maintenant));

/** Le prix du mois : convenu avec l'abonné, sinon celui de son type dans la grille, sinon le prix mensuel du site. */
export async function prixAbonnement(menage: Pick<Menage, 'prix' | 'prixDevise' | 'tarifId'>): Promise<{ montant: number; devise: string } | null> {
  if (menage.prix != null && menage.prix > 0) return { montant: menage.prix, devise: menage.prixDevise ?? 'CDF' };
  if (menage.tarifId) {
    const t = await prisma.tarif.findUnique({ where: { id: menage.tarifId } });
    if (t && t.montant > 0) return { montant: t.montant, devise: t.deviseCode };
  }
  const [prix, devise] = await Promise.all([
    prisma.reglage.findUnique({ where: { cle: 'prix_mensuel' } }),
    prisma.reglage.findUnique({ where: { cle: 'devise_mensuel' } }),
  ]);
  const montant = Number(prix?.valeur);
  return Number.isFinite(montant) && montant > 0 ? { montant, devise: devise?.valeur || 'CDF' } : null;
}

/** Un paiement en cours depuis moins d'une demi-heure bloque un second paiement du même mois. */
export const DELAI_EN_COURS_MS = 30 * 60_000;

/** L'état de chaque mois : payé, paiement en cours, ou à payer. */
export async function etatMois(menageId: string, mois: string[], maintenant = new Date()) {
  const paiements = await prisma.paiement.findMany({
    where: { menageId, objet: 'ABONNEMENT', moisCouvert: { in: mois }, statut: { in: ['RECU', 'EN_ATTENTE', 'A_RAPPROCHER', 'A_VERIFIER'] } },
    select: { moisCouvert: true, statut: true, creeLe: true, mode: true },
  });
  return mois.map((m) => {
    const ps = paiements.filter((p) => p.moisCouvert === m);
    if (ps.some((p) => p.statut === 'RECU')) return { mois: m, etat: 'PAYE' as const };
    const enCours = ps.some(
      (p) =>
        p.statut === 'A_VERIFIER' ||
        p.statut === 'A_RAPPROCHER' ||
        // Espèces et virements attendent l'équipe ; un paiement en ligne n'attend qu'un moment.
        (p.statut === 'EN_ATTENTE' && (['CASH', 'VIREMENT'].includes(p.mode) || maintenant.getTime() - p.creeLe.getTime() < DELAI_EN_COURS_MS)),
    );
    return { mois: m, etat: enCours ? ('EN_COURS' as const) : ('A_PAYER' as const) };
  });
}

/**
 * À la confirmation : un mois déjà payé ne l'est pas deux fois. Le second paiement (deux
 * téléphones, ou espèces et mobile money le même jour) n'est pas perdu : il va au crédit.
 */
export async function moisDejaPaye(tx: Prisma.TransactionClient, p: { id: string; menageId: string; moisCouvert: string | null }) {
  if (!p.moisCouvert) return false;
  const autre = await tx.paiement.findFirst({
    where: { id: { not: p.id }, menageId: p.menageId, objet: 'ABONNEMENT', moisCouvert: p.moisCouvert, statut: 'RECU' },
    select: { id: true },
  });
  return Boolean(autre);
}
