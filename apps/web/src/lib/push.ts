/**
 * Notifications push sur ce téléphone : activer, désactiver, savoir où on en est.
 * `appel` est le client de l'espace (abonné) ou du personnel : le téléphone est relié à la personne connectée.
 */

export type Appel = <T>(chemin: string, options?: { methode?: string; corps?: unknown }) => Promise<T>;

export type EtatPush =
  | 'indisponible' // navigateur sans notifications (ou iPhone hors application installée)
  | 'coupe' // la direction n'utilise pas ce canal
  | 'refuse' // la personne a bloqué les notifications dans le navigateur
  | 'inactif'
  | 'actif';

const enBase64 = (b64: string) => {
  const rembourre = `${b64}${'='.repeat((4 - (b64.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
  const brut = atob(rembourre);
  return Uint8Array.from(brut, (c) => c.charCodeAt(0));
};

const pris = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function enregistrement() {
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

export async function lireEtatPush(appel: Appel, cible: 'abonnes' | 'equipes'): Promise<EtatPush> {
  // D'abord ce que la direction a ouvert : coupé pour tous, ou pas utilisé pour ce public → rien à proposer.
  const r = await appel<{ cle: string | null; active: boolean; abonnes?: boolean; equipes?: boolean }>('/push/cle');
  if (!r.active || r[cible] === false) return 'coupe';
  const { cle } = r;
  if (!pris()) return 'indisponible';
  if (!cle) return 'indisponible';
  if (Notification.permission === 'denied') return 'refuse';
  const sub = await (await enregistrement()).pushManager.getSubscription();
  return sub ? 'actif' : 'inactif';
}

export async function activerPush(appel: Appel): Promise<EtatPush> {
  if (!pris()) return 'indisponible';
  const { cle } = await appel<{ cle: string | null }>('/push/cle');
  if (!cle) return 'indisponible';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'refuse' : 'inactif';
  const reg = await enregistrement();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: enBase64(cle) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await appel('/push/appareils', { corps: { endpoint: json.endpoint, keys: json.keys, appareil: navigator.userAgent.slice(0, 120) } });
  return 'actif';
}

export async function desactiverPush(appel: Appel): Promise<EtatPush> {
  if (!pris()) return 'indisponible';
  const sub = await (await enregistrement()).pushManager.getSubscription();
  if (sub) {
    await appel('/push/appareils', { methode: 'DELETE', corps: { endpoint: sub.endpoint } }).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  }
  return 'inactif';
}

export const essaiPush = (appel: Appel) => appel('/push/essai', { corps: {} });
