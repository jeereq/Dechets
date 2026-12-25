import { prisma } from '../prisma.js';
import { ErreurMetier } from './erreurs.js';

/** Liste de départ des natures de déchets (modifiable ensuite dans Réglages › Déchets). */
export const NATURES_DE_DEPART: Array<{ nomFr: string; nomEn: string; descriptionFr: string; descriptionEn: string }> = [
  { nomFr: 'Ordures ménagères', nomEn: 'Household waste', descriptionFr: 'Déchets mélangés de la maison.', descriptionEn: 'Mixed waste from the home.' },
  { nomFr: 'Organiques', nomEn: 'Organic waste', descriptionFr: 'Restes de repas, épluchures, déchets de marché.', descriptionEn: 'Food leftovers, peelings, market waste.' },
  { nomFr: 'Plastiques', nomEn: 'Plastics', descriptionFr: 'Bouteilles, sachets, emballages en plastique.', descriptionEn: 'Bottles, bags, plastic packaging.' },
  { nomFr: 'Papiers et cartons', nomEn: 'Paper and cardboard', descriptionFr: 'Journaux, cartons, emballages en papier.', descriptionEn: 'Newspapers, cardboard, paper packaging.' },
  { nomFr: 'Verre', nomEn: 'Glass', descriptionFr: 'Bouteilles et bocaux en verre.', descriptionEn: 'Glass bottles and jars.' },
  { nomFr: 'Métaux', nomEn: 'Metals', descriptionFr: 'Canettes, boîtes de conserve, ferraille légère.', descriptionEn: 'Cans, tins, light scrap metal.' },
  { nomFr: 'Déchets verts', nomEn: 'Garden waste', descriptionFr: 'Feuilles, herbes, branchages.', descriptionEn: 'Leaves, grass, branches.' },
  { nomFr: 'Encombrants', nomEn: 'Bulky waste', descriptionFr: 'Meubles, matelas, gros objets.', descriptionEn: 'Furniture, mattresses, large items.' },
  { nomFr: 'Gravats', nomEn: 'Rubble', descriptionFr: 'Débris de construction : briques, ciment, sable.', descriptionEn: 'Building debris: bricks, cement, sand.' },
];

/** Au démarrage : la liste de départ, seulement si la direction n'en a encore défini aucune. */
export async function amorcerNatures() {
  if ((await prisma.natureDechet.count()) > 0) return;
  await prisma.natureDechet.createMany({ data: NATURES_DE_DEPART.map((n, i) => ({ ...n, ordre: i + 1 })), skipDuplicates: true });
}

/** Les natures proposées sur le terrain (actives), dans l'ordre choisi. */
export const naturesActives = () =>
  prisma.natureDechet.findMany({ where: { actif: true }, orderBy: [{ ordre: 'asc' }, { nomFr: 'asc' }], select: { id: true, nomFr: true, nomEn: true, descriptionFr: true, descriptionEn: true } });

/** Vérifie que les natures choisies existent et sont actives ; renvoie la liste sans doublon. */
export async function naturesValides(ids: string[] | undefined): Promise<string[]> {
  const uniques = [...new Set(ids ?? [])];
  if (uniques.length === 0) return [];
  const trouvees = await prisma.natureDechet.count({ where: { id: { in: uniques }, actif: true } });
  if (trouvees !== uniques.length) throw new ErreurMetier(400, 'Une nature de déchets choisie n’existe plus. Rechargez la tournée.');
  return uniques;
}

/** Les noms des natures, pour l'affichage d'une liste de passages. */
export async function nomsDesNatures(): Promise<Map<string, { nomFr: string; nomEn: string | null }>> {
  const toutes = await prisma.natureDechet.findMany({ select: { id: true, nomFr: true, nomEn: true } });
  return new Map(toutes.map((n) => [n.id, { nomFr: n.nomFr, nomEn: n.nomEn }]));
}
