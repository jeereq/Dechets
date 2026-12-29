import { env } from '../env.js';

/**
 * FlexPay : encaisser (payin : Mobile Money et carte) et verser (payout : Mobile Money).
 *
 * Ce module ne fait que parler à FlexPay ; il n'écrit pas en base. Il suit la documentation
 * « API de Paiement Corporate v2.0 », « API de Vérification v2.0 » et « Payout v1.03 ».
 *
 * Règles tenues ici :
 * - un délai dépassé ou une réponse illisible n'est PAS un échec : l'opération reste « incertaine »
 *   (le client a peut-être reçu la demande, l'argent est peut-être parti) ;
 * - le statut ne se lit que par l'API de vérification, jamais dans un rappel ;
 * - aucun jeton ni mot de passe dans les journaux.
 *
 * Sans identifiants, le mode « simulé » répond de façon crédible : tout le parcours se teste
 * avant l'ouverture du compte marchand.
 */

const DELAI_MS = 25_000;

export type Devise = 'CDF' | 'USD';

/** « 243812345678 » : le format attendu par FlexPay (sans +). */
export const telephoneFlexpay = (telephone: string) => {
  const chiffres = telephone.replace(/\D/g, '');
  if (chiffres.startsWith('243')) return chiffres;
  if (chiffres.startsWith('0')) return `243${chiffres.slice(1)}`;
  return chiffres.length === 9 ? `243${chiffres}` : chiffres;
};

/** Le montant en chaîne : entier en CDF, 2 décimales en USD. */
export const montantFlexpay = (montant: number, devise: Devise) => (devise === 'CDF' ? String(Math.round(montant)) : montant.toFixed(2));

/** Réponse illisible, délai dépassé ou réseau coupé : on ne sait pas ce qui s'est passé chez FlexPay. */
export class FlexpayInjoignable extends Error {
  constructor(public raison: string) {
    super(`FlexPay injoignable : ${raison}`);
  }
}

async function appelJson<T>(url: string, init: RequestInit): Promise<{ ok: boolean; status: number; corps: T }> {
  let reponse: Response;
  try {
    reponse = await fetch(url, { ...init, signal: AbortSignal.timeout(DELAI_MS) });
  } catch (e) {
    throw new FlexpayInjoignable(e instanceof Error ? e.name : 'réseau');
  }
  const texte = await reponse.text().catch(() => '');
  let corps: T;
  try {
    corps = (texte ? JSON.parse(texte) : {}) as T;
  } catch {
    // Une page d'erreur HTML d'un intermédiaire : on ne conclut rien.
    if (reponse.status >= 500) throw new FlexpayInjoignable(`HTTP ${reponse.status}`);
    corps = {} as T;
  }
  return { ok: reponse.ok, status: reponse.status, corps };
}

// ---------------------------------------------------------------------------
// Payin : encaisser
// ---------------------------------------------------------------------------

export const payinConfigure = () => Boolean(env.FLEXPAY_MERCHANT && env.FLEXPAY_TOKEN);
/** Vrai quand FlexPay (payin) est configuré avec de vrais identifiants. */
export const flexpayReel = payinConfigure;

/** Adresse https publique où FlexPay nous prévient (le secret ?cle=… y est ajouté). */
export function adresseRappel(chemin: '/webhooks/flexpay' | '/webhooks/flexpay/payout'): string | undefined {
  const avecCle = (url: string) => {
    if (!env.FLEXPAY_CALLBACK_SECRET) return url;
    const u = new URL(url);
    u.searchParams.set('cle', env.FLEXPAY_CALLBACK_SECRET);
    return u.toString();
  };
  if (chemin === '/webhooks/flexpay' && env.FLEXPAY_CALLBACK_URL) return avecCle(env.FLEXPAY_CALLBACK_URL);
  if (env.API_PUBLIC_URL) return avecCle(`${env.API_PUBLIC_URL.replace(/\/$/, '')}${chemin}`);
  // Ancienne configuration : on déduit l'adresse du payout de celle du payin.
  if (env.FLEXPAY_CALLBACK_URL) {
    const u = new URL(env.FLEXPAY_CALLBACK_URL);
    u.pathname = chemin;
    u.search = '';
    return avecCle(u.toString());
  }
  return undefined;
}

