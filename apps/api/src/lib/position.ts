import { z } from 'zod';

/**
 * Une position GPS en degrés décimaux. On refuse ce qui est hors de la RD Congo et des pays voisins :
 * c'est presque toujours une latitude et une longitude inversées, ou un téléphone sans GPS.
 */
export const corpsPosition = z.object({
  latitude: z.coerce.number().min(-14, 'Position hors de la RD Congo.').max(6, 'Position hors de la RD Congo.'),
  longitude: z.coerce.number().min(11, 'Position hors de la RD Congo.').max(32, 'Position hors de la RD Congo.'),
  /** Précision annoncée par le téléphone, en mètres. */
  precision: z.coerce.number().min(0).max(100000).optional(),
});

/** Au-delà, le téléphone n'a pas vraiment trouvé l'entrée : on demande de réessayer dehors. */
export const PRECISION_MAX_M = 150;

export const arrondir = (n: number) => Math.round(n * 1e6) / 1e6;
