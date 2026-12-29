import { API_BASE } from './api';
import { suivre } from './chargement';

/**
 * Client de l'espace ménage. Le jeton de session (obtenu par code SMS) est
 * gardé dans le téléphone et envoyé à chaque appel.
 */

const CLE_JETON = 'benime_jeton';

export function lireJeton(): string | null {
  try {
    return window.localStorage.getItem(CLE_JETON);
  } catch {
    return null;
  }
}

export function garderJeton(jeton: string | null): void {
  try {
    if (jeton) window.localStorage.setItem(CLE_JETON, jeton);
    else window.localStorage.removeItem(CLE_JETON);
  } catch {
    /* navigation privée : la session durera le temps de l'onglet */
  }
}

export class ErreurApi extends Error {
  constructor(
    public statut: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

/** 0 = pas de réseau. */
export const HORS_RESEAU = 0;

export async function appeler<T>(
  chemin: string,
  options: { methode?: string; corps?: unknown; jeton?: string | null } = {},
): Promise<T> {
  const jeton = options.jeton === undefined ? lireJeton() : options.jeton;
  let reponse: Response;
  try {
    reponse = await suivre(fetch(`${API_BASE}${chemin}`, {
      method: options.methode ?? (options.corps ? 'POST' : 'GET'),
      headers: {
        ...(options.corps ? { 'content-type': 'application/json' } : {}),
        ...(jeton ? { authorization: `Bearer ${jeton}` } : {}),
      },
      body: options.corps ? JSON.stringify(options.corps) : undefined,
    }));
  } catch {
    throw new ErreurApi(HORS_RESEAU, 'reseau');
  }

  const corps = (await reponse.json().catch(() => ({}))) as {
    data?: T;
    erreur?: string;
    details?: unknown;
  };
  if (!reponse.ok) throw new ErreurApi(reponse.status, corps.erreur ?? 'erreur', corps.details);
  return corps.data as T;
}

// --- formes renvoyées par l'API ---------------------------------------------

export type Formule = 'PAR_PASSAGE' | 'MENSUELLE';

export interface Menage {
  id: string;
  code: string;
  nom: string;
  telephone: string;
  /** Photo de profil (Cloudinary), si l'abonné en a mis une. */
  photo?: string | null;
  commune: { slug: string; nom: string };
  /** Faux quand la commune n'est pas encore ouverte : le compte est validé mais le service attend. */
  communeDesservie?: boolean;
  avenue: string;
  parcelle: string;
  repere: string | null;
  formule: Formule;
  /** Jours d'évacuation (1 = lundi … 7 = dimanche) : les siens, sinon ceux de son équipe. */
  joursPassage?: number[];
  langue: 'FR' | 'EN';
  alerteSms: boolean;
  alerteWa: boolean;
  credit: number;
  statut: 'A_VALIDER' | 'ACTIF' | 'SUSPENDU' | 'RESILIE' | string;
  motDePasseDefini?: boolean;
  /** Position GPS de l'entrée, si elle est enregistrée. */
  position?: { latitude: number; longitude: number; le: string | null } | null;
}

export interface Demande {
  id: string;
  reference: string;
  type: 'DES_QUE_POSSIBLE' | 'JOUR_PRECIS' | 'PROCHAIN_PASSAGE';
  dateSouhaitee: string | null;
  statut: 'RECUE' | 'PLANIFIEE' | 'TERMINEE' | 'ANNULEE';
  datePlanifiee: string | null;
  cout: number;
  reglement?: ReglementDemande;
  /** Vide : reste à payer (payé après le passage ou à la fin du mois). */
  regleeLe?: string | null;
  /** Ce que l'abonné a signalé avoir à évacuer. */
  natures?: string[];
  naturesNoms?: Array<{ nomFr: string; nomEn: string | null }>;
  creeLe: string;
}

export type ReglementDemande = 'CREDIT' | 'EN_LIGNE' | 'APRES_PASSAGE' | 'FIN_DE_MOIS';

/** Abonné mensuel : prix du mois et état des mois qu'il peut payer lui-même. */
export interface EtatAbonnement {
  mensuel: boolean;
  prix: { montant: number; devise: string } | null;
  mois: Array<{ mois: string; etat: 'PAYE' | 'EN_COURS' | 'A_PAYER' }>;
}

/** Devise proposée pour recharger : `taux` = francs pour une unité. */
export interface DeviseRecharge {
  code: 'CDF' | 'USD';
  symbole: string;
  taux: number;
  decimales: number;
}

export interface Paiement {
  id: string;
  reference: string;
  /** Contre-valeur en francs (le crédit se compte en francs). */
  montant: number;
  /** Ce qui a été payé, dans la devise choisie (CDF ou USD). */
  montantDevise?: number | null;
  devise?: string;
  mode: string;
  objet: string;
  moisCouvert?: string | null;
  statut: 'EN_ATTENTE' | 'RECU' | 'A_RAPPROCHER' | 'A_VERIFIER' | 'ECHEC';
  creeLe: string;
}

export interface Message {
  id: string;
  canal: 'SMS' | 'WHATSAPP';
  modele: string;
  contenu: string;
  statut: string;
  creeLe: string;
}

export interface Recu {
  numero: string;
  date: string;
  montant: number;
  devise: string;
  /** Ce qui a été payé, dans sa devise (montant = contre-valeur en francs). */
  montantDevise?: number;
  devisePaiement?: string;
  mode: string;
  objet: string;
  moisCouvert?: string | null;
  abonne: { code: string; nom: string; telephone: string };
  emetteur: string;
}

export interface ApercuDemande {
  cout: number;
  credit: number;
  resteApres: number;
  suffisant: boolean;
  /** Façons de payer ouvertes pour cet abonné. */
  reglements?: ReglementDemande[];
  /** Passages faits restant à payer, et à venir (payés plus tard). */
  aPayer?: number;
  aVenir?: number;
  /** Natures de déchets qu'il peut signaler. */
  natures?: Array<{ id: string; nomFr: string; nomEn: string | null; descriptionFr: string | null; descriptionEn: string | null }>;
}

export const MONTANT_MIN = 500;
export const MONTANT_MAX = 500_000;