export interface DemandePayin {
  reference: string; // 25 caractères au plus, unique
  montant: number; // dans la devise
  devise: Devise;
}

export interface ReponsePayin {
  /** « envoyee » : FlexPay a pris la demande (ce n'est pas « payé ») ; « refusee » : rien n'est parti ; « incertaine » : on ne sait pas. */
  issue: 'envoyee' | 'refusee' | 'incertaine';
  orderNumber?: string;
  /** Page de paiement carte où envoyer le client. */
  url?: string;
  message: string;
}

async function ouvrirPayin(corps: Record<string, string | undefined>, simule: () => ReponsePayin): Promise<ReponsePayin> {
  if (!payinConfigure()) return simule();
  try {
    const r = await appelJson<{ code?: string | number; message?: string; orderNumber?: string; url?: string }>(env.FLEXPAY_PAYIN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.FLEXPAY_TOKEN}` },
      body: JSON.stringify({ merchant: env.FLEXPAY_MERCHANT, callback_url: adresseRappel('/webhooks/flexpay'), ...corps }),
    });
    if (String(r.corps.code) === '0' && r.corps.orderNumber) {
      return { issue: 'envoyee', orderNumber: r.corps.orderNumber, url: r.corps.url, message: r.corps.message ?? 'Demande envoyée' };
    }
    // Une réponse claire de FlexPay sans orderNumber : la demande n'est pas partie.
    if (r.status < 500 && r.corps.code !== undefined) return { issue: 'refusee', message: r.corps.message ?? `HTTP ${r.status}` };
    return { issue: 'incertaine', message: r.corps.message ?? `HTTP ${r.status}` };
  } catch (e) {
    if (e instanceof FlexpayInjoignable) return { issue: 'incertaine', message: e.message };
    throw e;
  }
}

/** Mobile Money : le client valide sur son téléphone (M-Pesa, Orange, Airtel, Afrimoney). */
export function demanderPaiementMobile(d: DemandePayin & { telephone: string }): Promise<ReponsePayin> {
  return ouvrirPayin({ type: '1', phone: telephoneFlexpay(d.telephone), reference: d.reference, amount: montantFlexpay(d.montant, d.devise), currency: d.devise }, () => {
    console.info('[flexpay:simulé] payin mobile %s %s %s', d.reference, d.montant, d.devise);
    return { issue: 'envoyee', orderNumber: `MOCK-${d.reference}`, message: 'Mode simulé : aucun paiement réel n’a été demandé.' };
  });
}

/** Carte (Visa, Mastercard) : FlexPay renvoie une page de paiement où envoyer le client. */
export function demanderPaiementCarte(d: DemandePayin & { retour: string }): Promise<ReponsePayin> {
  const retour = (statut: string) => {
    const u = new URL(d.retour);
    u.searchParams.set('paiement', d.reference);
    u.searchParams.set('statut', statut);
    return u.toString();
  };
  return ouvrirPayin(
    {
      type: '2',
      reference: d.reference,
      amount: montantFlexpay(d.montant, d.devise),
      currency: d.devise,
      approve_url: retour('ok'),
      cancel_url: retour('annule'),
      decline_url: retour('refuse'),
    },
    () => {
      console.info('[flexpay:simulé] payin carte %s %s %s', d.reference, d.montant, d.devise);
      return { issue: 'envoyee', orderNumber: `MOCK-${d.reference}`, url: `${retour('ok')}&simule=1`, message: 'Mode simulé : aucun paiement réel n’a été demandé.' };
    },
  );
}

export type EtatPayin = 'RECU' | 'ECHEC' | 'EN_ATTENTE';

export interface VerificationPayin {
  etat: EtatPayin;
  /** Ce que FlexPay dit avoir encaissé, pour le comparer à ce que nous avons enregistré. */
  reference?: string;
  montant?: number;
  devise?: string;
  canal?: string;
}

/**
 * Demande à FlexPay l'état réel d'un paiement. « code 1 » avec une transaction vide veut dire
 * « inconnue pour l'instant » : on attend, ce n'est pas un échec.
 * Statuts : 0 réussie ; 1 échouée ; 2 en attente ; 3 va être remboursée ; 4 remboursée ; 5 annulée.
 */
export async function verifierTransaction(orderNumber: string): Promise<VerificationPayin> {
  if (!payinConfigure()) return { etat: orderNumber.startsWith('MOCK-') ? 'RECU' : 'EN_ATTENTE' };
  try {
    const r = await appelJson<{ code?: string | number; transaction?: { status?: string | number; reference?: string; amount?: string; currency?: string; channel?: string } | null }>(
      `${env.FLEXPAY_CHECK_URL.replace(/\/$/, '')}/${encodeURIComponent(orderNumber)}`,
      { headers: { authorization: `Bearer ${env.FLEXPAY_TOKEN}` } },
    );
    const t = r.corps.transaction;
    if (!r.ok || String(r.corps.code) !== '0' || !t) return { etat: 'EN_ATTENTE' };
    const statut = String(t.status);
    const etat: EtatPayin = statut === '0' ? 'RECU' : ['1', '3', '4', '5'].includes(statut) ? 'ECHEC' : 'EN_ATTENTE';
    return { etat, reference: t.reference, montant: t.amount !== undefined ? Number(t.amount) : undefined, devise: t.currency, canal: t.channel };
  } catch (e) {
    if (e instanceof FlexpayInjoignable) return { etat: 'EN_ATTENTE' };
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Payout : verser sur un numéro Mobile Money
// ---------------------------------------------------------------------------

export const payoutConfigure = () => Boolean(env.FLEXPAY_PAYOUT_BASE_URL && env.FLEXPAY_PAYOUT_USERNAME && env.FLEXPAY_PAYOUT_PASSWORD && env.FLEXPAY_PAYOUT_MERCHANT);
const basePayout = () => (env.FLEXPAY_PAYOUT_BASE_URL ?? '').replace(/\/$/, '');

let jeton: { valeur: string; expire: number } | null = null;

/** Pour les tests : oublie le jeton gardé en mémoire. */
export const oublierJetonPayout = () => {
  jeton = null;
};

async function jetonPayout(renouveler = false): Promise<string> {
  if (!renouveler && jeton && jeton.expire > Date.now()) return jeton.valeur;
  const r = await appelJson<{ code?: string | number; token?: string; expire_in?: number | string; message?: string }>(`${basePayout()}/api/v1/auth/authenticate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: env.FLEXPAY_PAYOUT_USERNAME, password: env.FLEXPAY_PAYOUT_PASSWORD }),
  });
  if (String(r.corps.code) !== '0' || !r.corps.token) throw new FlexpayInjoignable(`authentification payout refusée (${r.corps.message ?? `HTTP ${r.status}`})`);
  // Le jeton contient parfois déjà « Bearer » : ne pas l'ajouter deux fois.
  const valeur = /^bearer\s/i.test(r.corps.token) ? r.corps.token : `Bearer ${r.corps.token}`;
  const duree = Number(r.corps.expire_in) || 600;
  // Renouvelé un peu avant la fin.
  jeton = { valeur, expire: Date.now() + Math.max(30, duree - 60) * 1000 };
  return valeur;
}

