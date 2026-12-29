import { API_BASE } from './api';
import type { Rubrique } from '@benime/shared';
import { appeler, ErreurApi, HORS_RESEAU } from './espace-api';
import type { Incarnation } from './incarnation';

/** Jeton du personnel : séparé de celui des ménages, un même téléphone peut avoir les deux. */
const CLE = 'benime_jeton_gestion';

/** Télécharge un fichier du back-office (avec la session) et l'enregistre sous `nom`. */
export async function telechargerGestion(chemin: string, nom: string): Promise<void> {
  let reponse: Response;
  try {
    reponse = await fetch(`${API_BASE}/gestion${chemin}`, { headers: { authorization: `Bearer ${lireJetonGestion() ?? ''}` } });
  } catch {
    throw new ErreurApi(HORS_RESEAU, 'reseau');
  }
  if (!reponse.ok) {
    const corps = (await reponse.json().catch(() => null)) as { erreur?: string } | null;
    throw new ErreurApi(reponse.status, corps?.erreur ?? 'erreur');
  }
  const url = URL.createObjectURL(await reponse.blob());
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function lireJetonGestion(): string | null {
  try {
    return window.localStorage.getItem(CLE);
  } catch {
    return null;
  }
}

export function garderJetonGestion(jeton: string | null): void {
  try {
    if (jeton) window.localStorage.setItem(CLE, jeton);
    else window.localStorage.removeItem(CLE);
  } catch {
    /* navigation privée */
  }
}

/** Appel authentifié sous /gestion. */
export function g<T>(chemin: string, options: { methode?: string; corps?: unknown } = {}): Promise<T> {
  return appeler<T>(`/gestion${chemin}`, { ...options, jeton: lireJetonGestion() });
}

export function appelerSimple<T>(chemin: string, options: { methode?: string; corps?: unknown } = {}): Promise<T> {
  return appeler<T>(chemin, { ...options, jeton: lireJetonGestion() });
}

export function texteErreurGestion(e: unknown): string {
  if (e instanceof ErreurApi) {
    if (e.statut === HORS_RESEAU) return trad('Pas de connexion. Vérifiez le réseau et réessayez.');
    if (e.statut >= 500) return trad('Un souci est survenu côté serveur. Réessayez dans un moment.');
    return traduireErreur(e.message);
  }
  return trad('Un souci est survenu. Réessayez.');
}

export const sessionExpiree = (e: unknown) => e instanceof ErreurApi && e.statut === 401;

// --- formes renvoyées par l'API ---------------------------------------------

import type { Droit } from '@benime/shared';
import { trad, traduireErreur } from './i18n-gestion';

export type Poste = 'ADMIN' | 'SUPERVISEUR' | 'CHAUFFEUR' | 'EBOUEUR' | 'RECOUVREMENT' | 'BUREAU';

export interface Agent {
  id: string;
  nom: string;
  telephone: string;
  poste: Poste;
  photo: string | null;
  /** Adresse e-mail professionnelle. */
  email?: string | null;
  role: { id: string; nom: string } | null;
  /** Ce que son rôle permet dans le back-office. */
  droits: Droit[];
  equipe: { id: string; nom: string } | null;
  motDePasseDefini?: boolean;
  /** Connexion « en tant que » ouverte par un administrateur. */
  incarnation?: Incarnation | null;
}

/** Direction et superviseurs : ceux qui pilotent l'activité. */
export const estChefPoste = (poste: Poste) => poste === 'ADMIN' || poste === 'SUPERVISEUR';

export interface Page<T> {
  total: number;
  page: number;
  taille: number;
  elements: T[];
}

export interface DeviseGestion {
  code: string;
  nom: string;
  symbole: string;
  /** Francs congolais pour une unité de cette devise. */
  taux: number;
  decimales: number;
  parDefaut: boolean;
  active: boolean;
}

export interface VehiculeGestion {
  id: string;
  nom: string;
  plaque: string | null;
  type: 'CAMION' | 'TRICYCLE';
  capaciteTonnes: number | null;
  kilometrage: number | null;
  statut: 'DISPONIBLE' | 'EN_PANNE' | 'EN_ENTRETIEN' | 'HORS_SERVICE';
  note: string | null;
  assuranceLe: string | null;
  controleLe: string | null;
  equipeAujourdhui: string | null;
  nbAffectations: number;
}

export type RoleAffectation = 'SUPERVISEUR' | 'CHAUFFEUR' | 'EBOUEUR' | 'COMMERCIAL';

export interface PlanningEquipe {
  id: string;
  nom: string;
  vehiculeHabituel: 'CAMION' | 'TRICYCLE';
  /** Le véhicule précis du parc qu'utilise l'équipe d'habitude. */
  vehiculeParcHabituel?: { id: string; nom: string } | null;
  travaille: boolean;
  membresHabituels: Array<{ id: string; nom: string; poste: string }>;
  affectation: null | {
    id: string;
    vehicule: { id: string; nom: string; type: string; statut: string } | null;
    membres: Array<{ id: string; nom: string; role: RoleAffectation; prevenu: boolean }>;
    publieLe: string | null;
    aPrevenir: number;
    alertes: string[];
    sortie: null | {
      departLe: string | null;
      retourLe: string | null;
      kmDepart: number | null;
      kmRetour: number | null;
      carburantDepart: string | null;
      carburantRetour: string | null;
      controlesRates: string[];
    };
  };
}

export interface Planning {
  date: string;
  passe: boolean;
  equipes: PlanningEquipe[];
  vehicules: Array<{ id: string; nom: string; type: string; statut: string; equipeId: string | null }>;
  personnel: Array<{ id: string; nom: string; poste: string; commercial?: boolean; equipeHabituelle: string | null; equipeId: string | null }>;
}

export interface IncidentGestion {
  id: string;
  type: 'PANNE' | 'ACCIDENT' | 'EQUIPEMENT' | 'AUTRE';
  description: string;
  statut: 'OUVERT' | 'RESOLU';
  vehiculeBloque: boolean;
  creeLe: string;
  resoluLe: string | null;
  noteResolution: string | null;
  vehicule: { id: string; nom: string; statut: string } | null;
  equipe: { nom: string } | null;
  signalePar: { nom: string; poste: string };
  resoluPar: { nom: string } | null;
}

export interface EquipementsGestion {
  types: Array<{ id: string; nom: string; categorie: CategorieEquipement; prix: number | null; prixDevise?: string; quantiteTotale: number; enDotation: number; disponible: number }>;
  dotations: Array<{
    id: string;
    type: string;
    categorie: CategorieEquipement;
    personne: { id: string; nom: string; poste: string; role?: { nom: string } | null };
    quantite: number;
    remisLe: string;
    confirmeLe: string | null;
    note: string | null;
  }>;
  /** Fournitures vendues aux abonnés (les 30 dernières). */
  ventes: Array<{
    id: string;
    type: string;
    menage: { id: string; code: string; nom: string };
    quantite: number;
    prixUnitaire: number;
    prixDevise?: string;
    montant: number;
    reglement: 'ESPECES' | 'CREDIT';
    paiement: { reference: string; montantDevise: number | null; deviseCode: string | null } | null;
    agent: string;
    creeLe: string;
  }>;
}

/** Protection, outil, tenue (polo, képi) ou fourniture vendue aux abonnés (sachets). */
export type CategorieEquipement = 'EPI' | 'OUTIL' | 'TENUE' | 'FOURNITURE';

export interface Tableau {
  menagesActifs: number;
  demandesARecevoir: number;
  demandesPlanifiees: number;
  passagesAValider: number;
  paiementsARapprocher: number;
  /** Montants globaux : null sans le droit « finances.voir ». */
  encaisseMois: number | null;
  communesOuvertes: number;
  leadsEnAttente: number;
  contactsATraiter: number;
  comptesAValider: number;
  creditTotal: number | null;
  vehiculesEnPanne: number;
  incidentsOuverts: number;
  entretiensAPrevoir: number;
  equipesIncompletes: number;
  /** Devise par défaut : les montants ci-dessus sont en francs, à convertir avec son taux. */
  devise: { code: string; symbole: string; taux: number; decimales: number };
  serie: Array<{ date: string; montant: number }> | null;
  dernieresDemandes: Array<{
    id: string;
    reference: string;
    type: string;
    dateSouhaitee: string | null;
    creeLe: string;
    menage: { nom: string; code: string; avenue: string; commune: { nom: string } };
  }>;
}

export interface LigneMenage {
  id: string;
  code: string;
  nom: string;
  /** Photo de profil mise par l'abonné. */
  photo?: string | null;
  telephone: string;
  commune: { nom: string; slug: string };
  quartier: string | null;
  avenue: string;
  parcelle: string;
  formule: 'PAR_PASSAGE' | 'MENSUELLE';
  typeAbonne: string | null;
  prix: number | null;
  prixDevise: string | null;
  credit: number;
  statut: 'A_VALIDER' | 'ACTIF' | 'SUSPENDU' | 'RESILIE';
  equipe: { id: string; nom: string } | null;
  creeLe: string;
  valideLe: string | null;
  aPosition?: boolean;
  inscritSurTerrain?: boolean;
}

export interface DetailMenage extends Omit<LigneMenage, 'commune'> {
  commune: { nom: string; slug: string; statut: string };
  tarifId: string | null;
  prix: number | null;
  prixDevise: string | null;
  evacuationsParSemaine: number | null;
  /** 1 = lundi … 7 = dimanche. */
  joursPassage: number[];
  repere: string | null;
  langue: 'FR' | 'EN';
  alerteSms: boolean;
  alerteWa: boolean;
  demandes: Array<{ id: string; reference: string; type: string; statut: string; creeLe: string; cout: number }>;
  paiements: Array<{ id: string; reference: string; montant: number; mode: string; statut: string; creeLe: string }>;
  passages: Array<{ id: string; date: string; statut: string; resultat: string | null }>;
  notifications: Array<{ id: string; canal: string; contenu: string; creeLe: string; statut: string }>;
  latitude: number | null;
  longitude: number | null;
  positionLe: string | null;
  positionSource: 'AGENT' | 'ABONNE' | 'BUREAU' | null;
  inscritPar: { nom: string } | null;
  /** Passages en plus payés plus tard : à payer (faits), à venir, dont fin de mois. */
  dus?: { aPayer: number; aVenir: number; finDeMois: number };
  /** Abonné mensuel : ses derniers mois et leur état. */
  moisAbonnement?: Array<{ mois: string; etat: 'PAYE' | 'EN_COURS' | 'A_PAYER' }>;
  /** Téléphones où l'abonné a activé les notifications push. */
  _count?: { appareils: number };
}

/** Un abonné sur la carte. */
export interface PointAbonne {
  id: string;
  code: string;
  nom: string;
  statut: string;
  avenue: string;
  parcelle: string;
  latitude: number;
  longitude: number;
  positionSource: 'AGENT' | 'ABONNE' | 'BUREAU' | null;
  equipe: { id: string; nom: string } | null;
  commune: { nom: string };
}

/** Une publication du fil d'actualités. */
export interface PublicationGestion {
  id: string;
  titre: string;
  texte: string;
  titreEn: string | null;
  texteEn: string | null;
  photo: string | null;
  video: string | null;
  rubrique: Rubrique;
  publiee: boolean;
  publieLe: string | null;
  surSite: boolean;
  pourAbonnes: boolean;
  pourEquipes: boolean;
  auteur: string | null;
  creeLe: string;
}

export interface DemandeGestion {
  id: string;
  reference: string;
  type: 'DES_QUE_POSSIBLE' | 'JOUR_PRECIS' | 'PROCHAIN_PASSAGE';
  dateSouhaitee: string | null;
  statut: 'RECUE' | 'PLANIFIEE' | 'TERMINEE' | 'ANNULEE';
  datePlanifiee: string | null;
  cout: number;
  reglement?: 'CREDIT' | 'APRES_PASSAGE' | 'FIN_DE_MOIS';
  regleeLe?: string | null;
  rappels?: number;
  rappelLe?: string | null;
  /** Ce que l'abonné a signalé avoir à évacuer. */
  natures?: string[];
  poidsKg?: number | null;
  tri?: 'TRIES' | 'EN_VRAC' | null;
  photoAvant?: string | null;
  photoApres?: string | null;
  creeLe: string;
  menage: {
    id: string;
    nom: string;
    photo?: string | null;
    code: string;
    telephone: string;
    avenue: string;
    parcelle: string;
    repere: string | null;
    commune: { nom: string };
  };
  equipe: { id: string; nom: string } | null;
}

export interface EquipeGestion {
  id: string;
  nom: string;
  vehicule: 'CAMION' | 'TRICYCLE';
  /** Le véhicule précis du parc qu'elle utilise d'habitude. */
  vehiculeParc?: { id: string; nom: string; plaque: string | null; type: 'CAMION' | 'TRICYCLE'; statut: string } | null;
  jours: number[];
  commune: { slug: string; nom: string } | null;
  /** Secteur dans la commune (vides : toute la commune). */
  quartiers: string[];
  avenues: string[];
  membres: Array<{ id: string; nom: string; poste: Poste; role?: { nom: string } | null }>;
  menages: number;
}

export interface PassageGestion {
  id: string;
  date: string;
  statut: 'A_FAIRE' | 'FAIT' | 'VALIDE' | 'REFUSE';
  resultat: string | null;
  nbSacs: number | null;
  natures?: string[];
  poidsKg?: number | null;
  tri?: 'TRIES' | 'EN_VRAC' | null;
  photoAvant?: string | null;
  photoApres?: string | null;
  menage: {
    id: string;
    code: string;
    nom: string;
    telephone: string;
    quartier: string | null;
    avenue: string;
    parcelle: string;
    repere: string | null;
    commune: { slug: string; nom: string };
  };
  equipe: { id: string; nom: string };
  agent: { nom: string } | null;
}

/** Une tournée d'un jour : une équipe, son avancement et sa sortie. */
export interface TourneeDuJour {
  equipe: { id: string; nom: string; commune: { slug: string; nom: string } | null };
  passages: { total: number; aFaire: number; faits: number; valides: number; refuses: number };
  sacs: number;
  vehicule: string | null;
  chauffeur: string | null;
  planifiee: boolean;
  publiee: boolean;
  sortie: 'PAS_PARTIE' | 'EN_ROUTE' | 'RENTREE';
}

export interface DetailTournee {
  date: string;
  equipe: { id: string; nom: string; vehiculeHabituel: 'CAMION' | 'TRICYCLE'; jours: number[]; commune: { slug: string; nom: string } | null };
  affectation: null | {
    vehicule: { id: string; nom: string; type: string; plaque: string | null } | null;
    publieLe: string | null;
    membres: Array<{ id: string; nom: string; telephone: string; photo: string | null; role: RoleAffectation; prevenu: boolean }>;
  };
  sortie: null | {
    departLe: string | null;
    departPar: string | null;
    kmDepart: number | null;
    carburantDepart: string | null;
    controlesRates: string[];
    retourLe: string | null;
    retourPar: string | null;
    kmRetour: number | null;
    carburantRetour: string | null;
    litresAjoutes: number | null;
    remarque: string | null;
  };
  bilan: { total: number; aFaire: number; faits: number; valides: number; refuses: number; sacs: number; resultats: Record<string, number> };
  passages: Array<{
    id: string;
    statut: PassageGestion['statut'];
    resultat: string | null;
    nbSacs: number | null;
    natures?: string[];
    poidsKg?: number | null;
    tri?: 'TRIES' | 'EN_VRAC' | null;
    photoAvant: string | null;
    photoApres: string | null;
    noteLe: string | null;
    agent: string | null;
    validePar: string | null;
    surDemande: boolean;
    menage: { id: string; code: string; nom: string; telephone: string; quartier: string | null; avenue: string; parcelle: string; repere: string | null; commune: { nom: string } };
  }>;
  incidents: Array<{ id: string; type: string; description: string; statut: 'OUVERT' | 'RESOLU'; creeLe: string; vehicule: string | null; signalePar: string }>;
}

/** Total des paiements d'une devise de perception. */
export interface TotalDevise {
  devise: string;
  /** Dans la devise. */
  montant: number;
  /** Contre-valeur en francs. */
  francs: number;
  nombre: number;
}

export interface PaiementGestion {
  id: string;
  reference: string;
  montant: number;
  /** Le montant reçu dans sa devise de perception (le montant ci-dessus est sa contre-valeur en francs). */
  montantDevise: number | null;
  devise: string;
  montantPercu: number;
  mode: string;
  objet: string;
  moisCouvert: string | null;
  statut: 'EN_ATTENTE' | 'RECU' | 'A_RAPPROCHER' | 'A_VERIFIER' | 'ECHEC';
  /** Ce que FlexPay a dit quand le paiement ne correspond pas (montant, devise, référence). */
  flexpayMessage?: string | null;
  creeLe: string;
  menage: { id: string; code: string; nom: string };
  agent: string | null;
}

export interface Versement {
  id: string;
  reference: string;
  beneficiaire: 'ABONNE' | 'PERSONNEL' | 'AUTRE';
  nom: string;
  telephone: string;
  code: string | null;
  montant: number;
  devise: string;
  francs: number;
  motif: string;
  rembourseCredit: boolean;
  statut: 'EN_ATTENTE' | 'VERSE' | 'ECHEC' | 'INCERTAIN';
  message: string | null;
  demandePar: string | null;
  creeLe: string;
  modifieLe: string;
}

export interface MembrePersonnel {
  id: string;
  nom: string;
  telephone: string;
  poste: Poste;
  role: { id: string; nom: string } | null;
  photo: string | null;
  email?: string | null;
  actif: boolean;
  equipe: { id: string; nom: string } | null;
  creeLe?: string;
}

/** Un rôle : un nom, une fonction de base et des droits (Réglages › Rôles). */
export interface RoleGestion {
  id: string;
  code: string | null;
  nom: string;
  description: string | null;
  base: Poste;
  droits: Droit[];
  verrouille: boolean;
  personnes: number;
}

/** Membre de l'équipe affichée sur le site public (liste à part du personnel de terrain). */
export interface MembreSiteGestion {
  id: string;
  nom: string;
  fonctionFr: string;
  fonctionEn: string | null;
  presentationFr: string | null;
  presentationEn: string | null;
  photo: string | null;
  ordre: number;
  visible: boolean;
}

export interface CommuneGestion {
  slug: string;
  nom: string;
  statut: 'OUVERTE' | 'DEMANDES_RECUES' | 'FERMEE';
  ouverteLe: string | null;
  menages: number;
  leadsEnAttente: number;
}

export interface ContactGestion {
  id: string;
  nom: string;
  telephone: string;
  email: string | null;
  message: string;
  traiteLe: string | null;
  creeLe: string;
}

export interface RealisationGestion {
  id: string;
  lieu: string;
  date: string;
  legende: string | null;
  photoAvant: string | null;
  photoApres: string | null;
  video?: string | null;
  publiee: boolean;
}

export interface DeviseAffichee {
  code: string;
  symbole: string;
  taux: number;
  decimales: number;
}

export interface EcheanceParc {
  vehiculeId: string;
  vehicule: string;
  source: 'ENTRETIEN' | 'ASSURANCE' | 'CONTROLE';
  type: string | null;
  libelle: string;
  niveau: 'echu' | 'bientot';
  detail: string;
}

export interface EntretiensGestion {
  devise: DeviseAffichee;
  echeances: EcheanceParc[];
  /** L'historique est servi par pages. */
  total: number;
  page: number;
  taille: number;
  entretiens: Array<{
    id: string;
    vehiculeId: string;
    vehicule: string;
    type: 'VIDANGE' | 'PNEUS' | 'FREINS' | 'REVISION' | 'REPARATION' | 'AUTRE';
    faitLe: string;
    kilometrage: number | null;
    cout: number;
    note: string | null;
    prochainKm: number | null;
    prochaineDate: string | null;
  }>;
}

export interface CarburantGestion {
  devise: DeviseAffichee;
  total: number;
  page: number;
  taille: number;
  achats: Array<{ id: string; vehiculeId: string; vehicule: string; faitLe: string; litres: number; cout: number; kilometrage: number | null }>;
}

export interface TotalRapport {
  jours: number;
  km: number;
  litres: number;
  coutCarburant: number;
  coutEntretien: number;
  incidents: number;
  total: number;
  coutParKm: number | null;
}

export interface RapportParc {
  devise: DeviseAffichee;
  mois: string;
  precedent: { mois: string; total: TotalRapport };
  vehicules: Array<TotalRapport & { vehiculeId: string; nom: string; plaque: string | null; type: 'CAMION' | 'TRICYCLE'; statut: string; interventions: number }>;
  total: TotalRapport;
}

export interface TarifGestion {
  id: string;
  formule: 'PAR_PASSAGE' | 'MENSUELLE';
  nomFr: string;
  nomEn: string | null;
  montant: number;
  devise: string;
  symbole: string;
  decimales: number;
  /** Le montant converti en francs au taux du jour. */
  enFrancs: number | null;
  reference: boolean;
  ordre: number;
  actif: boolean;
}
