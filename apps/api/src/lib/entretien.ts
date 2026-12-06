import { prisma } from '../prisma.js';
import { aujourdhuiKinshasa, minuitUtc } from './journee.js';

/** Combien de kilometres, de jours (entretien) et de jours (papiers) avant qu'une echeance devienne « bientot ». */
const KM_AVANT = 300;
const JOURS_AVANT_ENTRETIEN = 14;
const JOURS_AVANT_PAPIERS = 30;

export const LIBELLE_ENTRETIEN: Record<string, string> = {
  VIDANGE: 'Vidange',
  PNEUS: 'Pneus',
  FREINS: 'Freins',
  REVISION: 'Révision',
  REPARATION: 'Réparation',
  AUTRE: 'Autre entretien',
};

export interface Echeance {
  vehiculeId: string;
  vehicule: string;
  source: 'ENTRETIEN' | 'ASSURANCE' | 'CONTROLE';
  type: string | null;
  libelle: string;
  niveau: 'echu' | 'bientot';
  detail: string;
}

const nbJours = (de: Date, a: Date) => Math.round((a.getTime() - de.getTime()) / 86400000);
const km = (n: number) => `${n.toLocaleString('fr-FR').replace(/ | /g, ' ')} km`;

function dansJours(jours: number): string {
  if (jours < 0) return `dépassée de ${-jours} j`;
  if (jours === 0) return 'aujourd’hui';
  return `dans ${jours} j`;
}

/**
 * Ce qui est a prevoir ou en retard sur le parc : pour chaque sorte d'entretien, seul le dernier
 * entretien compte ; plus l'assurance et le controle technique. Les vehicules hors service sont ignores.
 */
export async function echeancesParc(): Promise<Echeance[]> {
  const aujourdhui = minuitUtc(aujourdhuiKinshasa());
  const vehicules = await prisma.vehiculeParc.findMany({
    where: { statut: { not: 'HORS_SERVICE' } },
    orderBy: { nom: 'asc' },
    include: { entretiens: { orderBy: [{ faitLe: 'desc' }, { creeLe: 'desc' }] } },
  });

  const liste: Echeance[] = [];
  for (const v of vehicules) {
    const vus = new Set<string>();
    for (const e of v.entretiens) {
      if (vus.has(e.type)) continue; // un entretien plus recent du meme type remplace celui-ci
      vus.add(e.type);
      const libelle = LIBELLE_ENTRETIEN[e.type] ?? e.type;
      const base = { vehiculeId: v.id, vehicule: v.nom, source: 'ENTRETIEN' as const, type: e.type, libelle };

      if (e.prochainKm !== null && v.kilometrage !== null) {
        const reste = e.prochainKm - v.kilometrage;
        if (reste <= KM_AVANT) {
          liste.push({ ...base, niveau: reste <= 0 ? 'echu' : 'bientot', detail: reste <= 0 ? `dépassée de ${km(-reste)}` : `encore ${km(reste)}` });
        }
      }
      if (e.prochaineDate) {
        const jours = nbJours(aujourdhui, e.prochaineDate);
        if (jours <= JOURS_AVANT_ENTRETIEN) {
          liste.push({ ...base, niveau: jours <= 0 ? 'echu' : 'bientot', detail: dansJours(jours) });
        }
      }
    }
    for (const [source, libelle, date] of [
      ['ASSURANCE', 'Assurance', v.assuranceLe],
      ['CONTROLE', 'Contrôle technique', v.controleLe],
    ] as const) {
      if (!date) continue;
      const jours = nbJours(aujourdhui, date);
      if (jours <= JOURS_AVANT_PAPIERS) {
        liste.push({
          vehiculeId: v.id,
          vehicule: v.nom,
          source,
          type: null,
          libelle,
          niveau: jours < 0 ? 'echu' : 'bientot',
          detail: jours < 0 ? `expirée depuis ${-jours} j` : jours === 0 ? 'expire aujourd’hui' : `expire dans ${jours} j`,
        });
      }
    }
  }
  // Les retards d'abord.
  return liste.sort((a, b) => (a.niveau === b.niveau ? a.vehicule.localeCompare(b.vehicule) : a.niveau === 'echu' ? -1 : 1));
}
