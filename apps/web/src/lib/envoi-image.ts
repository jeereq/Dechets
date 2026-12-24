/** Paramètres signés par l'API pour un envoi direct vers Cloudinary (le secret reste sur le serveur). */
export interface SignatureEnvoi {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
}

export const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp'];
export const IMAGE_MAX = 8 * 1024 * 1024;

/** Erreur d'envoi vers Cloudinary : `cause` dit ce qui a échoué, `detail` le message de Cloudinary. */
export class ErreurEnvoi extends Error {
  constructor(
    public cause: 'reseau' | 'echec',
    public detail?: string,
  ) {
    super(detail ?? cause);
  }
}

/** Envoie le fichier à Cloudinary avec la signature reçue et renvoie son adresse https. */
export async function envoyerVersCloudinary(fichier: File, s: SignatureEnvoi, genre: 'image' | 'video' = 'image'): Promise<string> {
  const form = new FormData();
  form.append('file', fichier);
  form.append('api_key', s.apiKey);
  form.append('timestamp', String(s.timestamp));
  form.append('folder', s.folder);
  form.append('signature', s.signature);
  let reponse: Response;
  try {
    reponse = await fetch(`https://api.cloudinary.com/v1_1/${s.cloudName}/${genre}/upload`, { method: 'POST', body: form });
  } catch {
    throw new ErreurEnvoi('reseau');
  }
  const corps = (await reponse.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!reponse.ok || !corps.secure_url) throw new ErreurEnvoi('echec', corps.error?.message);
  return corps.secure_url;
}
