import { prisma } from '../prisma.js';
import { prevenirPersonnel } from '../services/alertes.js';

/** Aujourd'hui a Kinshasa (UTC+1, pas d'heure d'ete), au format AAAA-MM-JJ. */
export const aujourdhuiKinshasa = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);
export const minuitUtc = (jour: string) => new Date(`${jour}T00:00:00.000Z`);

/** Les points verifies avant de partir. Les libelles sont dans l'application. */
export const POINTS_DE_CONTROLE = ['pneus', 'freins', 'feux', 'carrosserie', 'proprete'] as const;

/**
 * L'affectation publiee d'une personne pour un jour (equipe, role, vehicule, depart et retour),
 * ou null si elle n'est pas affectee ou si le planning n'est pas encore publie.
 */
export async function affectationPubliee(personnelId: string, jour: string) {
  return prisma.affectationMembre.findFirst({
    where: { date: minuitUtc(jour), personnelId, affectation: { publieLe: { not: null } } },
    include: {
      affectation: {
        include: {
          equipe: { select: { id: true, nom: true, commune: { select: { nom: true } } } },
          vehicule: true,
          sortie: true,
          membres: { include: { personnel: { select: { id: true, nom: true, telephone: true } } } },
        },
      },
    },
  });
}

/** Previent les superviseurs et la direction (par exemple d'une panne), par les canaux choisis. Un echec n'arrete rien. */
export async function prevenirChefs(texte: string): Promise<void> {
  const chefs = await prisma.personnel.findMany({ where: { actif: true, poste: { in: ['ADMIN', 'SUPERVISEUR'] } }, select: { id: true, telephone: true } });
  await Promise.all(chefs.map((c) => prevenirPersonnel(c, 'alertes_chefs', texte).catch(() => undefined)));
}
