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
