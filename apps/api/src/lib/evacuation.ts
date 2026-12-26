import { z } from 'zod';
import { imageFacultative } from './medias.js';
import { naturesValides } from './natures.js';
import { ErreurMetier } from './erreurs.js';

/**
 * Ce que l'équipe (ou le bureau) note en évacuant chez un abonné :
 * le résultat, et pour une collecte le nombre de sacs, les natures, le poids, triés ou en vrac,
 * les photos avant et après (facultatives).
 */
export const corpsEvacuation = z.object({
  resultat: z.enum(['COLLECTE', 'PERSONNE_SUR_PLACE', 'ACCES_IMPOSSIBLE', 'DECHETS_REFUSES', 'RIEN_A_PRENDRE']),
  nbSacs: z.number().int().min(0).max(200).optional(),
  natures: z.array(z.string().min(1).max(40)).max(20).optional(),
  poidsKg: z.number().min(0).max(20_000).nullable().optional(),
  tri: z.enum(['TRIES', 'EN_VRAC']).nullable().optional(),
  photoAvant: imageFacultative,
  photoApres: imageFacultative,
});
export type CorpsEvacuation = z.infer<typeof corpsEvacuation>;

/** Les champs à enregistrer sur le passage ; rien de la collecte si les déchets n'ont pas été pris. */
export async function donneesEvacuation(c: CorpsEvacuation, { sacsObligatoires }: { sacsObligatoires: boolean }) {
  const collecte = c.resultat === 'COLLECTE';
  if (collecte && sacsObligatoires && !c.nbSacs) throw new ErreurMetier(400, 'Indiquez le nombre de sacs collectés.');
  return {
    resultat: c.resultat,
    nbSacs: collecte ? (c.nbSacs ?? null) : null,
    natures: collecte ? await naturesValides(c.natures) : [],
    poidsKg: collecte && c.poidsKg != null ? Math.round(c.poidsKg * 10) / 10 : null,
    tri: collecte ? (c.tri ?? null) : null,
    // Les photos restent utiles même sans collecte (porte fermée, accès impossible).
    ...(c.photoAvant !== undefined ? { photoAvant: c.photoAvant } : {}),
    ...(c.photoApres !== undefined ? { photoApres: c.photoApres } : {}),
  };
}
