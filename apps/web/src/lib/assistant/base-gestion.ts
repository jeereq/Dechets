import type { Fiche } from './moteur';

const CHEFS = ['ADMIN', 'SUPERVISEUR'];
const ADMIN = ['ADMIN'];

/**
 * Back-office. `cible` : « page:<page> » ou « page:<page>:<filtre> » ouvre une page du back-office,
 * « visite » relance la visite guidée.
 */
export const BASE_GESTION: Fiche[] = [
  {
    id: 'presentation',
    titre: 'Que puis-je faire dans le back-office ?',
    mots: ['back-office', 'fonctionnalites', 'aide', 'presentation', 'que faire', 'a quoi sert', 'menu', 'commencer', 'debuter'],
    reponse: [
      'Le back-office pilote toute l’activité de BENIME, classée dans le menu de gauche :',
      '• Activité : tableau de bord, abonnés, demandes de passage, tournées, planning du jour, paiements.',
      '• Site et zones : communes desservies et messages reçus, réalisations, équipe affichée sur le site.',
      '• Administration : équipe terrain, parc et équipements, réglages (tarifs, devises).',
      'Ce que vous voyez dépend de votre poste. Posez-moi une question sur une page, ou suivez la visite guidée.',
    ],
    action: { libelle: 'Lancer la visite guidée', cible: 'visite' },
  },
  {
    id: 'visite',
    titre: 'Comment relancer la visite guidée ?',
    mots: ['visite guidee', 'tour', 'tutoriel', 'guide', 'decouvrir', 'prise en main'],
    reponse: ['La visite guidée montre, étape par étape, les éléments principaux de l’écran. Elle se lance seule à votre première connexion ; vous pouvez la relancer à tout moment d’ici ou depuis « Mon compte ».'],
    action: { libelle: 'Lancer la visite guidée', cible: 'visite' },
  },
  {
    id: 'roles',
    titre: 'Qui a accès à quoi ?',
    mots: ['role', 'roles', 'poste', 'acces', 'droits', 'permission', 'administrateur', 'superviseur', 'recouvrement', 'chauffeur', 'eboueur'],
    reponse: [
      '• Administrateur (direction) : tout, et lui seul modifie les tarifs, les devises, les réglages et les comptes de direction.',
      '• Superviseur : toute l’activité (demandes, tournées, planning, parc, équipe terrain), sans les réglages.',
      '• Agent de recouvrement : tableau de bord réduit, abonnés et paiements ; il peut inscrire un abonné et encaisser.',
      '• Chauffeur et éboueur : pas de back-office ; ils utilisent l’application terrain (/terrain) sur leur téléphone.',
    ],
  },
  {
    id: 'tableau',
    titre: 'À quoi sert le tableau de bord ?',
    mots: ['tableau de bord', 'accueil', 'chiffres', 'resume', 'indicateurs', 'statistiques', 'a faire', 'alertes'],
    reponse: [
      'Le tableau de bord montre d’abord ce qui demande une action : demandes à recevoir, inscriptions à valider, passages à valider, virements à rapprocher, véhicules en panne, problèmes signalés, entretiens à prévoir, équipes incomplètes.',
      'Chaque carte ouvre la bonne page, déjà filtrée. Les montants sont affichés dans la devise par défaut (Réglages › Devises).',
    ],
    action: { libelle: 'Ouvrir le tableau de bord', cible: 'page:tableau' },
  },
  {
    id: 'ajouter-abonne',
    titre: 'Comment ajouter un abonné ?',
    mots: ['ajouter abonne', 'nouvel abonne', 'inscrire', 'inscription', 'creer abonne', 'enregistrer menage', 'nouveau client', 'menage'],
    reponse: [
      'Page Abonnés › « + Ajouter un abonné ». Renseignez le nom du ménage, le téléphone, la commune, le quartier, l’avenue, la parcelle (et un repère).',
      'Choisissez ensuite la formule. En mensuel, indiquez le nombre d’évacuations par semaine et les jours de passage. Le type d’abonné (Ménage, Appartement, École…) préremplit le prix, qui reste modifiable en FC ou en USD. Les types se gèrent dans Réglages › Tarifs.',
      'Le compte est actif tout de suite : l’abonné reçoit un SMS de bienvenue avec son numéro (MN-…) et peut se connecter avec son téléphone. Seul un superviseur choisit l’équipe de passage.',
      'Une commune pas encore desservie est acceptée : l’abonné sera prévenu à l’ouverture du service.',
    ],
    action: { libelle: 'Ouvrir les abonnés', cible: 'page:abonnes' },
  },
  {
    id: 'valider',
    titre: 'Comment valider une inscription ?',
    mots: ['valider', 'validation', 'a valider', 'refuser inscription', 'compte a valider', 'verifier adresse'],
    reponse: [
      'Les abonnés qui s’inscrivent seuls attendent dans Abonnés › onglet « À valider ». Ouvrez la fiche (cliquez sur le numéro), vérifiez l’adresse, puis « Valider » (en choisissant l’équipe) ou « Refuser » avec un motif.',
      'L’abonné est prévenu par SMS dans les deux cas.',
    ],
    action: { libelle: 'Voir les inscriptions à valider', cible: 'page:abonnes:A_VALIDER' },
    pour: CHEFS,
  },
  {
    id: 'chercher-abonne',
    titre: 'Comment retrouver un abonné ?',
    mots: ['chercher', 'rechercher', 'trouver', 'retrouver abonne', 'fiche abonne', 'numero abonne', 'zone', 'commune', 'filtrer'],
    reponse: [
      'Page Abonnés : tapez un nom, un numéro d’abonné, un téléphone ou une avenue, puis « Chercher ». Le choix « Zone » limite la liste à une commune, avec le nombre d’abonnés dans chacune.',
      'Cliquez sur le numéro pour ouvrir la fiche : passages, demandes, paiements, crédit, et les modifications (état, équipe, formule).',
    ],
    action: { libelle: 'Ouvrir les abonnés', cible: 'page:abonnes' },
  },
  {
    id: 'demandes',
    titre: 'Comment traiter une demande de passage ?',
    mots: ['demande', 'demandes', 'passage supplementaire', 'planifier', 'annuler demande', 'rembourser', 'terminer demande'],
    reponse: [
      'Page Demandes : les demandes « à traiter » arrivent en premier. Pour chacune : « Planifier » (jour et équipe — l’abonné est prévenu par SMS), puis « Terminé » une fois passé. « Annuler » rembourse le crédit débité.',
      'Le choix « Zone » montre les demandes d’une commune, avec leur nombre par commune.',
    ],
    action: { libelle: 'Ouvrir les demandes', cible: 'page:demandes' },
    pour: CHEFS,
  },
  {
    id: 'tournees',
    titre: 'Comment fonctionnent les tournées ?',
    mots: ['tournee', 'tournees', 'passages du jour', 'preparer tournee', 'valider passage', 'collecte', 'equipe de tournee', 'jours de passage'],
    reponse: [
      'Tournées › « Équipes » définit une fois pour toutes les jours de passage et la commune de chaque équipe.',
      'Tournées › « Passages du jour » : choisissez la date, puis « Préparer la tournée de ce jour » crée les passages chez les abonnés des équipes qui travaillent ce jour-là. Les équipes notent le résultat sur leur téléphone ; vous validez ou refusez ensuite.',
      'Le lien « Planning de ce jour » ouvre le planning à la même date.',
    ],
    action: { libelle: 'Ouvrir les tournées', cible: 'page:tournees' },
    pour: CHEFS,
  },
  {
    id: 'planning',
    titre: 'Comment préparer le planning du jour ?',
    mots: ['planning', 'planning du jour', 'affectation', 'affecter', 'publier', 'prevenir', 'chauffeur', 'eboueurs', 'vehicule du jour', 'copier planning'],
    reponse: [
      'Planning du jour : pour chaque équipe, choisissez le véhicule, le chauffeur, le superviseur et les éboueurs, puis « Enregistrer ». « Reprendre le planning du… » copie un autre jour.',
      '« Publier et prévenir » envoie un SMS à chacun ; ils retrouvent leur journée dans l’application terrain. Après un changement, « Prévenir les changements » ne prévient que les personnes concernées.',
      'Chaque équipe a un lien « Voir ses passages » vers sa tournée du même jour. Le départ et le retour du véhicule s’affichent ici dès que le chauffeur les note.',
    ],
    action: { libelle: 'Ouvrir le planning', cible: 'page:planning' },
    pour: CHEFS,
  },
  {
    id: 'planning-vs-tournees',
    titre: 'Quelle différence entre planning et tournées ?',
    mots: ['difference planning tournees', 'planning ou tournee', 'planning et tournees', 'difference'],
    reponse: [
      '• Planning du jour : qui travaille et avec quel véhicule, publié par SMS aux équipes.',
      '• Tournées : chez qui l’équipe passe ce jour-là, le résultat de chaque passage et sa validation.',
      'Les deux pages sont reliées par un lien, à la même date.',
    ],
    pour: CHEFS,
  },
  {
    id: 'encaisser',
    titre: 'Comment encaisser un paiement ?',
    mots: ['encaisser', 'encaissement', 'especes', 'cash', 'virement', 'recharger credit', 'paiement', 'payer', 'dollars', 'usd', 'mois abonnement'],
    reponse: [
      'Paiements › « + Encaisser » : tapez le nom ou le téléphone de l’abonné et choisissez-le dans la liste. Indiquez ce que couvre le paiement ; pour un abonnement, le mois (« Abonnement · novembre 2026 »). Puis le montant, la devise et le mode (espèces ou virement).',
      'Pour un abonné mensuel, l’abonnement du mois en cours et son prix convenu sont proposés d’office.',
      'Les espèces créditent l’abonné tout de suite. Un virement reste « à rapprocher » jusqu’à ce que vous le retrouviez sur le relevé.',
      'La devise se choisit dans la liste des devises : le montant est converti en francs au taux du jour (le crédit est tenu en francs) et le montant reçu est gardé. Sur le terrain, l’onglet « Encaisser » fait la même chose.',
    ],
    action: { libelle: 'Ouvrir les paiements', cible: 'page:paiements' },
  },
  {
    id: 'rapprocher',
    titre: 'Comment rapprocher un virement ?',
    mots: ['rapprocher', 'rapprochement', 'virement', 'releve', 'a rapprocher', 'confirmer paiement'],
    reponse: ['Paiements › onglet « À rapprocher » : quand vous voyez le virement sur le relevé bancaire, confirmez-le ; le crédit est alors ajouté à l’abonné. Un virement introuvable peut être refusé.'],
    action: { libelle: 'Voir les virements à rapprocher', cible: 'page:paiements:A_RAPPROCHER' },
    pour: CHEFS,
  },
  {
    id: 'mobile-money',
    titre: 'Comment les abonnés paient-ils en ligne ?',
    mots: ['mobile money', 'flexpay', 'airtel', 'orange money', 'm-pesa', 'mpesa', 'afrimoney', 'carte', 'paiement en ligne'],
    reponse: [
      'Depuis leur espace (Crédit › Recharger), par Airtel Money, Orange Money, M-Pesa, Afrimoney ou carte bancaire, via FlexPay. Le crédit est ajouté dès que FlexPay confirme le paiement.',
      'Ces paiements apparaissent dans la page Paiements avec leur état.',
    ],
  },
  {
    id: 'zones',
    titre: 'Comment ouvrir une nouvelle commune ?',
    mots: ['commune', 'zone', 'zones', 'ouvrir commune', 'desservie', 'prevenez moi', 'leads', 'contacts', 'messages du site'],
    reponse: [
      'Zones et contacts : chaque commune a un état (fermée, demandes reçues, ouverte). En ouvrant une commune, vous pouvez prévenir par SMS les personnes qui avaient demandé à l’être ; le site suit en moins d’une minute.',
      'La même page reçoit les messages du formulaire de contact du site, à traiter.',
    ],
    action: { libelle: 'Ouvrir les zones', cible: 'page:zones' },
    pour: CHEFS,
  },
  {
    id: 'realisations',
    titre: 'Comment publier une réalisation sur le site ?',
    mots: ['realisation', 'realisations', 'avant apres', 'photos', 'chantier', 'publier site', 'nos travaux'],
    reponse: ['Réalisations › « + Ajouter une réalisation » : lieu, date, légende et deux photos (avant, après). Elle est créée en brouillon ; « Publier » l’affiche sur la page « Nos travaux » du site.'],
    action: { libelle: 'Ouvrir les réalisations', cible: 'page:realisations' },
    pour: CHEFS,
  },
  {
    id: 'equipe-site',
    titre: 'Comment modifier l’équipe affichée sur le site ?',
    mots: ['equipe du site', 'notre equipe', 'photo equipe', 'membres site', 'afficher sur le site'],
    reponse: ['Équipe du site : ajoutez une personne (nom, fonction en français et en anglais, photo avec son accord), réordonnez avec les flèches, masquez ou affichez-la. C’est distinct du personnel de terrain.'],
    action: { libelle: 'Ouvrir l’équipe du site', cible: 'page:equipeSite' },
    pour: CHEFS,
  },
  {
    id: 'personnel',
    titre: 'Comment ajouter un chauffeur ou un éboueur ?',
    mots: ['ajouter personne', 'personnel', 'equipe terrain', 'chauffeur', 'eboueur', 'agent', 'employe', 'nouveau collaborateur', 'desactiver compte'],
    reponse: [
      'Équipe terrain › « + Ajouter une personne » : nom, téléphone, poste et équipe habituelle. La personne se connecte ensuite avec son téléphone (code SMS) : le back-office pour les superviseurs et le recouvrement, l’application terrain pour les chauffeurs et éboueurs.',
      'Une personne qui part se désactive : elle ne peut plus se connecter, son historique reste.',
    ],
    action: { libelle: 'Ouvrir l’équipe terrain', cible: 'page:equipe' },
    pour: CHEFS,
  },
  {
    id: 'vehicules',
    titre: 'Comment gérer les véhicules ?',
    mots: ['vehicule', 'vehicules', 'camion', 'tricycle', 'parc', 'panne', 'assurance', 'controle technique', 'plaque', 'kilometrage'],
    reponse: [
      'Parc et équipements › Véhicules : « + Ajouter un véhicule » (type, nom, plaque, capacité, compteur, état, dates d’assurance et de contrôle technique). Une alerte apparaît 30 jours avant la fin des papiers.',
      'Un véhicule en panne ou en entretien ne peut pas être affecté dans le planning. Le compteur se met à jour avec les départs et retours des chauffeurs.',
    ],
    action: { libelle: 'Ouvrir le parc', cible: 'page:parc:vehicules' },
    pour: CHEFS,
  },
  {
    id: 'incidents',
    titre: 'Où voir les pannes signalées ?',
    mots: ['probleme', 'problemes signales', 'incident', 'incidents', 'panne signalee', 'accident', 'signalement'],
    reponse: [
      'Parc et équipements › « Problèmes signalés » : ce que les équipes signalent depuis leur téléphone (panne, accident, équipement abîmé). Les superviseurs reçoivent un SMS à chaque signalement.',
      'Marquez un problème résolu ; si le véhicule avait été mis en panne, vous pouvez le remettre en service en même temps.',
    ],
    action: { libelle: 'Voir les problèmes signalés', cible: 'page:parc:incidents' },
    pour: CHEFS,
  },
  {
    id: 'entretien',
    titre: 'Comment suivre l’entretien des véhicules ?',
    mots: ['entretien', 'vidange', 'pneus', 'freins', 'revision', 'reparation', 'echeance', 'maintenance', 'garage'],
    reponse: [
      'Parc et équipements › Entretien : « À prévoir » liste ce qui est bientôt dû ou en retard (entretiens, assurance, contrôle technique).',
      '« Enregistrer un entretien » : véhicule, sorte, compteur, coût (dans la devise de votre choix) et prochaine échéance — proposée selon la sorte (vidange : +5 000 km ou 3 mois). L’alerte part au premier atteint.',
    ],
    action: { libelle: 'Ouvrir l’entretien', cible: 'page:parc:entretien' },
    pour: CHEFS,
  },
  {
    id: 'couts',
    titre: 'Combien coûte chaque véhicule ?',
    mots: ['cout', 'couts', 'carburant', 'plein', 'litres', 'rapport', 'rapport mensuel', 'excel', 'export', 'cout au km', 'depenses'],
    reponse: [
      'Parc et équipements › Carburant et coûts : le rapport du mois donne, par véhicule, les jours de sortie, les kilomètres, les litres, le carburant, l’entretien, le total et le coût au kilomètre, comparé au mois précédent. « Télécharger (Excel) » l’exporte.',
      'Notez chaque plein avec « Ajouter un plein » : le prix du litre se calcule tout seul.',
    ],
    action: { libelle: 'Ouvrir les coûts', cible: 'page:parc:couts' },
    pour: CHEFS,
  },
  {
    id: 'equipements',
    titre: 'Comment remettre un équipement à quelqu’un ?',
    mots: ['equipement', 'equipements', 'gilet', 'gants', 'bottes', 'pelle', 'stock', 'remettre', 'dotation', 'epi'],
    reponse: [
      'Parc et équipements › Équipements : le stock par sorte de pièce. « Remettre un équipement » l’attribue nommément ; la personne confirme la réception dans « Ma journée » sur son téléphone.',
      'Une remise se clôt en « Rendu » (retour en stock), « Perdu » ou « Abîmé » (sortie du stock).',
    ],
    action: { libelle: 'Ouvrir les équipements', cible: 'page:parc:equipements' },
    pour: CHEFS,
  },
  {
    id: 'tarifs',
    titre: 'Comment modifier les tarifs ?',
    mots: ['tarif', 'tarifs', 'prix', 'grille tarifaire', 'modifier prix', 'tarification', 'reference', 'abonnement mensuel', 'prix passage'],
    reponse: [
      'Réglages › Tarifs (direction seulement) : ajoutez, modifiez, masquez ou réordonnez les lignes de la grille, chacune avec sa devise.',
      'Dans chaque formule, le tarif « Référence » fixe le prix appliqué aux abonnés de l’application ; le prix d’un passage est débité en francs, au taux du jour. Le site affiche la grille en moins d’une minute.',
    ],
    action: { libelle: 'Ouvrir les tarifs', cible: 'page:reglages' },
    pour: CHEFS,
  },
  {
    id: 'devises',
    titre: 'Comment ajouter une devise ou changer le taux ?',
    mots: ['devise', 'devises', 'taux', 'dollar', 'usd', 'euro', 'franc', 'cdf', 'change', 'devise par defaut'],
    reponse: [
      'Réglages › Devises (direction) : ajoutez une devise avec son taux (combien de francs vaut une unité), changez le taux, choisissez la devise par défaut du tableau de bord.',
      'Toutes les listes de devises de la plateforme (tarifs, encaissements, coûts) viennent de là. Les montants restent stockés en francs.',
    ],
    action: { libelle: 'Ouvrir les réglages', cible: 'page:reglages' },
    pour: ADMIN,
  },
  {
    id: 'reglages',
    titre: 'Que contiennent les réglages ?',
    mots: ['reglages', 'parametres', 'configuration', 'canaux', 'sms', 'whatsapp', 'chiffres du site', 'passages par semaine'],
    reponse: ['Réglages (direction) : Tarifs, Abonnement (passages par semaine), Messages aux abonnés (SMS, WhatsApp), Chiffres du site public, Devises. Chaque carte s’enregistre seule ; le site lit ces valeurs sans être republié.'],
    action: { libelle: 'Ouvrir les réglages', cible: 'page:reglages' },
    pour: ADMIN,
  },
  {
    id: 'compte',
    titre: 'Comment changer mon mot de passe ?',
    mots: ['mot de passe', 'mon compte', 'connexion', 'se connecter', 'deconnexion', 'code sms', 'oublie'],
    reponse: [
      'En bas du menu, « Mon compte » : créez ou changez votre mot de passe. Vous pouvez toujours vous connecter avec un code reçu par SMS ; « mot de passe oublié » envoie un code pour en choisir un nouveau.',
      'Après cinq essais ratés, le numéro est bloqué quinze minutes.',
    ],
    action: { libelle: 'Ouvrir mon compte', cible: 'page:compte' },
  },
  {
    id: 'terrain',
    titre: 'Comment les équipes utilisent-elles leur téléphone ?',
    mots: ['application terrain', 'telephone', 'terrain', 'ma journee', 'hors ligne', 'sans reseau'],
    reponse: [
      'L’application terrain (adresse /terrain, installable sur l’écran d’accueil) montre la tournée de l’équipe, « Ma journée » (équipe, véhicule, départ et retour, signalement d’un problème, équipements) et, pour le recouvrement, l’encaissement.',
      'Sans réseau, les résultats de passage sont gardés sur le téléphone et envoyés au retour de la connexion.',
    ],
  },
];