export interface DemandePayout {
  reference: string;
  telephone: string;
  montant: number;
  devise: Devise;
  description: string;
}

export interface ReponsePayout {
  /** « envoyee » : FlexPay l'a pris (à vérifier ensuite) ; « refusee » : rien n'est parti ; « incertaine » : peut-être parti. */
  issue: 'envoyee' | 'refusee' | 'incertaine';
  orderNumber?: string;
  /** Code FlexPay (0XX0 … 0XX5), écrit avec un zéro. */
  statut?: string;
  message: string;
}

/** FlexPay écrit ces codes tantôt « 0XX2 », tantôt « OXX2 » : on accepte les deux. */
const codePayout = (s: unknown) => String(s ?? '').toUpperCase().replace(/^O/, '0');

const MESSAGES_PAYOUT: Record<string, string> = {
  '0XX1': 'Un versement est déjà en attente chez FlexPay : réessayez dans 30 secondes.',
  '0XX2': 'Solde marchand insuffisant : rechargez le solde FlexPay.',
  '0XX3': 'Numéro non pris en charge : vérifiez le numéro Mobile Money.',
  '0XX4': 'Problème de jeton FlexPay.',
  '0XX5': 'FlexPay a refusé le versement.',
};

export async function envoyerVersement(d: DemandePayout): Promise<ReponsePayout> {
  if (!payoutConfigure()) {
    console.info('[flexpay:simulé] payout %s %s %s', d.reference, d.montant, d.devise);
    return { issue: 'envoyee', orderNumber: `MOCK-${d.reference}`, statut: '0XX0', message: 'Mode simulé : aucun versement réel n’a été fait.' };
  }
  const corps = {
    merchant: env.FLEXPAY_PAYOUT_MERCHANT,
    type: '1',
    reference: d.reference,
    amount: montantFlexpay(d.montant, d.devise),
    currency: d.devise,
    customer: telephoneFlexpay(d.telephone),
    description: d.description.slice(0, 120),
    callback_url: adresseRappel('/webhooks/flexpay/payout'),
  };
  const essayer = async (renouveler: boolean) =>
    appelJson<{ code?: string | number; status?: string; message?: string; orderNumber?: string }>(`${basePayout()}/api/rest/v1/pay`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: await jetonPayout(renouveler) },
      body: JSON.stringify(corps),
    });
  try {
    let r = await essayer(false);
    // Jeton refusé : on le renouvelle, un seul nouvel essai (rien n'est parti avec un jeton refusé).
    if (codePayout(r.corps.status) === '0XX4' || r.status === 401) r = await essayer(true);
    const statut = codePayout(r.corps.status);
    if (statut === '0XX0' && r.corps.orderNumber) return { issue: 'envoyee', orderNumber: r.corps.orderNumber, statut, message: r.corps.message ?? 'Demande envoyée' };
    if (MESSAGES_PAYOUT[statut]) return { issue: 'refusee', statut, message: MESSAGES_PAYOUT[statut]! };
    return { issue: 'incertaine', statut, message: r.corps.message ?? `HTTP ${r.status}` };
  } catch (e) {
    if (e instanceof FlexpayInjoignable) return { issue: 'incertaine', message: e.message };
    throw e;
  }
}

