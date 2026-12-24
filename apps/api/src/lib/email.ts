import { z } from 'zod';

/** Adresse e-mail professionnelle : facultative ; une chaîne vide ou null l'efface. */
export const emailFacultatif = z
  .string()
  .trim()
  .toLowerCase()
  .max(160)
  .email('Adresse e-mail invalide.')
  .or(z.literal('').transform(() => null))
  .nullable()
  .optional();
