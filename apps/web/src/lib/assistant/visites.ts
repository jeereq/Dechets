import type { EtapeVisite } from '@/components/aide/VisiteGuidee';

/** Clés de stockage : changer le suffixe relance la visite pour tout le monde après une refonte. */
export const CLE_VISITE = {
  gestion: 'benime_visite_gestion_v2',
  abonne: 'benime_visite_abonne_v1',
  terrain: 'benime_visite_terrain_v1',
} as const;

/** Une page du back-office et ses étapes ; `page` et `chapitre` sont ajoutés à chaque étape. */
interface PageVisite {
  page: string;
  titre: string;
  etapes: EtapeVisite[];
}

/** Ce qui s'affiche quand une liste est vide : l'étape montre alors cet encart plutôt que d'être sautée. */
const OU_VIDE = ', main .gs-vide';

/**
 * Back-office : chaque page expliquée élément par élément. Les étapes dont l'élément n'existe pas
 * (page réservée à un autre poste, bouton absent) sont sautées pendant la visite.
 */
export const PAGES_VISITE_GESTION: PageVisite[] = [
  {
    page: 'tableau',
    titre: 'Tableau de bord',
    etapes: [
      { cible: 'menu-tableau', titre: 'Votre page d’accueil', texte: 'Le menu de gauche mène à chaque page. Le tableau de bord résume ce qui demande une action aujourd’hui.' },
      { selecteur: '.gt-hero', titre: 'Votre journée', texte: 'Le résumé du jour. Le bouton vert ouvre directement la première chose à traiter.' },
      { selecteur: '.gt-actions', titre: 'À traiter', texte: 'Chaque carte compte ce qui attend : demandes, inscriptions, passages à valider, virements à rapprocher, pannes, entretiens. Une carte cochée est à zéro. Cliquez sur une carte pour ouvrir la page déjà filtrée.' },
      { selecteur: '.gt-stats', titre: 'Chiffres clés', texte: 'Abonnés actifs, communes desservies, crédit total des abonnés et montant encaissé ce mois.' },
      { selecteur: '.gt-graphique', titre: 'Encaissements de la semaine', texte: 'Un bâton par jour ; le plus foncé est aujourd’hui. Survolez un bâton pour lire le montant exact.' },
      { selecteur: '.gt-recentes', titre: 'Demandes les plus anciennes', texte: 'Les demandes qui attendent depuis le plus longtemps, à planifier en priorité. « Tout voir » ouvre la page Demandes.' },
      { cible: 'guide-page', titre: 'Le guide de chaque page', texte: 'Sur chaque page, ce bouton explique la page où vous êtes, étape par étape. Utilisez-le dès que vous avez un doute.' },
    ],
  },
  {
    page: 'abonnes',
    titre: 'Abonnés',
    etapes: [
      { cible: 'menu-abonnes', titre: 'Abonnés', texte: 'Tous les ménages, appartements, bureaux, écoles… inscrits au service.' },
      { selecteur: 'main .gs-entete__actions', titre: 'Ajouter un abonné', texte: 'Ouvre la fiche d’inscription : nom, téléphone, commune, quartier, avenue et parcelle, puis la formule. En mensuel : nombre d’évacuations par semaine, jours de passage, type d’abonné et prix à payer. Le compte est actif tout de suite et l’abonné reçoit un SMS.' },
      { selecteur: 'main .gs-onglets', titre: 'Filtrer par état', texte: 'Tous, À valider (inscriptions faites sur le site, à vérifier), Actifs, Suspendus, Résiliés.' },
      { selecteur: 'main .gs-filtres input', titre: 'Chercher un abonné', texte: 'Tapez un nom, un numéro d’abonné (MN-…), un téléphone ou une avenue, puis « Chercher ».' },
      { selecteur: 'main .gs-filtre-zone', titre: 'Filtrer par zone', texte: 'Ne voir que les abonnés d’une commune. Le chiffre entre parenthèses donne leur nombre.' },
      { selecteur: 'main .gs-tableau tbody tr' + OU_VIDE, titre: 'La liste', texte: 'Une ligne par abonné : numéro, nom et téléphone, adresse, formule et type, crédit, état. Cliquez sur le numéro pour ouvrir sa fiche.' },
      { selecteur: 'main .gs-tableau tbody tr button', titre: 'La fiche de l’abonné', texte: 'Adresse, formule, prix à payer, jours de passage, crédit, demandes et paiements. Un superviseur y change l’état et l’équipe de collecte, et « Modifier l’abonnement » change le prix ou les jours.' },
      { selecteur: 'main .gs-pagination', titre: 'Pages suivantes', texte: '15 abonnés par page. Le nombre total de résultats est affiché ici.' },
    ],
  },
  {
    page: 'demandes',
    titre: 'Demandes',
    etapes: [
      { cible: 'menu-demandes', titre: 'Demandes de passage', texte: 'Les passages demandés par les abonnés en plus de leur tournée habituelle.' },
      { selecteur: 'main .gs-onglets', titre: 'Par état', texte: '« À traiter » regroupe les demandes reçues et planifiées. Les autres onglets gardent l’historique : terminées, annulées.' },
      { selecteur: 'main .gs-filtre-zone', titre: 'Par zone', texte: 'Ne voir que les demandes d’une commune, pour les grouper dans une même sortie.' },
      { selecteur: 'main .gs-demande' + OU_VIDE, titre: 'Traiter une demande', texte: 'Chaque carte donne l’abonné, l’adresse et le jour souhaité. « Planifier » fixe la date et l’équipe et prévient l’abonné par SMS ; « Terminer » une fois le passage fait ; « Annuler » rembourse son crédit.' },
    ],
  },
  {
    page: 'tournees',
    titre: 'Tournées',
    etapes: [
      { cible: 'menu-tournees', titre: 'Tournées', texte: 'Les passages réguliers : quelle équipe passe chez qui, et quel jour.' },
      { selecteur: 'main .gs-onglets', titre: 'Deux sections', texte: '« Tournées du jour » : chaque équipe d’une date, son avancement et ses passages. « Équipes » : les équipes et leurs jours de passage.' },
      { onglet: 'Tournées', selecteur: 'main .gs-filtres--panneau', titre: 'Préparer une journée', texte: 'Choisissez le jour. « Préparer la tournée de ce jour » ajoute tous les abonnés dont c’est le jour de passage.' },
      { onglet: 'Tournées', selecteur: 'main .gt-tournee', titre: 'Une tournée', texte: 'Chaque équipe du jour : véhicule, chauffeur, partie ou rentrée, et la barre d’avancement de ses passages. « Voir le détail » ouvre sa tournée complète.' },
      { onglet: 'Tournées', selecteur: 'main .gt-filtres-passages', titre: 'Filtrer les passages', texte: 'Par équipe, état (à faire, à valider…), résultat, commune, ou en cherchant un abonné. « Effacer les filtres » revient à toute la journée.' },
      { onglet: 'Tournées', selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: 'Les passages', texte: 'Abonné, adresse, équipe, état et résultat noté sur le terrain. Un superviseur valide ou refuse chaque passage fait ; un clic sur l’équipe ouvre sa tournée.' },
      { onglet: 'Équipes', selecteur: 'main .gs-barre-outils .gs-bouton--icone, main .gs-vide .gs-bouton--icone', titre: 'Nouvelle équipe', texte: 'Nom, véhicule, commune et jours de passage. Ces jours sont proposés à l’inscription des abonnés.' },
      { onglet: 'Équipes', selecteur: 'main .gt-filtres-passages', titre: 'Trouver une équipe', texte: 'Cherchez par nom d’équipe ou de membre, ou filtrez par commune, jour de passage et véhicule.' },
      { onglet: 'Équipes', selecteur: 'main .gs-cartes-liste' + OU_VIDE, titre: 'Les équipes', texte: 'Chaque équipe avec ses jours de passage. Modifiez-la ici ; ses abonnés se choisissent depuis leur fiche.' },
    ],
  },
  {
    page: 'planning',
    titre: 'Planning du jour',
    etapes: [
      { cible: 'menu-planning', titre: 'Planning du jour', texte: 'Qui travaille, dans quelle équipe et avec quel véhicule.' },
      { selecteur: 'main .gp-jour', titre: 'Choisir le jour', texte: 'Les flèches passent au jour précédent ou suivant ; la date se choisit aussi directement. Un jour passé se consulte seulement.' },
      { selecteur: 'main .gp-copie', titre: 'Reprendre un autre jour', texte: 'Copie le planning d’un autre jour, que vous ajustez ensuite : plus rapide que de tout refaire.' },
      { selecteur: 'main .gs-onglets', titre: 'Tableau ou cartes', texte: '« Tableau » montre toutes les équipes du jour sur une ligne chacune ; « Cartes » les détaille une par une, avec le lien vers leurs passages.' },
      { selecteur: 'main .gt-filtres-passages', titre: 'Filtrer le planning', texte: 'Cherchez une équipe, une personne ou un véhicule ; filtrez par état (non planifiées, brouillons, à reprévenir, avec une alerte), jour de travail ou véhicule habituel.' },
      { selecteur: 'main .gp-tableau' + OU_VIDE, titre: 'Le tableau du jour', texte: 'Pour chaque équipe : véhicule, chauffeur, superviseur et éboueurs. Une personne ou un véhicule choisi sur une ligne est grisé sur les autres. « Tout enregistrer » garde les équipes modifiées en brouillon.' },
      { selecteur: 'main .gs-entete__actions', titre: 'Imprimer, Excel, autres jours', texte: '« Imprimer » sort la feuille du jour, « Excel » la télécharge. « Appliquer à d’autres jours » recopie ce planning sur une période (par exemple toute la semaine), en choisissant les jours.' },
      { selecteur: 'main .gs-entete__actions', titre: 'Publier et prévenir', texte: 'Envoie un SMS à chaque personne du planning ; elle retrouve sa journée dans l’application terrain. Après un changement, seuls les concernés sont prévenus.' },
    ],
  },
  {
    page: 'paiements',
    titre: 'Paiements',
    etapes: [
      { cible: 'menu-paiements', titre: 'Paiements', texte: 'Tous les paiements : mobile money, carte, espèces et virements.' },
      { selecteur: 'main .gs-entete__actions', titre: 'Encaisser', texte: 'Cherchez l’abonné par son nom ou son téléphone, dites ce que couvre le paiement (pour un abonnement : le mois), puis le montant en FC ou en USD et le mode : espèces ou virement.' },
      { selecteur: 'main .gs-onglets', titre: 'Par état', texte: 'Reçus, en attente, à rapprocher (virements à retrouver sur le relevé bancaire), échecs.' },
      { selecteur: 'main .gs-filtres', titre: 'Chercher', texte: 'Par référence, nom ou numéro d’abonné, et par mode de paiement.' },
      { selecteur: 'main .gs-chiffres', titre: 'Le total', texte: 'La somme des paiements affichés et leur nombre.' },
      { selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: 'La liste', texte: 'Référence et objet (par exemple « Abonnement · novembre 2026 »), abonné, date, mode et montant. Pour un virement, « Confirmer » quand vous le voyez sur le relevé : le crédit est alors ajouté.' },
    ],
  },
  {
    page: 'zones',
    titre: 'Zones et contacts',
    etapes: [
      { cible: 'menu-zones', titre: 'Zones et contacts', texte: 'Les communes desservies et les messages reçus par le site.' },
      { onglet: 'Communes', selecteur: 'main .gs-tableau-boite', titre: 'Les communes', texte: 'Desservie ou pas, nombre d’abonnés et de personnes qui attendent l’ouverture. Ouvrir une commune prévient ces personnes par SMS.' },
      { onglet: 'Messages', selecteur: 'main .gs-cartes-liste' + OU_VIDE, titre: 'Messages du site', texte: 'Les messages envoyés depuis le formulaire de contact. Marquez-les traités une fois la réponse donnée.' },
    ],
  },
  {
    page: 'realisations',
    titre: 'Réalisations',
    etapes: [
      { cible: 'menu-realisations', titre: 'Réalisations', texte: 'Les chantiers montrés sur le site public, avec leurs photos.' },
      { selecteur: 'main .gs-entete__actions', titre: 'Ajouter une réalisation', texte: 'Titre, commune, date et photos avant et après. Elle reste en brouillon jusqu’à ce que vous la publiiez.' },
      { selecteur: 'main .gs-onglets', titre: 'Trier', texte: 'Toutes, publiées, brouillons, et celles où il manque des photos.' },
      { selecteur: 'main .gs-cartes-liste' + OU_VIDE, titre: 'Les réalisations', texte: 'Modifier, publier ou retirer du site chaque réalisation.' },
    ],
  },
  {
    page: 'equipeSite',
    titre: 'Équipe du site',
    etapes: [
      { cible: 'menu-equipeSite', titre: 'Équipe du site', texte: 'Les personnes présentées sur la page « Équipe » du site public.' },
      { selecteur: 'main .gs-entete__actions', titre: 'Ajouter une personne', texte: 'Nom, rôle et photo. Elle apparaît tout de suite sur le site.' },
      { selecteur: 'main .gs-cartes-liste .gs-demande' + OU_VIDE, titre: 'Ordre et affichage', texte: 'Les flèches changent l’ordre sur le site. Masquer une personne la retire du site sans la supprimer.' },
    ],
  },
  {
    page: 'equipe',
    titre: 'Équipe terrain',
    etapes: [
      { cible: 'menu-equipe', titre: 'Équipe terrain', texte: 'Les personnes qui travaillent pour BENIME et utilisent le back-office ou l’application terrain.' },
      { selecteur: 'main .gs-entete__actions', titre: 'Ajouter une personne', texte: 'Photo, nom, téléphone, rôle et équipe. Elle se connecte avec son téléphone. « Gérer les rôles » ouvre la liste des rôles et de leurs droits.' },
      { selecteur: 'main .gs-chiffres', titre: 'L’effectif', texte: 'Personnes actives, chauffeurs, éboueurs, et personnes qui n’ont pas encore d’équipe.' },
      { selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: 'La liste', texte: 'Chacun avec sa photo, son rôle et son équipe. « Modifier » change sa photo, son rôle ou son équipe ; « Désactiver » coupe l’accès de quelqu’un qui part, son historique est gardé.' },
    ],
  },
  {
    page: 'parc',
    titre: 'Parc et équipements',
    etapes: [
      { cible: 'menu-parc', titre: 'Parc et équipements', texte: 'Les véhicules, leur entretien, leur coût, et le matériel remis à chacun.' },
      { selecteur: 'main .gs-onglets', titre: 'Cinq sections', texte: 'Véhicules, problèmes signalés, entretien, carburant et coûts, équipements. Le chiffre sur un onglet signale ce qui attend.' },
      { onglet: 'Véhicules', selecteur: 'main .gs-barre-outils .gs-chiffres', titre: 'L’état du parc', texte: 'Véhicules au total, disponibles, en panne ou en entretien.' },
      { onglet: 'Véhicules', selecteur: 'main .gs-barre-outils .gs-bouton--icone', titre: 'Ajouter un véhicule', texte: 'Type, immatriculation, état et dates des papiers (assurance, contrôle technique) : vous êtes prévenu avant l’échéance.' },
      { onglet: 'Véhicules', selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: 'Les véhicules', texte: 'Changez l’état d’un véhicule (au garage, en panne…) ou modifiez sa fiche.' },
      { onglet: 'Problèmes', selecteur: 'main .gs-cartes-liste, main .gs-tableau-boite' + OU_VIDE, titre: 'Problèmes signalés', texte: 'Les pannes et soucis signalés depuis l’application terrain. Prenez-les en charge, puis marquez-les résolus.' },
      { onglet: 'Entretien', selecteur: 'main .gs-bouton--icone', titre: 'Enregistrer un entretien', texte: 'Vidange, pneus, freins, révision… avec le coût, le kilométrage et la date du prochain entretien.' },
      { onglet: 'Entretien', selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: 'Échéances et historique', texte: 'Les entretiens à prévoir (par date ou par kilométrage) puis tout ce qui a été fait.' },
      { onglet: 'Carburant', selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: 'Carburant et coûts', texte: 'Les pleins et le coût du mois par véhicule, comparé au mois précédent, avec un export Excel. « Ajouter un plein » note chaque passage à la pompe.' },
      { onglet: 'Équipements', selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: 'Équipements', texte: 'Les types de matériel (gants, bottes, gilets…) et leur stock. « Remettre un équipement » l’attribue à une personne, qui confirme la réception sur son téléphone.' },
    ],
  },
  {
    page: 'reglages',
    titre: 'Réglages',
    etapes: [
      { cible: 'menu-reglages', titre: 'Réglages', texte: 'Réservés à la direction : ce qui s’applique à toute la plateforme.' },
      { selecteur: 'main .gs-onglets', titre: 'Les thèmes', texte: 'Tarifs, abonnement, messages aux abonnés, chiffres du site public, devises et rôles.' },
      { onglet: 'Tarifs', selecteur: 'main .gs-pile .gs-theme, main .gs-tableau-boite', titre: 'La grille tarifaire', texte: 'Le prix par passage et le prix mensuel, par type d’abonné (Ménage, Appartement, Bureau…). La référence est le prix affiché sur le site ; les types sont proposés à l’inscription d’un abonné.' },
      { onglet: 'Abonnement', selecteur: 'main form.gs-theme', titre: 'Formule mensuelle', texte: 'Les règles de l’abonnement mensuel. « Enregistrer » les applique tout de suite.' },
      { onglet: 'Messages', selecteur: 'main form.gs-theme', titre: 'Messages aux abonnés', texte: 'SMS, WhatsApp, et le rappel envoyé la veille d’un passage.' },
      { onglet: 'Chiffres', selecteur: 'main form.gs-theme', titre: 'Chiffres du site public', texte: 'Les chiffres affichés sur la page d’accueil du site : tonnes collectées, part valorisée.' },
      { onglet: 'Rôles', selecteur: 'main .gs-roles', titre: 'Rôles', texte: 'Chaque rôle : sa fonction, ce qu’il ouvre et combien de personnes l’ont. « Nouveau rôle » en crée un ; « Modifier » coche ou décoche ses droits, et l’accès change tout de suite.' },
      { onglet: 'Devises', selecteur: 'main .gs-tableau-boite', titre: 'Devises', texte: 'Les devises acceptées et leur taux du jour. La devise par défaut sert à l’affichage ; le crédit des abonnés reste tenu en francs.' },
    ],
  },
  {
    page: 'compte',
    titre: 'Mon compte',
    etapes: [
      { cible: 'moi', titre: 'Mon compte', texte: 'Votre photo, votre nom et votre rôle. Cliquez dessus pour ouvrir votre compte ; la flèche à côté vous déconnecte.' },
      { selecteur: 'main .gs-compte', titre: 'Votre photo', texte: 'Ajoutez ou changez votre photo : elle apparaît dans le menu et pour vos collègues.' },
      { selecteur: 'main .gs-panneau:last-of-type', titre: 'Mot de passe', texte: 'Changez votre mot de passe ici.' },
      { selecteur: 'main .gs-entete__actions', titre: 'Revoir la visite', texte: 'Relance cette visite complète à tout moment.' },
    ],
  },
];

