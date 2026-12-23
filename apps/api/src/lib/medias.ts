import { z } from 'zod';

/**
 * Une image du site est soit un fichier livre avec le site (/photos/...), soit une image Cloudinary
 * (https://res.cloudinary.com/...) : aucune autre adresse n'est acceptee.
 */
const ADRESSE_IMAGE = /^(\/photos\/(?!.*\.\.)[\w./-]+|https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/[\w%.,/:~+-]+)$/;

export const imageSchema = z
  .string()
  .trim()
  .max(500)
  .regex(ADRESSE_IMAGE, 'Image : un envoi vers Cloudinary, ou un fichier /photos/... du site');

/** Facultative : une chaine vide ou null efface l'image. */
export const imageFacultative = imageSchema.or(z.literal('').transform(() => null)).nullable().optional();

/** Vidéo courte : uniquement un envoi vers Cloudinary (le navigateur limite à 60 s et 40 Mo). */
const ADRESSE_VIDEO = /^https:\/\/res\.cloudinary\.com\/[\w-]+\/video\/upload\/[\w%.,/:~+-]+$/;
export const videoFacultative = z
  .string()
  .trim()
  .max(500)
  .regex(ADRESSE_VIDEO, 'Vidéo : un envoi vers Cloudinary')
  .or(z.literal('').transform(() => null))
  .nullable()
  .optional();
