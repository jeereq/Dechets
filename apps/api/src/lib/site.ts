import { env } from '../env.js';

/**
 * Demande au site public (Next.js) de relire ses données tout de suite, après un changement
 * fait au back-office. Regroupe les demandes rapprochées ; un échec n'empêche rien
 * (le site se met de toute façon à jour au bout d'une minute).
 */
let attente: NodeJS.Timeout | null = null;

export function rafraichirSite() {
  if (!env.REVALIDATION_SECRET || env.NODE_ENV === 'test') return;
  if (attente) clearTimeout(attente);
  attente = setTimeout(() => {
    attente = null;
    const adresse = `${env.SITE_URL.replace(/\/$/, '')}/api/revalider`;
    void fetch(adresse, { method: 'POST', headers: { 'x-revalidation': env.REVALIDATION_SECRET as string }, signal: AbortSignal.timeout(8000) })
      .then((r) => {
        if (!r.ok) console.warn('[site] rafraîchissement refusé : HTTP %d', r.status);
      })
      .catch((e) => console.warn('[site] rafraîchissement impossible : %s', e instanceof Error ? e.message : e));
  }, 500);
}
