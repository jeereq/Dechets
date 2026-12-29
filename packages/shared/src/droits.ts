/**
 * Droits du back-office. Un rôle est une liste de ces droits plus une fonction de base (ce que la
 * personne fait sur le terrain). Les rôles se créent et se modifient dans Réglages › Rôles.
 */
export const DROITS = [
  { id: 'abonnes.voir', groupe: 'Abonnés', libelle: 'Voir les abonnés et leur fiche' },
  { id: 'abonnes.inscrire', groupe: 'Abonnés', libelle: 'Inscrire un abonné' },
  { id: 'abonnes.gerer', groupe: 'Abonnés', libelle: 'Valider les inscriptions, modifier les informations, l’abonnement, l’état et l’équipe' },
  { id: 'abonnes.montants', groupe: 'Abonnés', libelle: 'Voir les montants : prix de l’abonnement et crédit' },
  { id: 'demandes.voir', groupe: 'Demandes', libelle: 'Voir les demandes de passage' },
  { id: 'demandes.traiter', groupe: 'Demandes', libelle: 'Planifier, terminer ou annuler une demande' },
  { id: 'tournees.gerer', groupe: 'Exploitation', libelle: 'Évacuations : équipes, préparation et validation des passages' },
  { id: 'planning.gerer', groupe: 'Exploitation', libelle: 'Planning du jour : composer et publier' },
  { id: 'paiements.voir', groupe: 'Paiements', libelle: 'Voir les paiements' },
  { id: 'paiements.encaisser', groupe: 'Paiements', libelle: 'Encaisser en espèces ou par virement' },
  { id: 'paiements.rapprocher', groupe: 'Paiements', libelle: 'Confirmer ou rejeter les virements' },
  { id: 'paiements.verser', groupe: 'Paiements', libelle: 'Sortir de l’argent : versements FlexPay, fonds de l’équipe (accorder, refuser, payer)' },
  { id: 'finances.voir', groupe: 'Paiements', libelle: 'Voir les montants globaux : encaissé du mois, crédit total des abonnés, encaissements de la semaine, totaux des paiements' },
  { id: 'zones.voir', groupe: 'Site et zones', libelle: 'Voir les communes et les messages du site' },
  { id: 'zones.gerer', groupe: 'Site et zones', libelle: 'Ouvrir une commune et prévenir ceux qui l’attendent' },
  { id: 'site.voir', groupe: 'Site et zones', libelle: 'Voir les actualités, les réalisations et l’équipe dirigeante' },
  { id: 'site.gerer', groupe: 'Site et zones', libelle: 'Modifier les actualités, les réalisations et l’équipe dirigeante' },
  { id: 'personnel.voir', groupe: 'Administration', libelle: 'Équipe terrain : voir le personnel et la composition des équipes' },
  { id: 'personnel.gerer', groupe: 'Administration', libelle: 'Équipe terrain : ajouter, modifier et désactiver le personnel' },
  { id: 'personnel.supprimer', groupe: 'Administration', libelle: 'Équipe terrain : supprimer une personne' },
  { id: 'parc.gerer', groupe: 'Administration', libelle: 'Parc : véhicules, pannes, entretien, carburant, équipements' },
  { id: 'reglages.gerer', groupe: 'Administration', libelle: 'Réglages : tarifs, devises, messages, chiffres du site' },
  { id: 'roles.gerer', groupe: 'Administration', libelle: 'Créer et modifier les rôles (droit de direction)' },
] as const;

export type Droit = (typeof DROITS)[number]['id'];
export const TOUS_LES_DROITS: Droit[] = DROITS.map((d) => d.id);
export const estDroit = (x: string): x is Droit => (TOUS_LES_DROITS as string[]).includes(x);

/**
 * Fonction de base d'un rôle : ce qu'elle implique hors du back-office.
 * ADMIN a tous les droits ; SUPERVISEUR, CHAUFFEUR et EBOUEUR comptent dans le planning ;
 * les fonctions de terrain ouvrent l'application terrain ; BUREAU ne travaille qu'au back-office.
 */
export const FONCTIONS = {
  ADMIN: 'Direction (tous les droits)',
  SUPERVISEUR: 'Superviseur de terrain',
  CHAUFFEUR: 'Chauffeur',
  EBOUEUR: 'Éboueur',
  RECOUVREMENT: 'Recouvrement sur le terrain',
  BUREAU: 'Bureau (pas d’application terrain)',
} as const;
export type Fonction = keyof typeof FONCTIONS;

/** Rôles de départ : ils reprennent les accès d'avant les rôles, et restent modifiables. */
export const ROLES_DE_DEPART: Array<{ code: Fonction | 'COMMERCIAL'; nom: string; base: Fonction; droits: Droit[]; description: string }> = [
  { code: 'ADMIN', nom: 'Administrateur', base: 'ADMIN', droits: TOUS_LES_DROITS, description: 'La direction : tous les droits.' },
  {
    code: 'SUPERVISEUR',
    nom: 'Superviseur',
    base: 'SUPERVISEUR',
    // Le personnel et la vitrine du site se modifient à la direction ; le superviseur les voit.
    // Les montants globaux restent à la direction : elle les ouvre au rôle qu'elle choisit.
    droits: TOUS_LES_DROITS.filter((d) => !['reglages.gerer', 'roles.gerer', 'personnel.gerer', 'personnel.supprimer', 'site.gerer', 'finances.voir', 'paiements.verser'].includes(d)),
    description: 'Pilote l’activité : abonnés, demandes, évacuations, planning, paiements, parc.',
  },
  { code: 'CHAUFFEUR', nom: 'Chauffeur', base: 'CHAUFFEUR', droits: [], description: 'Conduit le véhicule de son équipe ; application terrain.' },
  { code: 'EBOUEUR', nom: 'Éboueur', base: 'EBOUEUR', droits: [], description: 'Collecte chez les abonnés ; application terrain.' },
  {
    code: 'RECOUVREMENT',
    nom: 'Agent de recouvrement',
    base: 'RECOUVREMENT',
    droits: ['abonnes.voir', 'abonnes.inscrire', 'abonnes.montants', 'paiements.voir', 'paiements.encaisser'],
    description: 'Encaisse chez les abonnés et au bureau.',
  },
  {
    code: 'COMMERCIAL',
    nom: 'Agent commercial',
    base: 'BUREAU',
    droits: ['abonnes.voir', 'abonnes.inscrire', 'demandes.voir', 'zones.voir', 'paiements.voir', 'paiements.encaisser'],
    description: 'Trouve et inscrit les abonnés, suit leurs demandes et les zones, encaisse.',
  },
];
