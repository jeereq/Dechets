import type { Incarnation } from './incarnation';
import { appeler, ErreurApi, HORS_RESEAU } from './espace-api';
import { lireJetonGestion } from './gestion-api';

/**
 * Client de l'application de terrain. Le jeton est celui du personnel, partagé
 * avec le back-office : une même personne ouvre les deux avec un seul code SMS.
 */
export function terrain<T>(chemin: string, options: { methode?: string; corps?: unknown } = {}): Promise<T> {
  return appeler<T>(`/terrain${chemin}`, { ...options, jeton: lireJetonGestion() });
}

export function appelerPersonnel<T>(chemin: string, options: { methode?: string; corps?: unknown } = {}): Promise<T> {
  return appeler<T>(chemin, { ...options, jeton: lireJetonGestion() });
}

// --- formes renvoyées par l'API ---------------------------------------------

export type Poste = 'ADMIN' | 'SUPERVISEUR' | 'CHAUFFEUR' | 'EBOUEUR' | 'RECOUVREMENT' | 'BUREAU';

/** Direction et superviseurs : ceux qui pilotent l'activité. */
export const estChefPoste = (poste: Poste) => poste === 'ADMIN' || poste === 'SUPERVISEUR';

export type Resultat = 'COLLECTE' | 'PERSONNE_SUR_PLACE' | 'ACCES_IMPOSSIBLE' | 'DECHETS_REFUSES' | 'RIEN_A_PRENDRE';

export interface AgentTerrain {
  id: string;
  nom: string;
  telephone: string;
  poste: Poste;
  photo: string | null;
  /** Adresse e-mail professionnelle. */
  email?: string | null;
  role: string | null;
  equipe: { id: string; nom: string; vehicule: 'CAMION' | 'TRICYCLE' } | null;
  motDePasseDefini?: boolean;
  peutCollecter: boolean;
  peutEncaisser: boolean;
  /** Agent commercial (bureau) rattaché à une équipe de terrain. */
  commercial?: boolean;
  /** Peut inscrire de nouveaux abonnés depuis le terrain. */
  peutInscrire?: boolean;
  aujourdhui: string;
  /** Connexion « en tant que » ouverte par un administrateur. */
  incarnation?: Incarnation | null;
}

export interface PassageTerrain {
  id: string;
  statut: 'A_FAIRE' | 'FAIT' | 'VALIDE' | 'REFUSE';
  resultat: Resultat | null;
  nbSacs: number | null;
  natures?: string[];
  poidsKg?: number | null;
  tri?: 'TRIES' | 'EN_VRAC' | null;
  photoAvant?: string | null;
  photoApres?: string | null;
  demande: string | null;
  /** Ce que l'abonné a signalé avoir à évacuer dans sa demande. */
  naturesDemandees?: string[];
  /** Le passage du jour reste à payer (payé après, ou paiement à l'avance pas abouti). */
  aPayer?: { demandeId: string; reference: string; cout: number; reglement: string } | null;
  menage: {
    id: string;
    code: string;
    nom: string;
    photo?: string | null;
    telephone: string;
    avenue: string;
    parcelle: string;
    repere: string | null;
    latitude?: number | null;
    longitude?: number | null;
    commune: { nom: string };
  };
  equipe: { id: string; nom: string };
  /** Enregistré sur ce téléphone, pas encore envoyé : à renvoyer dès que le réseau revient. */
  enAttente?: boolean;
}

export interface Bilan {
  total: number;
  aFaire: number;
  faits: number;
  sacs: number;
}

export interface Tournee {
  date: string;
  aujourdhui: string;
  equipe: { id: string } | null;
  equipes: Array<{ id: string; nom: string }>;
  passages: PassageTerrain[];
  /** Natures de déchets à cocher pour une collecte (définies par la direction). */
  natures?: NatureTerrain[];
  bilan: Bilan;
}

export interface NatureTerrain {
  id: string;
  nomFr: string;
  nomEn: string | null;
  descriptionFr: string | null;
}

export interface AbonneTrouve {
  code: string;
  nom: string;
  photo?: string | null;
  telephone: string;
  avenue: string;
  parcelle: string;
  formule: 'PAR_PASSAGE' | 'MENSUELLE';
  credit: number;
  /** Passages en plus faits et pas encore payés : à encaisser. */
  aPayer?: number;
  statut: 'ACTIF' | 'SUSPENDU' | 'RESILIE';
  commune: { nom: string };
}

export interface EncaissementLigne {
  id: string;
  reference: string;
  montant: number;
  mode: 'CASH' | 'VIREMENT' | string;
  objet: string;
  statut: string;
  creeLe: string;
  menage: { code: string; nom: string };
}