export type EtatPayout = 'VERSE' | 'ECHEC' | 'EN_ATTENTE';

/** État réel d'un versement : 0 versé, 1 échoué ; toute autre réponse veut dire « en attente ». Les champs sont à la racine. */
export async function verifierVersement(orderNumber: string): Promise<{ etat: EtatPayout; reference?: string; message?: string }> {
  if (!payoutConfigure()) return { etat: orderNumber.startsWith('MOCK-') ? 'VERSE' : 'EN_ATTENTE' };
  try {
    const lire = async (renouveler: boolean) =>
      appelJson<{ code?: string | number; status?: string | number; reference?: string; message?: string }>(`${basePayout()}/api/rest/v1/check/${encodeURIComponent(orderNumber)}`, {
        headers: { authorization: await jetonPayout(renouveler) },
      });
    let r = await lire(false);
    if (r.status === 401) r = await lire(true);
    if (String(r.corps.code) !== '0') return { etat: 'EN_ATTENTE' };
    const s = String(r.corps.status);
    return { etat: s === '0' ? 'VERSE' : s === '1' ? 'ECHEC' : 'EN_ATTENTE', reference: r.corps.reference, message: r.corps.message };
  } catch (e) {
    if (e instanceof FlexpayInjoignable) return { etat: 'EN_ATTENTE' };
    throw e;
  }
}

/** Solde marchand du payout, par devise ; null si FlexPay ne répond pas. */
export async function lireSoldePayout(): Promise<Array<{ devise: string; montant: number }> | null> {
  if (!payoutConfigure()) return null;
  try {
    const r = await appelJson<{ code?: string | number; balances?: Array<{ currency?: string; amount?: string | number }> }>(
      `${basePayout()}/api/rest/v1/balance/${encodeURIComponent(env.FLEXPAY_PAYOUT_MERCHANT ?? '')}`,
      { headers: { authorization: await jetonPayout(false) } },
    );
    if (String(r.corps.code) !== '0' || !Array.isArray(r.corps.balances)) return null;
    return r.corps.balances.map((b) => ({ devise: String(b.currency ?? ''), montant: Number(b.amount ?? 0) }));
  } catch (e) {
    if (e instanceof FlexpayInjoignable) return null;
    throw e;
  }
}
