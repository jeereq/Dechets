import type { Fiche } from './moteur';

const COLLECTE = ['CHAUFFEUR', 'EBOUEUR', 'SUPERVISEUR', 'ADMIN'];
const CAISSE = ['RECOUVREMENT', 'SUPERVISEUR', 'ADMIN'];
const POINTAGE = ['CHAUFFEUR', 'SUPERVISEUR', 'ADMIN'];

/** Application terrain. `cible` : « page:tournee|journee|inscrire|encaisser|moi », ou « visite ». */
export const BASE_TERRAIN: Fiche[] = [
  {
    id: 'presentation',
    titre: 'Que puis-je faire dans cette application ?',
    mots: ['application', 'aide', 'fonctionnalites', 'que faire', 'commencer', 'menu', 'onglets'],
    reponse: [
      'Les onglets du bas dépendent de votre poste :',
      '• Tournée : les passages de votre équipe aujourd’hui, et leur résultat.',
      '• Ma journée : votre équipe, votre véhicule, vos collègues, le départ et le retour, un problème à signaler, vos équipements.',
      '• Inscrire (agents commerciaux) : inscrire un nouvel abonné sur place, avec la position de son entrée.',
      '• Encaisser (recouvrement et superviseurs) : encaisser un abonné et suivre la caisse du jour.',
      '• Moi : votre profil et la déconnexion.',
    ],
    action: { libelle: 'Lancer la visite guidée', cible: 'visite' },
  },
  {
    id: 'position',
    titre: 'Comment enregistrer la position d’un abonné ?',
    mots: ['position', 'gps', 'localisation', 'geolocalisation', 'itineraire', 'trouver la maison', 'carte'],
    reponse: [
      'Devant l’entrée de l’abonné, sous sa carte dans « Tournée » : « Enregistrer la position ici ». Le téléphone doit avoir le GPS activé ; à découvert, la position est plus précise.',
      'Quand la position est connue, « Itinéraire jusqu’à l’entrée » ouvre le trajet dans Google Maps.',
    ],
    pour: COLLECTE,
    action: { libelle: 'Ouvrir la tournée', cible: 'page:tournee' },
  },
  {
    id: 'inscrire',
    titre: 'Comment inscrire un nouvel abonné ?',
    mots: ['inscrire', 'inscription', 'nouvel abonne', 'nouveau client', 'prospecter', 'commercial'],
    reponse: [
      'Onglet « Inscrire » : nom, téléphone, commune, quartier, avenue, parcelle, puis « Prendre la position de l’entrée » devant la maison. « Inscrire cet abonné » envoie la fiche au bureau.',
      'Le bureau valide le compte et fixe le prix ; l’abonné reçoit alors un SMS. Vos inscriptions des 30 derniers jours sont listées en dessous, avec leur état.',
    ],
    pour: ['BUREAU', 'RECOUVREMENT', 'SUPERVISEUR', 'ADMIN'],
    action: { libelle: 'Inscrire un abonné', cible: 'page:inscrire' },
  },
  {
    id: 'visite',
    titre: 'Comment revoir la visite guidée ?',
    mots: ['visite guidee', 'tour', 'tutoriel', 'guide', 'decouvrir'],
    reponse: ['La visite guidée montre les écrans un par un. Relancez-la d’ici ou depuis l’onglet « Moi ».'],
    action: { libelle: 'Lancer la visite guidée', cible: 'visite' },
  },
  {
    id: 'passage',
    titre: 'Comment noter un passage ?',
    mots: ['noter passage', 'passage', 'collecte', 'collecter', 'sacs', 'resultat', 'tournee', 'abonne absent', 'acces impossible', 'dechets refuses'],
    reponse: [
      'Onglet Tournée : touchez l’abonné, choisissez le résultat — Collecté (avec le nombre de sacs), Personne sur place, Accès impossible, Déchets refusés ou Rien à prendre — puis envoyez.',
      'Vous pouvez corriger tant que le superviseur n’a pas validé. Les flèches en haut changent de jour.',
    ],
    action: { libelle: 'Ouvrir la tournée', cible: 'page:tournee' },
    pour: COLLECTE,
  },
  {
    id: 'hors-ligne',
    titre: 'Et si je n’ai pas de réseau ?',
    mots: ['reseau', 'hors ligne', 'sans reseau', 'pas de connexion', 'internet', 'en attente', 'envoyer plus tard'],
    reponse: [
      'Les passages notés sans réseau sont gardés sur le téléphone et envoyés tout seuls au retour de la connexion ; un bandeau indique combien attendent. La tournée déjà ouverte reste lisible.',
      'Les encaissements, eux, demandent toujours le réseau : c’est ce qui évite d’encaisser deux fois.',
    ],
  },
  {
    id: 'journee',
    titre: 'Où voir mon équipe et mon véhicule du jour ?',
    mots: ['ma journee', 'mon equipe', 'mon vehicule', 'collegues', 'planning', 'affectation', 'demain', 'appeler'],
    reponse: [
      'Onglet Ma journée : aujourd’hui et demain, votre équipe, votre rôle, votre véhicule et vos collègues (touchez le téléphone pour les appeler).',
      'Vous recevez un SMS dès que le superviseur publie le planning ou le change.',
    ],
    action: { libelle: 'Ouvrir ma journée', cible: 'page:journee' },
    pour: COLLECTE,
  },
  {
    id: 'depart',
    titre: 'Comment enregistrer le départ du véhicule ?',
    mots: ['depart', 'retour', 'kilometrage', 'compteur', 'carburant', 'controles', 'pneus', 'freins', 'feux', 'plein'],
    reponse: [
      'Ma journée › Départ du véhicule : relevez le compteur, le niveau de carburant, et décochez ce qui ne va pas parmi les contrôles (pneus, freins, feux, carrosserie, propreté). Le superviseur le voit dans son planning.',
      'Au retour : compteur, carburant, et les litres ajoutés si vous avez fait le plein. Les kilomètres parcourus s’affichent ensuite.',
    ],
    action: { libelle: 'Ouvrir ma journée', cible: 'page:journee' },
    pour: POINTAGE,
  },
  {
    id: 'probleme',
    titre: 'Comment signaler une panne ?',
    mots: ['panne', 'signaler', 'probleme', 'accident', 'casse', 'equipement abime', 'urgence'],
    reponse: [
      'Ma journée › « Signaler un problème » : choisissez la sorte (panne, accident, équipement, autre) et décrivez. Si le véhicule ne peut plus rouler, cochez la case : il est marqué en panne.',
      'Les superviseurs reçoivent un SMS tout de suite.',
    ],
    action: { libelle: 'Ouvrir ma journée', cible: 'page:journee' },
    pour: COLLECTE,
  },
  {
    id: 'equipements',
    titre: 'Comment confirmer un équipement reçu ?',
    mots: ['equipement', 'gilet', 'gants', 'bottes', 'confirmer', 'recu', 'je l ai recu'],
    reponse: ['Ma journée › Mes équipements : touchez « Je l’ai reçu » pour chaque pièce remise. Perdue ou abîmée ? Utilisez « Signaler un problème ».'],
    action: { libelle: 'Ouvrir ma journée', cible: 'page:journee' },
    pour: COLLECTE,
  },
  {
    id: 'encaisser',
    titre: 'Comment encaisser un abonné ?',
    mots: ['encaisser', 'encaissement', 'payer', 'paiement', 'especes', 'virement', 'dollars', 'devise', 'caisse', 'recu'],
    reponse: [
      'Onglet Encaisser : retrouvez l’abonné (numéro, nom ou téléphone), choisissez le montant — en francs ou dans une autre devise de la liste, converti au taux du jour — le mode (espèces ou virement) et l’objet, puis vérifiez et enregistrez.',
      'Les espèces créditent l’abonné tout de suite ; un virement attend la vérification du superviseur. Votre caisse du jour est en bas de l’écran.',
    ],
    action: { libelle: 'Ouvrir l’encaissement', cible: 'page:encaisser' },
    pour: CAISSE,
  },
  {
    id: 'double',
    titre: 'J’ai perdu le réseau pendant un encaissement',
    mots: ['coupure', 'perdu reseau', 'encaisse deux fois', 'doublon', 'incertain'],
    reponse: ['Ne recommencez pas tout de suite : l’encaissement a peut-être été enregistré. Touchez « Vérifier » pour revoir votre caisse du jour, et n’encaissez à nouveau que s’il n’y figure pas.'],
    pour: CAISSE,
  },
  {
    id: 'connexion',
    titre: 'Comment me connecter ?',
    mots: ['connexion', 'se connecter', 'code', 'sms', 'mot de passe', 'deconnexion', 'telephone'],
    reponse: ['Avec votre numéro de téléphone : un code arrive par SMS (ou utilisez votre mot de passe). « Se déconnecter » est dans l’onglet Moi. Votre numéro doit avoir été ajouté par un superviseur.'],
    action: { libelle: 'Ouvrir mon profil', cible: 'page:moi' },
  },
  {
    id: 'installer',
    titre: 'Comment installer l’application ?',
    mots: ['installer', 'ecran d accueil', 'raccourci', 'icone', 'application'],
    reponse: ['Dans le navigateur du téléphone, ouvrez le menu puis « Ajouter à l’écran d’accueil ». L’application s’ouvre alors comme les autres, même avec un réseau faible.'],
  },
];