export interface Caisse {
  date: string;
  especes: number;
  virements: number;
  elements: EncaissementLigne[];
}

export interface EncaissementFait {
  id: string;
  reference: string;
  montant: number;
  mode: string;
  objet: string;
  statut: string;
  creeLe: string;
}

// --- file d'attente hors-ligne ------------------------------------------------
//
// À Kinshasa le réseau coupe souvent au milieu d'une tournée. Un résultat de
// passage noté sans réseau est gardé dans le téléphone, puis envoyé dès que la
// connexion revient. L'envoi est sans danger à répéter : le serveur donne le
// même résultat si le passage a déjà été enregistré. Les encaissements, eux,
// exigent toujours le réseau : de l'argent ne se met pas en file d'attente.

export interface Marquage {
  passageId: string;
  resultat: Resultat;
  nbSacs?: number;
  natures?: string[];
  poidsKg?: number | null;
  tri?: 'TRIES' | 'EN_VRAC' | null;
  photoAvant?: string;
  photoApres?: string;
  le: string;
}

/** Ce que l'équipe note en plus du résultat. */
export type DetailsEvacuation = Pick<Marquage, 'nbSacs' | 'natures' | 'poidsKg' | 'tri' | 'photoAvant' | 'photoApres'>;

const CLE_ATTENTE = 'benime_terrain_attente';
const CLE_CACHE = 'benime_terrain_cache';
const CLE_AGENT = 'benime_terrain_agent';

function lire<T>(cle: string, defaut: T): T {
  try {
    const brut = window.localStorage.getItem(cle);
    return brut ? (JSON.parse(brut) as T) : defaut;
  } catch {
    return defaut;
  }
}

function ecrire(cle: string, valeur: unknown): void {
  try {
    window.localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    /* navigation privée ou stockage plein : on continue sans */
  }
}

export const fileAttente = (): Marquage[] => lire<Marquage[]>(CLE_ATTENTE, []);

/** Profil gardé pour ouvrir l'application sans réseau. */
export const garderAgent = (agent: AgentTerrain) => ecrire(CLE_AGENT, agent);
export const agentGarde = (): AgentTerrain | null => lire<AgentTerrain | null>(CLE_AGENT, null);

export function viderTerrainLocal(): void {
  try {
    window.localStorage.removeItem(CLE_ATTENTE);
    window.localStorage.removeItem(CLE_CACHE);
    window.localStorage.removeItem(CLE_AGENT);
  } catch {
    /* rien à vider */
  }
}

/** Dernière tournée reçue, pour l'afficher sans réseau. */
export function garderTournee(cle: string, tournee: Tournee): void {
  const cache = lire<Record<string, Tournee>>(CLE_CACHE, {});
  // On ne garde que les trois dernières pour ne pas remplir le téléphone.
  const garde = Object.entries({ ...cache, [cle]: tournee }).slice(-3);
  ecrire(CLE_CACHE, Object.fromEntries(garde));
}

export const tourneeGardee = (cle: string): Tournee | null => lire<Record<string, Tournee>>(CLE_CACHE, {})[cle] ?? null;

/** Applique les résultats encore en attente à une tournée reçue ou gardée. */
export function avecAttente(tournee: Tournee): Tournee {
  const attente = new Map(fileAttente().map((m) => [m.passageId, m]));
  if (attente.size === 0) return tournee;
  const passages = tournee.passages.map((p) => {
    const m = attente.get(p.id);
    return m && p.statut !== 'VALIDE'
      ? { ...p, statut: 'FAIT' as const, resultat: m.resultat, nbSacs: m.resultat === 'COLLECTE' ? (m.nbSacs ?? null) : null, natures: m.resultat === 'COLLECTE' ? (m.natures ?? []) : [], poidsKg: m.resultat === 'COLLECTE' ? (m.poidsKg ?? null) : null, tri: m.resultat === 'COLLECTE' ? (m.tri ?? null) : null, photoAvant: m.photoAvant ?? p.photoAvant ?? null, photoApres: m.photoApres ?? p.photoApres ?? null, enAttente: true }
      : p;
  });
  const compte = (s: string) => passages.filter((p) => p.statut === s).length;
  return {
    ...tournee,
    passages,
    bilan: {
      total: passages.length,
      aFaire: compte('A_FAIRE') + compte('REFUSE'),
      faits: compte('FAIT') + compte('VALIDE'),
      sacs: passages.reduce((total, p) => total + (p.nbSacs ?? 0), 0),
    },
  };
}

