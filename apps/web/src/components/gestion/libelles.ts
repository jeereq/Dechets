import type { Poste } from '@/lib/gestion-api';
import { localeDates, trad } from '@/lib/i18n-gestion';

export const POSTES: Record<Poste, string> = {
  ADMIN: trad('Administrateur'),
  SUPERVISEUR: trad('Superviseur'),
  CHAUFFEUR: trad('Chauffeur'),
  EBOUEUR: trad('Éboueur'),
  RECOUVREMENT: trad('Agent de recouvrement'),
  BUREAU: trad('Bureau'),
};

export const MODES: Record<string, string> = {
  AIRTEL_MONEY: trad('Airtel Money'),
  ORANGE_MONEY: trad('Orange Money'),
  M_PESA: 'M-Pesa',
  AFRIMONEY: trad('Afrimoney'),
  CARTE: trad('Carte'),
  CASH: trad('Espèces'),
  VIREMENT: trad('Virement'),
};

export const OBJETS: Record<string, string> = {
  PASSAGE: trad('Passage'),
  ABONNEMENT: trad('Abonnement'),
  RECHARGE_CREDIT: trad('Recharge de crédit'),
  FOURNITURE: trad('Achat de fournitures'),
};

/** Le mois en cours, « 2026-12 », à l'heure de Kinshasa. */
export const moisCourant = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 7);

