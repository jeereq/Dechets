import type { ReglementDemande } from '@prisma/client';
import { prisma } from '../prisma.js';
import { alerterMenage } from '../services/alertes.js';

/**
 * Passages en plus payés plus tard : l'abonné est prévenu quand le passage est fait,
 * puis relancé tant qu'il reste à payer.
 * - « après le passage » : un rappel tous les N jours (réglage rappel_passages_jours, 0 = aucun), trois au plus ;
 * - « à la fin du mois » : un rappel par mois, à partir du jour choisi (réglage rappel_fin_de_mois_jour, 0 = aucun).
 * Les messages partent par les canaux choisis pour « Passages à payer » (Réglages › Messages).
 */

export const RAPPELS_MAX = 3;
const JOUR_MS = 24 * 3600 * 1000;
const NON_PAYES = { statut: 'TERMINEE' as const, regleeLe: null, reglement: { not: 'CREDIT' as ReglementDemande } };

const reglageEntier = async (cle: string, defaut: number) => {
  const r = await prisma.reglage.findUnique({ where: { cle } });
  const n = r ? Number.parseInt(r.valeur, 10) : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? n : defaut;
};

/** Heure et jour du mois à Kinshasa (UTC+1). */
const kinshasa = (d: Date) => {
  const k = new Date(d.getTime() + 3600 * 1000);
  return { heure: k.getUTCHours(), jour: k.getUTCDate(), debutMois: new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), 1) - 3600 * 1000) };
};

/** Premier message pour les passages faits pas encore payés (une seule fois par passage). */
export async function prevenirPassagesFaits(menageIds?: string[]): Promise<number> {
  const faits = await prisma.demandeCollecte.findMany({
    where: { ...NON_PAYES, avisLe: null, ...(menageIds ? { menageId: { in: menageIds } } : {}) },
    include: { menage: true },
    orderBy: { creeLe: 'asc' },
    take: 200,
  });
  let envoyes = 0;
  for (const d of faits) {
    // Réservé avant l'envoi : deux appels en même temps ne préviennent qu'une fois.
    const pris = await prisma.demandeCollecte.updateMany({ where: { id: d.id, avisLe: null, regleeLe: null }, data: { avisLe: new Date() } });
    if (pris.count === 0) continue;
    await alerterMenage(d.menage, d.reglement === 'FIN_DE_MOIS' ? 'passage_fin_de_mois' : 'passage_a_payer', { reference: d.reference, montant: String(d.cout) });
    envoyes++;
  }
  return envoyes;
}

/** Les rappels dus maintenant : un message par abonné, avec le total qu'il lui reste à payer. */
export async function rappelerPassagesAPayer(maintenant = new Date()): Promise<{ apresPassage: number; finDeMois: number }> {
  const k = kinshasa(maintenant);
  // Pas de message la nuit.
  if (k.heure < 8 || k.heure >= 19) return { apresPassage: 0, finDeMois: 0 };
  const [jours, jourFinDeMois] = await Promise.all([reglageEntier('rappel_passages_jours', 3), reglageEntier('rappel_fin_de_mois_jour', 25)]);

  let apresPassage = 0;
  if (jours > 0) {
    const limite = new Date(maintenant.getTime() - jours * JOUR_MS);
    const dus = await prisma.demandeCollecte.findMany({
      where: {
        ...NON_PAYES,
        reglement: 'APRES_PASSAGE',
        rappels: { lt: RAPPELS_MAX },
        avisLe: { not: null, lte: limite },
        OR: [{ rappelLe: null }, { rappelLe: { lte: limite } }],
      },
      select: { id: true, menageId: true, rappels: true, rappelLe: true },
    });
    apresPassage = await relancer(dus, 'rappel_a_payer', 'APRES_PASSAGE', maintenant);
  }

  let finDeMois = 0;
  if (jourFinDeMois > 0 && k.jour >= Math.min(jourFinDeMois, 28)) {
    const dus = await prisma.demandeCollecte.findMany({
      where: { ...NON_PAYES, reglement: 'FIN_DE_MOIS', OR: [{ rappelLe: null }, { rappelLe: { lt: k.debutMois } }] },
      select: { id: true, menageId: true, rappels: true, rappelLe: true },
    });
    finDeMois = await relancer(dus, 'rappel_fin_de_mois', 'FIN_DE_MOIS', maintenant);
  }
  return { apresPassage, finDeMois };
}

async function relancer(
  dus: Array<{ id: string; menageId: string; rappels: number; rappelLe: Date | null }>,
  modele: 'rappel_a_payer' | 'rappel_fin_de_mois',
  reglement: ReglementDemande,
  maintenant: Date,
): Promise<number> {
  const parMenage = new Map<string, typeof dus>();
  for (const d of dus) parMenage.set(d.menageId, [...(parMenage.get(d.menageId) ?? []), d]);
  let envoyes = 0;
  for (const [menageId, lignes] of parMenage) {
    // Chaque passage est réservé avec l'état lu : une autre instance qui relance en même temps ne le reprend pas.
    let pris = 0;
    for (const l of lignes) {
      const r = await prisma.demandeCollecte.updateMany({
        where: { id: l.id, regleeLe: null, rappels: l.rappels, rappelLe: l.rappelLe },
        data: { rappelLe: maintenant, rappels: { increment: 1 } },
      });
      pris += r.count;
    }
    if (pris === 0) continue;
    // Le total rappelé : tout ce qui reste à payer pour ce mode, pas seulement les passages relancés aujourd'hui.
    const restant = await prisma.demandeCollecte.findMany({ where: { menageId, ...NON_PAYES, reglement }, select: { cout: true } });
    const menage = await prisma.menage.findUnique({ where: { id: menageId } });
    if (!menage || restant.length === 0) continue;
    await alerterMenage(menage, modele, { montant: String(restant.reduce((t, r) => t + r.cout, 0)), nombre: String(restant.length) });
    envoyes++;
  }
  return envoyes;
}

/** Tâche de fond de l'API : prévenir puis relancer, toutes les demi-heures. */
export function lancerRappels(journal: { error: (o: unknown, m: string) => void }) {
  const tour = async () => {
    try {
      await prevenirPassagesFaits();
      await rappelerPassagesAPayer();
    } catch (erreur) {
      journal.error({ err: erreur }, 'Rappels des passages à payer');
    }
  };
  const premier = setTimeout(() => void tour(), 60_000);
  const minuterie = setInterval(() => void tour(), 30 * 60_000);
  premier.unref();
  minuterie.unref();
  return () => {
    clearTimeout(premier);
    clearInterval(minuterie);
  };
}
