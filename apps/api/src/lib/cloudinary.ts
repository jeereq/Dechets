import { createHash } from 'node:crypto';
import { env } from '../env.js';

/**
 * Cloudinary : le back-office envoie l'image directement a Cloudinary (le serveur ne la
 * transporte pas) avec des parametres que l'API signe ici. Le secret ne quitte jamais le serveur.
 */

export const cloudinaryConfigure = () =>
  Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);

/**
 * Signature d'un envoi : parametres tries par nom, « nom=valeur » joints par « & », puis le secret,
 * le tout en SHA-1 hexadecimal. Les parametres vides ne sont pas signes.
 */
export function signerParametres(parametres: Record<string, string | number>, secret: string): string {
  const aSigner = Object.entries(parametres)
    .filter(([, v]) => v !== '' && v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return createHash('sha1').update(aSigner + secret).digest('hex');
}

export type DossierMedia = 'equipe' | 'realisations' | 'personnel' | 'actualites' | 'abonnes' | 'passages';
// La même signature sert aux images et aux vidéos courtes des actualités (envoi « video/upload »).

/** Tout ce dont le navigateur a besoin pour envoyer une image, signe pour une minute. */
export function preparerEnvoi(dossier: DossierMedia) {
  if (!cloudinaryConfigure()) return null;
  const folder = `${env.CLOUDINARY_FOLDER}/${dossier}`;
  const timestamp = Math.floor(Date.now() / 1000);
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME as string,
    apiKey: env.CLOUDINARY_API_KEY as string,
    timestamp,
    folder,
    signature: signerParametres({ folder, timestamp }, env.CLOUDINARY_API_SECRET as string),
  };
}
