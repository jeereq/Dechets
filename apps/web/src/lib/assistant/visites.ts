import type { EtapeVisite } from '@/components/aide/VisiteGuidee';

/** Clés de stockage : changer le suffixe relance la visite pour tout le monde après une refonte. */
export const CLE_VISITE = {
  gestion: 'benime_visite_gestion_v1',
  abonne: 'benime_visite_abonne_v1',
  terrain: 'benime_visite_terrain_v1',
} as const;

/** Back-office : les étapes dont l'entrée de menu n'existe pas pour ce poste sont sautées. */
export const VISITE_GESTION: EtapeVisite[] = [
  { titre: 'Bienvenue dans le back-office BENIME', texte: 'En une minute, voici où se trouve chaque chose. Vous pouvez quitter à tout moment et relancer la visite depuis « Mon compte » ou l’assistant.' },
  { cible: 'menu-tableau', titre: 'Tableau de bord', texte: 'Ce qui demande une action aujourd’hui : demandes, inscriptions et passages à valider, virements à rapprocher, pannes, entretiens. Chaque carte ouvre la bonne page.' },
  { cible: 'menu-abonnes', titre: 'Abonnés', texte: 'Rechercher, filtrer par zone, ouvrir la fiche d’un abonné, valider les inscriptions et ajouter un abonné vous-même.' },
  { cible: 'menu-demandes', titre: 'Demandes de passage', texte: 'Les passages demandés en plus de la tournée : planifiez-les (l’abonné est prévenu par SMS), terminez-les ou annulez avec remboursement.' },
  { cible: 'menu-tournees', titre: 'Tournées', texte: 'Les jours de passage de chaque équipe, la tournée du jour à préparer, puis les passages à valider.' },
  { cible: 'menu-planning', titre: 'Planning du jour', texte: 'Qui travaille, avec quel véhicule. En publiant, chaque personne reçoit un SMS et retrouve sa journée sur son téléphone.' },
  { cible: 'menu-paiements', titre: 'Paiements', texte: 'Tous les paiements, l’encaissement en espèces ou par virement (dans la devise de votre choix) et le rapprochement des virements.' },
  { cible: 'menu-zones', titre: 'Site et zones', texte: 'Ouvrir une commune et prévenir ceux qui l’attendaient, lire les messages du site, publier les réalisations et l’équipe affichée sur le site.' },
  { cible: 'menu-equipe', titre: 'Équipe terrain', texte: 'Les personnes de BENIME : superviseurs, chauffeurs, éboueurs, agents de recouvrement. Elles se connectent avec leur téléphone.' },
  { cible: 'menu-parc', titre: 'Parc et équipements', texte: 'Véhicules, problèmes signalés depuis le terrain, entretien préventif, carburant et coûts, équipements remis à chacun.' },
  { cible: 'menu-reglages', titre: 'Réglages', texte: 'Réservés à la direction : la grille tarifaire, les devises et leurs taux, les canaux de messages et les chiffres du site.' },
  { cible: 'moi', titre: 'Mon compte', texte: 'Votre mot de passe et la déconnexion. La visite guidée se relance aussi d’ici.' },
  { cible: 'assistant', titre: 'Une question ?', texte: 'L’assistant répond aux questions sur chaque fonctionnalité et ouvre la bonne page pour vous. Essayez « comment encaisser » ou « ajouter un véhicule ».' },
];

export const VISITE_TERRAIN: EtapeVisite[] = [
  { titre: 'Bienvenue dans BENIME Terrain', texte: 'Voici votre application de travail. La visite se relance depuis l’onglet « Moi ».' },
  { cible: 'onglet-tournee', titre: 'Tournée', texte: 'Les abonnés chez qui votre équipe passe aujourd’hui. Touchez-en un pour noter le résultat ; sans réseau, c’est gardé et envoyé plus tard.' },
  { cible: 'onglet-journee', titre: 'Ma journée', texte: 'Votre équipe, votre véhicule et vos collègues ; le départ et le retour du véhicule ; « Signaler un problème » ; vos équipements à confirmer.' },
  { cible: 'onglet-encaisser', titre: 'Encaisser', texte: 'Retrouver un abonné, encaisser en espèces ou noter un virement, et suivre votre caisse du jour.' },
  { cible: 'onglet-moi', titre: 'Moi', texte: 'Votre profil, la déconnexion, et cette visite.' },
  { cible: 'assistant', titre: 'Une question ?', texte: 'Demandez à l’assistant, par exemple « signaler une panne » ou « pas de réseau ».' },
];

export const VISITE_ABONNE: Record<'fr' | 'en', EtapeVisite[]> = {
  fr: [
    { titre: 'Bienvenue dans My BENIME', texte: 'Voici votre espace en quelques étapes. Vous pourrez revoir cette visite depuis votre profil.' },
    { cible: 'credit', titre: 'Votre crédit', texte: 'Le montant disponible pour vos passages. Il se recharge à l’avance.' },
    { cible: 'recharger', titre: 'Recharger', texte: 'Par Airtel Money, Orange Money, M-Pesa, Afrimoney ou carte bancaire. Le crédit arrive dès que le paiement est confirmé.' },
    { cible: 'demander', titre: 'Demander un passage', texte: 'Un passage de plus, le jour qui vous convient. Le prix est pris sur votre crédit.' },
    { cible: 'onglet-passages', titre: 'Passages', texte: 'Vos demandes et vos passages, avec leur résultat.' },
    { cible: 'onglet-credit', titre: 'Crédit', texte: 'Recharger et retrouver chaque reçu, à imprimer si besoin.' },
    { cible: 'onglet-messages', titre: 'Messages', texte: 'Les alertes de BENIME : passage planifié, paiement reçu…' },
    { cible: 'profil', titre: 'Votre profil', texte: 'Nom, repère, langue, alertes SMS et WhatsApp, formule et mot de passe.' },
    { cible: 'assistant', titre: 'Une question ?', texte: 'L’assistant vous répond à tout moment, par exemple « comment recharger ».' },
  ],
  en: [
    { titre: 'Welcome to My BENIME', texte: 'Here is your account in a few steps. You can replay this tour from your profile.' },
    { cible: 'credit', titre: 'Your credit', texte: 'The amount available for your pickups. Top it up in advance.' },
    { cible: 'recharger', titre: 'Top up', texte: 'With Airtel Money, Orange Money, M-Pesa, Afrimoney or bank card. The credit arrives as soon as the payment is confirmed.' },
    { cible: 'demander', titre: 'Request a pickup', texte: 'One more pickup, on the day that suits you. The price is taken from your credit.' },
    { cible: 'onglet-passages', titre: 'Pickups', texte: 'Your requests and pickups, with their result.' },
    { cible: 'onglet-credit', titre: 'Credit', texte: 'Top up and find every receipt, printable if needed.' },
    { cible: 'onglet-messages', titre: 'Messages', texte: 'Alerts from BENIME: pickup scheduled, payment received…' },
    { cible: 'profil', titre: 'Your profile', texte: 'Name, landmark, language, SMS and WhatsApp alerts, plan and password.' },
    { cible: 'assistant', titre: 'Any question?', texte: 'The assistant answers any time, for example “how do I top up”.' },
  ],
};
