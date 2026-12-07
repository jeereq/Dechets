import type { Poste } from '@/lib/gestion-api';

export const POSTES: Record<Poste, string> = {
  ADMIN: 'Administrateur',
  SUPERVISEUR: 'Superviseur',
  CHAUFFEUR: 'Chauffeur',
  EBOUEUR: 'Éboueur',
  RECOUVREMENT: 'Agent de recouvrement',
  BUREAU: 'Bureau',
};

export const MODES: Record<string, string> = {
  AIRTEL_MONEY: 'Airtel Money',
  ORANGE_MONEY: 'Orange Money',
  M_PESA: 'M-Pesa',
  AFRIMONEY: 'Afrimoney',
  CARTE: 'Carte',
  CASH: 'Espèces',
  VIREMENT: 'Virement',
};

export const OBJETS: Record<string, string> = {
  PASSAGE: 'Passage',
  ABONNEMENT: 'Abonnement',
  RECHARGE_CREDIT: 'Recharge de crédit',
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
  EN_ATTENTE: 'En attente',
  RECU: 'Reçu',
  A_RAPPROCHER: 'À rapprocher',
  ECHEC: 'Échec',
};

export const STATUT_DEMANDE: Record<string, string> = {
  RECUE: 'Reçue',
  PLANIFIEE: 'Planifiée',
  TERMINEE: 'Terminée',
  ANNULEE: 'Annulée',
};

export const TYPE_DEMANDE: Record<string, string> = {
  DES_QUE_POSSIBLE: 'Dès que possible',
  JOUR_PRECIS: 'Jour précis',
  PROCHAIN_PASSAGE: 'Prochain passage',
};

export const STATUT_PASSAGE: Record<string, string> = {
  A_FAIRE: 'À faire',
  FAIT: 'Fait, à valider',
  VALIDE: 'Validé',
  REFUSE: 'Refusé',
};

export const RESULTAT_PASSAGE: Record<string, string> = {
  COLLECTE: 'Collecté',
  PERSONNE_SUR_PLACE: 'Personne sur place',
  ACCES_IMPOSSIBLE: 'Accès impossible',
  DECHETS_REFUSES: 'Déchets refusés',
  RIEN_A_PRENDRE: 'Rien à prendre',
};

export const STATUT_MENAGE: Record<string, string> = {
  A_VALIDER: 'À valider',
  ACTIF: 'Actif',
  SUSPENDU: 'Suspendu',
  RESILIE: 'Résilié',
};

export const FORMULE: Record<string, string> = {
  PAR_PASSAGE: 'Par passage',
  MENSUELLE: 'Mensuelle',
};

export const STATUT_COMMUNE: Record<string, string> = {
  OUVERTE: 'Desservie',
  DEMANDES_RECUES: 'Demandes reçues',
  FERMEE: 'Pas encore',
};

export const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export const dateFr = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const dateHeureFr = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Classe de couleur d'un état : ok (vert), attente (ambre), ko (rouge), neutre. */
export function ton(statut: string): 'ok' | 'attente' | 'ko' | 'neutre' {
  if (['RECU', 'VALIDE', 'TERMINEE', 'ACTIF', 'PLANIFIEE', 'OUVERTE', 'COLLECTE', 'ENVOYEE', 'DISPONIBLE', 'RESOLU'].includes(statut)) return 'ok';
  if (['EN_ATTENTE', 'A_RAPPROCHER', 'RECUE', 'FAIT', 'A_FAIRE', 'DEMANDES_RECUES', 'SUSPENDU', 'A_VALIDER', 'EN_ENTRETIEN', 'OUVERT'].includes(statut)) return 'attente';
  if (['ECHEC', 'ANNULEE', 'REFUSE', 'RESILIE', 'ACCES_IMPOSSIBLE', 'DECHETS_REFUSES', 'EN_PANNE'].includes(statut)) return 'ko';
  return 'neutre';
}

export const STATUT_VEHICULE: Record<string, string> = {
  DISPONIBLE: 'Disponible',
  EN_PANNE: 'En panne',
  EN_ENTRETIEN: 'En entretien',
  HORS_SERVICE: 'Hors service',
};
export const TYPE_VEHICULE: Record<string, string> = { CAMION: 'Camion', TRICYCLE: 'Tricycle' };
export const ROLE_AFFECTATION: Record<string, string> = { SUPERVISEUR: 'Superviseur', CHAUFFEUR: 'Chauffeur', EBOUEUR: 'Éboueur' };

export const TYPE_INCIDENT: Record<string, string> = { PANNE: 'Panne', ACCIDENT: 'Accident', EQUIPEMENT: 'Équipement', AUTRE: 'Autre' };
export const NIVEAU_CARBURANT: Record<string, string> = { VIDE: 'Vide', QUART: '¼', MOITIE: '½', TROIS_QUARTS: '¾', PLEIN: 'Plein' };
export const POINT_DE_CONTROLE: Record<string, string> = {
  pneus: 'Pneus gonflés, sans coupure',
  freins: 'Freins',
  feux: 'Feux et klaxon',
  carrosserie: 'Carrosserie, benne ou plateau',
  proprete: 'Véhicule propre',
};
export const CATEGORIE_EQUIPEMENT: Record<string, string> = { EPI: 'Protection', OUTIL: 'Outil' };

export const TYPE_ENTRETIEN: Record<string, string> = {
  VIDANGE: 'Vidange',
  PNEUS: 'Pneus',
  FREINS: 'Freins',
  REVISION: 'Révision',
  REPARATION: 'Réparation',
  AUTRE: 'Autre',
};

/** « 2026-12 » -> « décembre 2026 ». */
export function moisFr(mois: string): string {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
