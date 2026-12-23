/**
 * Images hébergées sur Cloudinary : on demande une version à la bonne taille, en WebP/AVIF quand le
 * navigateur le permet (f_auto), recadrée sur le sujet (g_auto). Les autres adresses (/photos/...)
 * sont renvoyées telles quelles.
 */
export function imageOptimisee(url: string | null | undefined, largeur: number, hauteur?: number): string | undefined {
  if (!url) return undefined;
  const m = /^(https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/)(v\d+\/.+)$/.exec(url);
  if (!m) return url;
  const taille = hauteur ? `c_fill,g_auto,w_${largeur},h_${hauteur}` : `c_limit,w_${largeur}`;
  return `${m[1]}f_auto,q_auto,${taille}/${m[2]}`;
}

const VIDEO = /^(https:\/\/res\.cloudinary\.com\/[\w-]+\/video\/upload\/)(v\d+\/.+?)(\.\w+)?$/;

/** Vidéo courte allégée par Cloudinary (format et qualité adaptés, 720 px de large au plus). */
export function videoOptimisee(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const m = VIDEO.exec(url);
  return m ? `${m[1]}q_auto,vc_auto,c_limit,w_720/${m[2]}.mp4` : url;
}

/** Image d'attente d'une vidéo : sa première image, en JPEG. */
export function afficheVideo(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const m = VIDEO.exec(url);
  return m ? `${m[1]}so_0,c_limit,w_720,q_auto/${m[2]}.jpg` : undefined;
}
