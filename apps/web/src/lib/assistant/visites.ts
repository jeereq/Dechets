import type { EtapeVisite } from '@/components/aide/VisiteGuidee';
import { trad } from '@/lib/i18n-gestion';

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
    titre: trad('Tableau de bord'),
    etapes: [
      { cible: 'menu-tableau', titre: trad('Votre page d’accueil'), texte: trad('Le menu de gauche mène à chaque page. Le tableau de bord résume ce qui demande une action aujourd’hui.') },
      { selecteur: '.gt-hero', titre: trad('Votre journée'), texte: trad('Le résumé du jour. Le bouton vert ouvre directement la première chose à traiter.') },
      { selecteur: '.gt-actions', titre: trad('À traiter'), texte: trad('Chaque carte compte ce qui attend : demandes, inscriptions, passages à valider, virements à rapprocher, pannes, entretiens. Une carte cochée est à zéro. Cliquez sur une carte pour ouvrir la page déjà filtrée.') },
      { selecteur: '.gt-stats', titre: trad('Chiffres clés'), texte: trad('Abonnés actifs, communes desservies, crédit total des abonnés et montant encaissé ce mois.') },
      { selecteur: '.gt-graphique', titre: trad('Encaissements de la semaine'), texte: trad('Un bâton par jour ; le plus foncé est aujourd’hui. Survolez un bâton pour lire le montant exact.') },
      { selecteur: '.gt-recentes', titre: trad('Demandes les plus anciennes'), texte: trad('Les demandes qui attendent depuis le plus longtemps, à planifier en priorité. « Tout voir » ouvre la page Demandes.') },
      { cible: 'guide-page', titre: trad('Le guide de chaque page'), texte: trad('Sur chaque page, ce bouton explique la page où vous êtes, étape par étape. Utilisez-le dès que vous avez un doute.') },
    ],
  },
  {
    page: 'abonnes',
    titre: trad('Abonnés'),
    etapes: [
      { cible: 'menu-abonnes', titre: trad('Abonnés'), texte: trad('Tous les ménages, appartements, bureaux, écoles… inscrits au service.') },
      { selecteur: 'main .gs-entete__actions', titre: trad('Ajouter un abonné'), texte: trad('Ouvre la fiche d’inscription : nom, téléphone, commune, quartier, avenue et parcelle, puis la formule. En mensuel : nombre d’évacuations par semaine, jours de passage, type d’abonné et prix à payer. Le compte est actif tout de suite et l’abonné reçoit un SMS.') },
      { selecteur: 'main .gs-onglets', titre: trad('Filtrer par état'), texte: trad('Tous, À valider (inscriptions faites sur le site, à vérifier), Actifs, Suspendus, Résiliés.') },
      { selecteur: 'main .gs-filtres input', titre: trad('Chercher un abonné'), texte: trad('Tapez un nom, un numéro d’abonné (MN-…), un téléphone ou une avenue, puis « Chercher ».') },
      { selecteur: 'main .gs-filtre-zone', titre: trad('Filtrer par zone'), texte: trad('Ne voir que les abonnés d’une commune. Le chiffre entre parenthèses donne leur nombre.') },
      { selecteur: 'main .gs-tableau tbody tr' + OU_VIDE, titre: trad('La liste'), texte: trad('Une ligne par abonné : numéro, nom et téléphone, adresse, formule et type, crédit, état. Cliquez sur le numéro pour ouvrir sa fiche.') },
      { selecteur: 'main .gs-tableau tbody tr button', titre: trad('La fiche de l’abonné'), texte: trad('Adresse, formule, prix à payer, jours de passage, crédit, demandes et paiements. Un superviseur y change l’état et l’équipe de collecte, et « Modifier l’abonnement » change le prix ou les jours.') },
      { selecteur: 'main .gs-pagination', titre: trad('Pages suivantes'), texte: trad('15 abonnés par page. Le nombre total de résultats est affiché ici.') },
    ],
  },
  {
    page: 'demandes',
    titre: trad('Demandes'),
    etapes: [
      { cible: 'menu-demandes', titre: trad('Demandes de passage'), texte: trad('Les passages demandés par les abonnés en plus de leur évacuation habituelle.') },
      { selecteur: 'main .gs-onglets', titre: trad('Par état'), texte: trad('« À traiter » regroupe les demandes reçues et planifiées. Les autres onglets gardent l’historique : terminées, annulées.') },
      { selecteur: 'main .gs-filtre-zone', titre: trad('Par zone'), texte: trad('Ne voir que les demandes d’une commune, pour les grouper dans une même sortie.') },
      { selecteur: 'main .gs-demande' + OU_VIDE, titre: trad('Traiter une demande'), texte: trad('Chaque carte donne l’abonné, l’adresse et le jour souhaité. « Planifier » fixe la date et l’équipe et prévient l’abonné par SMS ; « Terminer » une fois le passage fait ; « Annuler » rembourse son crédit.') },
    ],
  },
  {
    page: 'tournees',
    titre: trad('Évacuations'),
    etapes: [
      { cible: 'menu-tournees', titre: trad('Évacuations'), texte: trad('Les passages réguliers : quelle équipe passe chez qui, et quel jour.') },
      { selecteur: 'main .gs-onglets', titre: trad('Deux sections'), texte: trad('« Évacuations du jour » : chaque équipe d’une date, son avancement et ses passages. « Équipes » : les équipes et leurs jours de passage.') },
      { onglet: trad('Évacuations'), selecteur: 'main .gs-filtres--panneau', titre: trad('Préparer une journée'), texte: trad('Choisissez le jour. « Préparer l’évacuation de ce jour » ajoute tous les abonnés dont c’est le jour de passage.') },
      { onglet: trad('Évacuations'), selecteur: 'main .gt-tournee', titre: trad('Une évacuation'), texte: trad('Chaque équipe du jour : véhicule, chauffeur, partie ou rentrée, et la barre d’avancement de ses passages. « Voir le détail » ouvre son évacuation complète.') },
      { onglet: trad('Évacuations'), selecteur: 'main .gt-filtres-passages', titre: trad('Filtrer les passages'), texte: trad('Par équipe, état (à faire, à valider…), résultat, commune, ou en cherchant un abonné. « Effacer les filtres » revient à toute la journée.') },
      { onglet: trad('Évacuations'), selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: trad('Les passages'), texte: trad('Abonné, adresse, équipe, état et résultat noté sur le terrain. Un superviseur valide ou refuse chaque passage fait ; un clic sur l’équipe ouvre son évacuation.') },
      { onglet: trad('Équipes'), selecteur: 'main .gs-barre-outils .gs-bouton--icone, main .gs-vide .gs-bouton--icone', titre: trad('Nouvelle équipe'), texte: trad('Nom, véhicule, commune et jours de passage. Ces jours sont proposés à l’inscription des abonnés.') },
      { onglet: trad('Équipes'), selecteur: 'main .gt-filtres-passages', titre: trad('Trouver une équipe'), texte: trad('Cherchez par nom d’équipe ou de membre, ou filtrez par commune, jour de passage et véhicule.') },
      { onglet: trad('Équipes'), selecteur: 'main .gs-cartes-liste' + OU_VIDE, titre: trad('Les équipes'), texte: trad('Chaque équipe avec ses jours de passage. Modifiez-la ici ; ses abonnés se choisissent depuis leur fiche.') },
    ],
  },
  {
    page: 'planning',
    titre: trad('Planning du jour'),
    etapes: [
      { cible: 'menu-planning', titre: trad('Planning du jour'), texte: trad('Qui travaille, dans quelle équipe et avec quel véhicule.') },
      { selecteur: 'main .gp-jour', titre: trad('Choisir le jour'), texte: trad('Les flèches passent au jour précédent ou suivant ; la date se choisit aussi directement. Un jour passé se consulte seulement.') },
      { selecteur: 'main .gp-copie', titre: trad('Reprendre un autre jour'), texte: trad('Copie le planning d’un autre jour, que vous ajustez ensuite : plus rapide que de tout refaire.') },
      { selecteur: 'main .gs-onglets', titre: trad('Tableau ou cartes'), texte: trad('« Tableau » montre toutes les équipes du jour sur une ligne chacune ; « Cartes » les détaille une par une, avec le lien vers leurs passages.') },
      { selecteur: 'main .gt-filtres-passages', titre: trad('Filtrer le planning'), texte: trad('Cherchez une équipe, une personne ou un véhicule ; filtrez par état (non planifiées, brouillons, à reprévenir, avec une alerte), jour de travail ou véhicule habituel.') },
      { selecteur: 'main .gp-tableau' + OU_VIDE, titre: trad('Le tableau du jour'), texte: trad('Pour chaque équipe : véhicule, chauffeur, superviseur et éboueurs. Une personne ou un véhicule choisi sur une ligne est grisé sur les autres. « Tout enregistrer » garde les équipes modifiées en brouillon.') },
      { selecteur: 'main .gs-entete__actions', titre: trad('Imprimer, Excel, autres jours'), texte: trad('« Imprimer » sort la feuille du jour, « Excel » la télécharge. « Appliquer à d’autres jours » recopie ce planning sur une période (par exemple toute la semaine), en choisissant les jours.') },
      { selecteur: 'main .gs-entete__actions', titre: trad('Publier et prévenir'), texte: trad('Envoie un SMS à chaque personne du planning ; elle retrouve sa journée dans l’application terrain. Après un changement, seuls les concernés sont prévenus.') },
    ],
  },
  {
    page: 'paiements',
    titre: trad('Paiements'),
    etapes: [
      { cible: 'menu-paiements', titre: trad('Paiements'), texte: trad('Tous les paiements : mobile money, carte, espèces et virements.') },
      { selecteur: 'main .gs-entete__actions', titre: trad('Encaisser'), texte: trad('Cherchez l’abonné par son nom ou son téléphone, dites ce que couvre le paiement (pour un abonnement : le mois), puis le montant en FC ou en USD et le mode : espèces ou virement.') },
      { selecteur: 'main .gs-onglets', titre: trad('Par état'), texte: trad('Reçus, en attente, à rapprocher (virements à retrouver sur le relevé bancaire), échecs.') },
      { selecteur: 'main .gs-filtres', titre: trad('Chercher'), texte: trad('Par référence, nom ou numéro d’abonné, et par mode de paiement.') },
      { selecteur: 'main .gs-chiffres', titre: trad('Le total'), texte: trad('La somme des paiements affichés et leur nombre.') },
      { selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: trad('La liste'), texte: trad('Référence et objet (par exemple « Abonnement · novembre 2026 »), abonné, date, mode et montant. Pour un virement, « Confirmer » quand vous le voyez sur le relevé : le crédit est alors ajouté.') },
    ],
  },
  {
    page: 'zones',
    titre: trad('Zones et contacts'),
    etapes: [
      { cible: 'menu-zones', titre: trad('Zones et contacts'), texte: trad('Les communes desservies et les messages reçus par le site.') },
      { onglet: trad('Communes'), selecteur: 'main .gs-tableau-boite', titre: trad('Les communes'), texte: trad('Desservie ou pas, nombre d’abonnés et de personnes qui attendent l’ouverture. Ouvrir une commune prévient ces personnes par SMS.') },
      { onglet: trad('Messages'), selecteur: 'main .gs-cartes-liste' + OU_VIDE, titre: trad('Messages du site'), texte: trad('Les messages envoyés depuis le formulaire de contact. Marquez-les traités une fois la réponse donnée.') },
    ],
  },
  {
    page: 'actualites',
    titre: trad('Actualités'),
    etapes: [
      { cible: 'menu-actualites', titre: trad('Actualités'), texte: trad('Le fil d’actualités : sur le site, dans l’espace des abonnés et dans l’application des équipes.') },
      { selecteur: 'main .gs-entete__actions', titre: trad('Nouvelle publication'), texte: trad('Titre, texte, photo et, si besoin, la version anglaise. Cochez qui la voit : site public, abonnés, équipes de terrain.') },
      { selecteur: 'main .gs-cartes-liste' + OU_VIDE, titre: trad('Les publications'), texte: trad('Publiez, retirez ou modifiez chaque publication. Un brouillon n’apparaît nulle part.') },
    ],
  },
  {
    page: 'realisations',
    titre: trad('Réalisations'),
    etapes: [
      { cible: 'menu-realisations', titre: trad('Réalisations'), texte: trad('Les chantiers montrés sur le site public, avec leurs photos.') },
      { selecteur: 'main .gs-entete__actions', titre: trad('Ajouter une réalisation'), texte: trad('Titre, commune, date et photos avant et après. Elle reste en brouillon jusqu’à ce que vous la publiiez.') },
      { selecteur: 'main .gs-onglets', titre: trad('Trier'), texte: trad('Toutes, publiées, brouillons, et celles où il manque des photos.') },
      { selecteur: 'main .gs-cartes-liste' + OU_VIDE, titre: trad('Les réalisations'), texte: trad('Modifier, publier ou retirer du site chaque réalisation.') },
    ],
  },
  {
    page: 'equipeSite',
    titre: trad('Équipe dirigeante'),
    etapes: [
      { cible: 'menu-equipeSite', titre: trad('Équipe dirigeante'), texte: trad('Les personnes présentées sur la page « Équipe » du site public.') },
      { selecteur: 'main .gs-entete__actions', titre: trad('Ajouter une personne'), texte: trad('Nom, rôle et photo. Elle apparaît tout de suite sur le site.') },
      { selecteur: 'main .gs-cartes-liste .gs-demande' + OU_VIDE, titre: trad('Ordre et affichage'), texte: trad('Les flèches changent l’ordre sur le site. Masquer une personne la retire du site sans la supprimer.') },
    ],
  },
  {
    page: 'equipe',
    titre: trad('Équipe terrain'),
    etapes: [
      { cible: 'menu-equipe', titre: trad('Équipe terrain'), texte: trad('Les personnes qui travaillent pour BENIME et utilisent le back-office ou l’application terrain.') },
      { selecteur: 'main .gs-entete__actions', titre: trad('Ajouter une personne'), texte: trad('Photo, nom, téléphone, rôle et équipe. Elle se connecte avec son téléphone. « Gérer les rôles » ouvre la liste des rôles et de leurs droits.') },
      { selecteur: 'main .gs-chiffres', titre: trad('L’effectif'), texte: trad('Personnes actives, chauffeurs, éboueurs, et personnes qui n’ont pas encore d’équipe.') },
      { selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: trad('La liste'), texte: trad('Chacun avec sa photo, son rôle et son équipe. « Modifier » change sa photo, son rôle ou son équipe ; « Désactiver » coupe l’accès de quelqu’un qui part, son historique est gardé.') },
    ],
  },
  {
    page: 'parc',
    titre: trad('Parc et équipements'),
    etapes: [
      { cible: 'menu-parc', titre: trad('Parc et équipements'), texte: trad('Les véhicules, leur entretien, leur coût, et le matériel remis à chacun.') },
      { selecteur: 'main .gs-onglets', titre: trad('Cinq sections'), texte: trad('Véhicules, problèmes signalés, entretien, carburant et coûts, équipements. Le chiffre sur un onglet signale ce qui attend.') },
      { onglet: trad('Véhicules'), selecteur: 'main .gs-barre-outils .gs-chiffres', titre: trad('L’état du parc'), texte: trad('Véhicules au total, disponibles, en panne ou en entretien.') },
      { onglet: trad('Véhicules'), selecteur: 'main .gs-barre-outils .gs-bouton--icone', titre: trad('Ajouter un véhicule'), texte: trad('Type, immatriculation, état et dates des papiers (assurance, contrôle technique) : vous êtes prévenu avant l’échéance.') },
      { onglet: trad('Véhicules'), selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: trad('Les véhicules'), texte: trad('Changez l’état d’un véhicule (au garage, en panne…) ou modifiez sa fiche.') },
      { onglet: trad('Problèmes'), selecteur: 'main .gs-cartes-liste, main .gs-tableau-boite' + OU_VIDE, titre: trad('Problèmes signalés'), texte: trad('Les pannes et soucis signalés depuis l’application terrain. Prenez-les en charge, puis marquez-les résolus.') },
      { onglet: trad('Entretien'), selecteur: 'main .gs-bouton--icone', titre: trad('Enregistrer un entretien'), texte: trad('Vidange, pneus, freins, révision… avec le coût, le kilométrage et la date du prochain entretien.') },
      { onglet: trad('Entretien'), selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: trad('Échéances et historique'), texte: trad('Les entretiens à prévoir (par date ou par kilométrage) puis tout ce qui a été fait.') },
      { onglet: trad('Carburant'), selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: trad('Carburant et coûts'), texte: trad('Les pleins et le coût du mois par véhicule, comparé au mois précédent, avec un export Excel. « Ajouter un plein » note chaque passage à la pompe.') },
      { onglet: trad('Équipements'), selecteur: 'main .gs-tableau-boite' + OU_VIDE, titre: trad('Équipements'), texte: trad('Les types de matériel (gants, bottes, gilets…) et leur stock. « Remettre un équipement » l’attribue à une personne, qui confirme la réception sur son téléphone.') },
      { onglet: trad('Équipements'), selecteur: 'main .gs-theme:last-of-type', titre: trad('Vendu aux abonnés'), texte: trad('Les sachets poubelle et autres fournitures vendus aux ménages : payés sur place ou sur leur crédit.') },
    ],
  },
  {
    page: 'notifications',
    titre: trad('Notifications'),
    etapes: [
      { cible: 'menu-notifications', titre: trad('Notifications'), texte: trad('Ce que les autres ont modifié au parc et aux équipements. La pastille compte les nouvelles.') },
      { selecteur: 'main .gs-notifs' + OU_VIDE, titre: trad('Les modifications'), texte: trad('Qui a fait quoi et quand ; « Voir » ouvre l’onglet concerné. Les nouvelles sont marquées en vert.') },
    ],
  },
  {
    page: 'reglages',
    titre: trad('Réglages'),
    etapes: [
      { cible: 'menu-reglages', titre: trad('Réglages'), texte: trad('Réservés à la direction : ce qui s’applique à toute la plateforme.') },
      { selecteur: 'main .gs-onglets', titre: trad('Les thèmes'), texte: trad('Tarifs, abonnement, messages aux abonnés, chiffres du site public, devises et rôles.') },
      { onglet: trad('Tarifs'), selecteur: 'main .gs-pile .gs-theme, main .gs-tableau-boite', titre: trad('La grille tarifaire'), texte: trad('Le prix par passage et le prix mensuel, par type d’abonné (Ménage, Appartement, Bureau…). La référence est le prix affiché sur le site ; les types sont proposés à l’inscription d’un abonné.') },
      { onglet: trad('Abonnement'), selecteur: 'main form.gs-theme', titre: trad('Formule mensuelle'), texte: trad('Les règles de l’abonnement mensuel. « Enregistrer » les applique tout de suite.') },
      { onglet: trad('Messages'), selecteur: 'main form.gs-theme', titre: trad('Messages aux abonnés'), texte: trad('SMS, WhatsApp, et le rappel envoyé la veille d’un passage.') },
      { onglet: trad('Chiffres'), selecteur: 'main form.gs-theme', titre: trad('Chiffres du site public'), texte: trad('Les chiffres affichés sur la page d’accueil du site : tonnes collectées, part valorisée.') },
      { onglet: trad('Rôles'), selecteur: 'main .gs-roles', titre: trad('Rôles'), texte: trad('Chaque rôle : sa fonction, ce qu’il ouvre et combien de personnes l’ont. « Nouveau rôle » en crée un ; « Modifier » coche ou décoche ses droits, et l’accès change tout de suite.') },
      { onglet: trad('Devises'), selecteur: 'main .gs-tableau-boite', titre: trad('Devises'), texte: trad('Les devises acceptées et leur taux du jour. La devise par défaut sert à l’affichage ; le crédit des abonnés reste tenu en francs.') },
    ],
  },
  {
    page: 'compte',
    titre: trad('Mon compte'),
    etapes: [
      { cible: 'moi', titre: trad('Mon compte'), texte: trad('Votre photo, votre nom et votre rôle. Cliquez dessus pour ouvrir votre compte ; la flèche à côté vous déconnecte.') },
      { selecteur: 'main .gs-compte', titre: trad('Votre photo'), texte: trad('Ajoutez ou changez votre photo : elle apparaît dans le menu et pour vos collègues.') },
      { selecteur: 'main .gs-panneau:last-of-type', titre: trad('Mot de passe'), texte: trad('Changez votre mot de passe ici.') },
      { selecteur: 'main .gs-entete__actions', titre: trad('Revoir la visite'), texte: trad('Relance cette visite complète à tout moment.') },
    ],
  },
];

const avecPage = (p: PageVisite) => p.etapes.map((e) => ({ ...e, page: p.page, chapitre: p.titre }));

/** La visite complète : toutes les pages permises, dans l'ordre du menu. */
export function visiteGestion(pages: string[]): EtapeVisite[] {
  return [
    { titre: trad('Bienvenue dans le back-office BENIME'), texte: trad('Cette visite parcourt chaque page et en montre chaque élément. « Page suivante » saute à la page d’après, « Quitter » l’arrête ; vous pourrez la reprendre depuis « Mon compte ».'), chapitre: trad('Bienvenue') },
    ...PAGES_VISITE_GESTION.filter((p) => pages.includes(p.page)).flatMap(avecPage),
    { cible: 'assistant', titre: trad('Une question ?'), texte: trad('L’assistant répond aux questions sur chaque fonctionnalité et ouvre la bonne page. Essayez « comment encaisser » ou « ajouter un véhicule ».'), chapitre: trad('Mon compte') },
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