/** De `avant` mois en arrière à `apres` mois en avant, du plus ancien au plus récent. */
export function listeMois(avant = 6, apres = 3): string[] {
  const [a, n] = moisCourant().split('-').map(Number) as [number, number];
  const res: string[] = [];
  for (let d = -avant; d <= apres; d++) {
    const t = a * 12 + (n - 1) + d;
    res.push(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`);
  }
  return res;
}

/** « Abonnement · novembre 2026 », « Recharge de crédit ». */
export const objetPaiement = (objet: string, mois?: string | null) => `${OBJETS[objet] ?? objet}${mois ? ` · ${moisFr(mois)}` : ''}`;

export const STATUT_PAIEMENT: Record<string, string> = {
  EN_ATTENTE: trad('En attente'),
  RECU: trad('Reçu'),
  A_RAPPROCHER: trad('À rapprocher'),
  A_VERIFIER: trad('À vérifier'),
  ECHEC: trad('Échec'),
};

export const STATUT_VERSEMENT: Record<string, string> = {
  EN_ATTENTE: trad('En cours'),
  VERSE: trad('Versé'),
  INCERTAIN: trad('Incertain'),
  ECHEC: trad('Échec'),
};

export const STATUT_DEMANDE: Record<string, string> = {
  RECUE: trad('Reçue'),
  PLANIFIEE: trad('Planifiée'),
  TERMINEE: trad('Terminée'),
  ANNULEE: trad('Annulée'),
};

export const TYPE_DEMANDE: Record<string, string> = {
  DES_QUE_POSSIBLE: trad('Dès que possible'),
  JOUR_PRECIS: trad('Jour précis'),
  PROCHAIN_PASSAGE: trad('Prochain passage'),
};

export const STATUT_PASSAGE: Record<string, string> = {
  A_FAIRE: trad('À faire'),
  FAIT: trad('Fait, à valider'),
  VALIDE: trad('Validé'),
  REFUSE: trad('Refusé'),
};

export const RESULTAT_PASSAGE: Record<string, string> = {
  COLLECTE: trad('Collecté'),
  PERSONNE_SUR_PLACE: trad('Personne sur place'),
  ACCES_IMPOSSIBLE: trad('Accès impossible'),
  DECHETS_REFUSES: trad('Déchets refusés'),
  RIEN_A_PRENDRE: trad('Rien à prendre'),
};

export const STATUT_MENAGE: Record<string, string> = {
  A_VALIDER: trad('À valider'),
  ACTIF: trad('Actif'),
  SUSPENDU: trad('Suspendu'),
  RESILIE: trad('Résilié'),
};

export const FORMULE: Record<string, string> = {
  PAR_PASSAGE: trad('Par passage'),
  MENSUELLE: trad('Mensuelle'),
};

export const STATUT_COMMUNE: Record<string, string> = {
  OUVERTE: trad('Desservie'),
  DEMANDES_RECUES: trad('Demandes reçues'),
  FERMEE: trad('Pas encore'),
};

export const JOURS = [trad('Lun'), trad('Mar'), trad('Mer'), trad('Jeu'), trad('Ven'), trad('Sam'), trad('Dim')];

export const dateFr = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString(localeDates(), { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const dateHeureFr = (iso: string) =>
  new Date(iso).toLocaleString(localeDates(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Classe de couleur d'un état : ok (vert), attente (ambre), ko (rouge), neutre. */
export function ton(statut: string): 'ok' | 'attente' | 'ko' | 'neutre' {
  if (['RECU', 'VERSE', 'VALIDE', 'TERMINEE', 'ACTIF', 'PLANIFIEE', 'OUVERTE', 'COLLECTE', 'ENVOYEE', 'DISPONIBLE', 'RESOLU'].includes(statut)) return 'ok';
  if (['EN_ATTENTE', 'A_RAPPROCHER', 'A_VERIFIER', 'INCERTAIN', 'RECUE', 'FAIT', 'A_FAIRE', 'DEMANDES_RECUES', 'SUSPENDU', 'A_VALIDER', 'EN_ENTRETIEN', 'OUVERT'].includes(statut)) return 'attente';
  if (['ECHEC', 'ANNULEE', 'REFUSE', 'RESILIE', 'ACCES_IMPOSSIBLE', 'DECHETS_REFUSES', 'EN_PANNE'].includes(statut)) return 'ko';
  return 'neutre';
}

export const STATUT_VEHICULE: Record<string, string> = {
  DISPONIBLE: trad('Disponible'),
  EN_PANNE: trad('En panne'),
  EN_ENTRETIEN: trad('En entretien'),
  HORS_SERVICE: trad('Hors service'),
};
export const TYPE_VEHICULE: Record<string, string> = { CAMION: trad('Camion'), TRICYCLE: trad('Tricycle') };
export const ROLE_AFFECTATION: Record<string, string> = { SUPERVISEUR: trad('Superviseur'), CHAUFFEUR: trad('Chauffeur'), EBOUEUR: trad('Éboueur'), COMMERCIAL: trad('Agent commercial') };

export const TYPE_INCIDENT: Record<string, string> = { PANNE: trad('Panne'), ACCIDENT: trad('Accident'), EQUIPEMENT: trad('Équipement'), AUTRE: trad('Autre') };
export const NIVEAU_CARBURANT: Record<string, string> = { VIDE: trad('Vide'), QUART: '¼', MOITIE: '½', TROIS_QUARTS: '¾', PLEIN: trad('Plein') };
export const POINT_DE_CONTROLE: Record<string, string> = {
  pneus: trad('Pneus gonflés, sans coupure'),
  freins: trad('Freins'),
  feux: trad('Feux et klaxon'),
  carrosserie: trad('Carrosserie, benne ou plateau'),
  proprete: trad('Véhicule propre'),
};
export const CATEGORIE_EQUIPEMENT: Record<string, string> = { EPI: trad('Protection'), OUTIL: trad('Outil'), TENUE: trad('Tenue'), FOURNITURE: trad('Fournitures') };

export const TYPE_ENTRETIEN: Record<string, string> = {
  VIDANGE: trad('Vidange'),
  PNEUS: trad('Pneus'),
  FREINS: trad('Freins'),
  REVISION: trad('Révision'),
  REPARATION: trad('Réparation'),
  AUTRE: trad('Autre'),
};

/** « 2026-12 » -> « décembre 2026 ». */
export function moisFr(mois: string): string {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString(localeDates(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