function poster(m: Marquage) {
  return terrain(`/passages/${m.passageId}/marquer`, {
    corps: {
      resultat: m.resultat,
      ...(m.resultat === 'COLLECTE' ? { nbSacs: m.nbSacs, natures: m.natures ?? [], poidsKg: m.poidsKg ?? null, tri: m.tri ?? null } : {}),
      ...(m.photoAvant ? { photoAvant: m.photoAvant } : {}),
      ...(m.photoApres ? { photoApres: m.photoApres } : {}),
    },
  });
}

/**
 * Note le résultat d'un passage. Sans réseau, le résultat est gardé dans le
 * téléphone et la fonction renvoie `true` (« en attente d'envoi »).
 */
export async function marquerPassage(m: Omit<Marquage, 'le'>): Promise<boolean> {
  const marquage: Marquage = { ...m, le: new Date().toISOString() };
  try {
    await poster(marquage);
    // Un résultat plus ancien pour ce passage n'a plus lieu d'être renvoyé.
    ecrire(CLE_ATTENTE, fileAttente().filter((x) => x.passageId !== m.passageId));
    return false;
  } catch (e) {
    if (e instanceof ErreurApi && e.statut === HORS_RESEAU) {
      ecrire(CLE_ATTENTE, [...fileAttente().filter((x) => x.passageId !== m.passageId), marquage]);
      return true;
    }
    throw e;
  }
}

export interface BilanEnvoi {
  envoyes: number;
  restants: number;
  /** Résultats que le serveur a refusés (passage validé entre-temps, autre équipe...). */
  refuses: Array<{ passageId: string; message: string }>;
}

let envoiEnCours: Promise<BilanEnvoi> | null = null;

/** Envoie ce qui attend. Plusieurs appels simultanés partagent le même envoi. */
export function envoyerAttente(): Promise<BilanEnvoi> {
  if (envoiEnCours) return envoiEnCours;
  envoiEnCours = (async () => {
    const bilan: BilanEnvoi = { envoyes: 0, restants: 0, refuses: [] };
    for (const m of fileAttente()) {
      try {
        await poster(m);
        bilan.envoyes += 1;
        ecrire(CLE_ATTENTE, fileAttente().filter((x) => !(x.passageId === m.passageId && x.le === m.le)));
      } catch (e) {
        if (e instanceof ErreurApi && (e.statut === HORS_RESEAU || e.statut >= 500)) break;
        if (e instanceof ErreurApi && e.statut === 401) throw e;
        // 400, 403, 404, 409 : réessayer ne changerait rien.
        bilan.refuses.push({ passageId: m.passageId, message: e instanceof ErreurApi ? e.message : 'Refusé' });
        ecrire(CLE_ATTENTE, fileAttente().filter((x) => !(x.passageId === m.passageId && x.le === m.le)));
      }
    }
    bilan.restants = fileAttente().length;
    return bilan;
  })().finally(() => {
    envoiEnCours = null;
  });
  return envoiEnCours;
}

export function texteErreurTerrain(e: unknown): string {
  if (e instanceof ErreurApi) {
    if (e.statut === HORS_RESEAU) return 'Pas de réseau. Réessayez quand la connexion revient.';
    if (e.statut >= 500) return 'Un souci est survenu côté serveur. Réessayez dans un moment.';
    return e.message;
  }
  return 'Un souci est survenu. Réessayez.';
}

/** Fonds de l'équipe : une demande d'argent (carburant, réparation, avance…) et sa suite. */
export type CategorieFonds = 'CARBURANT' | 'REPARATION' | 'MATERIEL' | 'AVANCE_SALAIRE' | 'PRIME' | 'TRANSPORT' | 'AUTRE';
export type StatutFonds = 'DEMANDEE' | 'ACCORDEE' | 'PAYEE' | 'REFUSEE' | 'ANNULEE';
export interface DemandeFonds {
  id: string;
  reference: string;
  personnel: { id: string; nom: string; telephone: string; poste: Poste; photo: string | null };
  categorie: CategorieFonds;
  montant: number;
  devise: string;
  motif: string;
  origine: 'TERRAIN' | 'GESTION';
  statut: StatutFonds;
  modePaiement: 'ESPECES' | 'MOBILE_MONEY' | null;
  reponse: string | null;
  decidePar: string | null;
  decideLe: string | null;
  payeeLe: string | null;
  versement: { reference: string; statut: 'EN_ATTENTE' | 'VERSE' | 'ECHEC' | 'INCERTAIN'; message: string | null } | null;
  creeLe: string;
}