const avecPage = (p: PageVisite) => p.etapes.map((e) => ({ ...e, page: p.page, chapitre: p.titre }));

/** La visite complète : toutes les pages permises, dans l'ordre du menu. */
export function visiteGestion(pages: string[]): EtapeVisite[] {
  return [
    { titre: 'Bienvenue dans le back-office BENIME', texte: 'Cette visite parcourt chaque page et en montre chaque élément. « Page suivante » saute à la page d’après, « Quitter » l’arrête ; vous pourrez la reprendre depuis « Mon compte ».', chapitre: 'Bienvenue' },
    ...PAGES_VISITE_GESTION.filter((p) => pages.includes(p.page)).flatMap(avecPage),
    { cible: 'assistant', titre: 'Une question ?', texte: 'L’assistant répond aux questions sur chaque fonctionnalité et ouvre la bonne page. Essayez « comment encaisser » ou « ajouter un véhicule ».', chapitre: 'Mon compte' },
  ];
}

/** Le guide d'une seule page, sans l'étape du menu. */
export function visitePage(page: string): EtapeVisite[] {
  const p = PAGES_VISITE_GESTION.find((x) => x.page === page);
  return p ? avecPage({ ...p, etapes: p.etapes.filter((e) => !e.cible?.startsWith('menu-') && e.cible !== 'guide-page') }) : [];
}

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
