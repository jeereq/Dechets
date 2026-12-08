import type { Fiche } from './moteur';

/**
 * Site public. `cible` : « lien:<page> » (clé de CHEMINS). La fiche « prix » est complétée en direct
 * avec les tarifs de référence lus dans l'API, et « zones » avec les communes desservies.
 */
export const BASE_SITE: Record<'fr' | 'en', Fiche[]> = {
  fr: [
    {
      id: 'presentation',
      titre: 'Que fait BENIME CONGO ?',
      mots: ['benime', 'qui etes vous', 'entreprise', 'societe', 'activite', 'presentation', 'services', 'que faites vous'],
      reponse: [
        'BENIME CONGO SARL assainit les quartiers de Kinshasa : collecte des déchets des ménages et des commerces, au porte-à-porte, par camions et tricycles, au moins deux fois par semaine.',
        'Les abonnés suivent tout depuis leur téléphone : passages, crédit, reçus et messages.',
      ],
      action: { libelle: 'Voir nos services', cible: 'lien:services' },
    },
    {
      id: 'abonner',
      titre: 'Comment m’abonner ?',
      mots: ['abonner', 'abonnement', 's inscrire', 'inscription', 'souscrire', 'devenir client', 'creer compte', 'commencer'],
      reponse: [
        'Inscrivez-vous en quelques minutes dans « Mon espace » : votre numéro de téléphone (un code arrive par SMS), votre adresse et votre formule. L’équipe vérifie l’adresse puis vous prévient par SMS.',
        'Vous préférez qu’on vous accompagne ? Appelez-nous ou écrivez-nous depuis la page Contact.',
      ],
      action: { libelle: 'Créer mon compte', cible: 'lien:espace' },
    },
    {
      id: 'prix',
      titre: 'Combien ça coûte ?',
      mots: ['prix', 'tarif', 'tarifs', 'cout', 'combien', 'combien coute', 'grille', 'mensuel', 'abonnement', 'par passage', 'cher'],
      reponse: ['Deux formules : à la demande (vous payez chaque passage) ou l’abonnement mensuel. Les prix dépendent du type de lieu (ménage, appartement, commerce, école, hôtel…).'],
      action: { libelle: 'Voir la grille tarifaire', cible: 'lien:formules' },
    },
    {
      id: 'zones',
      titre: 'Passez-vous dans mon quartier ?',
      mots: ['zone', 'zones', 'commune', 'quartier', 'desservi', 'passez vous', 'ou passez', 'chez moi', 'limete', 'gombe', 'lingwala'],
      reponse: [
        'Le service démarre commune par commune. Si la vôtre n’est pas encore ouverte, laissez votre numéro sur la page « Où nous passons » : vous serez prévenu le jour de l’ouverture.',
      ],
      action: { libelle: 'Voir les zones', cible: 'lien:zones' },
    },
    {
      id: 'payer',
      titre: 'Comment payer ?',
      mots: ['payer', 'paiement', 'mobile money', 'airtel', 'orange money', 'm-pesa', 'mpesa', 'afrimoney', 'carte', 'especes', 'credit'],
      reponse: [
        'Avec du crédit, rechargé à l’avance depuis votre espace : Airtel Money, Orange Money, M-Pesa, Afrimoney ou carte bancaire. Vous pouvez aussi payer en espèces à un agent BENIME.',
        'Chaque paiement a son reçu dans votre espace.',
      ],
      action: { libelle: 'Ouvrir mon espace', cible: 'lien:espace' },
    },
    {
      id: 'passage',
      titre: 'Puis-je demander un passage en plus ?',
      mots: ['passage', 'demander', 'collecte', 'ramassage', 'urgence', 'en plus', 'supplementaire'],
      reponse: ['Oui : depuis votre espace, « Demander un passage » choisit le jour ; le prix est pris sur votre crédit, et vous êtes prévenu quand l’équipe l’a planifié.'],
      action: { libelle: 'Ouvrir mon espace', cible: 'lien:espace' },
    },
    {
      id: 'dechets',
      titre: 'Que deviennent les déchets ?',
      mots: ['dechets', 'recyclage', 'tri', 'valorisation', 'plastique', 'decharge', 'environnement', 'ou vont'],
      reponse: ['Ils sont triés : une partie est valorisée (plastique notamment), le reste part vers les sites autorisés. Un tarif préférentiel s’applique aux abonnés qui trient avec nos sachets.'],
      action: { libelle: 'Où vont vos déchets', cible: 'lien:valorisation' },
    },
    {
      id: 'travaux',
      titre: 'Avez-vous des exemples de chantiers ?',
      mots: ['realisations', 'travaux', 'exemples', 'avant apres', 'photos', 'chantiers', 'references'],
      reponse: ['La page « Nos réalisations » montre nos chantiers en photos, avant et après.'],
      action: { libelle: 'Voir nos réalisations', cible: 'lien:travaux' },
    },
    {
      id: 'energie',
      titre: 'Faites-vous des travaux d’électricité ?',
      mots: ['electricite', 'electrique', 'energie', 'solaire', 'photovoltaique', 'backup', 'groupe electrogene', 'onduleur', 'climatisation', 'plomberie', 'techniques speciales', 'forage', 'pompage'],
      reponse: [
        'Oui. Notre activité Énergie couvre l’étude de projets électriques du début jusqu’à la fin, le suivi et le contrôle des travaux, les installations électriques et solaires, les systèmes de backup (groupes électrogènes, onduleurs, batteries) et le pompage d’eau.',
        'Nous réalisons aussi les techniques spéciales des bâtiments : électricité, climatisation, plomberie… Écrivez-nous pour une étude et un devis.',
      ],
      action: { libelle: 'Voir nos services', cible: 'lien:services' },
    },
    {
      id: 'contact',
      titre: 'Comment vous contacter ?',
      mots: ['contact', 'contacter', 'telephone', 'appeler', 'email', 'adresse', 'bureau', 'joindre', 'whatsapp'],
      reponse: ['Téléphone : +243 823 678 354 ou +243 844 664 989. E-mail : benimecongo.sarl@gmail.com. Bureau : 65A avenue Lubefu, quartier Mososo, Limete, Kinshasa. Le formulaire de la page Contact nous écrit directement.'],
      action: { libelle: 'Nous écrire', cible: 'lien:questions' },
    },
    {
      id: 'espace',
      titre: 'Que trouve-t-on dans « Mon espace » ?',
      mots: ['mon espace', 'application', 'compte', 'connexion', 'se connecter', 'installer'],
      reponse: ['Votre crédit, la demande d’un passage, l’historique des passages, vos reçus et vos messages. Elle s’installe sur l’écran d’accueil du téléphone comme une application.'],
      action: { libelle: 'Ouvrir mon espace', cible: 'lien:espace' },
    },
  ],
  en: [
    {
      id: 'presentation',
      titre: 'What does BENIME CONGO do?',
      mots: ['benime', 'who are you', 'company', 'business', 'about', 'services', 'what do you do'],
      reponse: [
        'BENIME CONGO SARL keeps Kinshasa neighbourhoods clean: door-to-door waste collection for homes and businesses, by trucks and tricycles, at least twice a week.',
        'Subscribers follow everything from their phone: pickups, credit, receipts and messages.',
      ],
      action: { libelle: 'Our services', cible: 'lien:services' },
    },
    {
      id: 'abonner',
      titre: 'How do I subscribe?',
      mots: ['subscribe', 'subscription', 'sign up', 'register', 'join', 'become customer', 'create account', 'start'],
      reponse: [
        'Sign up in a few minutes in “My account”: your phone number (a code arrives by SMS), your address and your plan. The team checks the address and tells you by SMS.',
        'Prefer some help? Call us or write from the Contact page.',
      ],
      action: { libelle: 'Create my account', cible: 'lien:espace' },
    },
    {
      id: 'prix',
      titre: 'How much does it cost?',
      mots: ['price', 'prices', 'cost', 'how much', 'rates', 'monthly', 'subscription', 'per pickup', 'expensive'],
      reponse: ['Two plans: on demand (you pay each pickup) or the monthly subscription. Prices depend on the type of place (home, apartment, shop, school, hotel…).'],
      action: { libelle: 'See the price list', cible: 'lien:formules' },
    },
    {
      id: 'zones',
      titre: 'Do you serve my area?',
      mots: ['area', 'areas', 'district', 'neighbourhood', 'neighborhood', 'served', 'where', 'my place'],
      reponse: ['The service opens district by district. If yours is not open yet, leave your number on the “Where we go” page: you will be told the day it opens.'],
      action: { libelle: 'See our areas', cible: 'lien:zones' },
    },
    {
      id: 'payer',
      titre: 'How do I pay?',
      mots: ['pay', 'payment', 'mobile money', 'airtel', 'orange money', 'm-pesa', 'mpesa', 'afrimoney', 'card', 'cash', 'credit'],
      reponse: ['With credit topped up in advance from your account: Airtel Money, Orange Money, M-Pesa, Afrimoney or bank card. You can also pay cash to a BENIME agent. Every payment has a receipt.'],
      action: { libelle: 'Open my account', cible: 'lien:espace' },
    },
    {
      id: 'passage',
      titre: 'Can I request an extra pickup?',
      mots: ['pickup', 'request', 'collection', 'extra', 'urgent', 'additional'],
      reponse: ['Yes: from your account, “Request a pickup” lets you choose the day; the price is taken from your credit and you are told when the team schedules it.'],
      action: { libelle: 'Open my account', cible: 'lien:espace' },
    },
    {
      id: 'dechets',
      titre: 'What happens to the waste?',
      mots: ['waste', 'recycling', 'sorting', 'plastic', 'landfill', 'environment', 'where does'],
      reponse: ['It is sorted: part of it is recovered (plastic in particular), the rest goes to authorised sites. Subscribers who sort with our bags get a preferential rate.'],
      action: { libelle: 'Where your waste goes', cible: 'lien:valorisation' },
    },
    {
      id: 'travaux',
      titre: 'Do you have examples of your work?',
      mots: ['work', 'examples', 'before after', 'photos', 'projects', 'references'],
      reponse: ['The “Our achievements” page shows our projects in photos, before and after.'],
      action: { libelle: 'See our work', cible: 'lien:travaux' },
    },
    {
      id: 'energie',
      titre: 'Do you do electrical work?',
      mots: ['electricity', 'electrical', 'energy', 'solar', 'photovoltaic', 'backup', 'generator', 'inverter', 'air conditioning', 'plumbing', 'building services', 'borehole', 'pumping'],
      reponse: [
        'Yes. Our Energy activity covers electrical project studies from start to finish, monitoring and inspection of the work, electrical and solar installations, backup systems (generators, inverters, batteries) and water pumping.',
        'We also handle building services: electricity, air conditioning, plumbing… Write to us for a study and a quote.',
      ],
      action: { libelle: 'Our services', cible: 'lien:services' },
    },
    {
      id: 'contact',
      titre: 'How can I contact you?',
      mots: ['contact', 'phone', 'call', 'email', 'address', 'office', 'reach', 'whatsapp'],
      reponse: ['Phone: +243 823 678 354 or +243 844 664 989. Email: benimecongo.sarl@gmail.com. Office: 65A avenue Lubefu, Mososo, Limete, Kinshasa. The Contact page form writes to us directly.'],
      action: { libelle: 'Write to us', cible: 'lien:questions' },
    },
    {
      id: 'espace',
      titre: 'What is in “My account”?',
      mots: ['my account', 'app', 'account', 'login', 'log in', 'install'],
      reponse: ['Your credit, pickup requests, pickup history, receipts and messages. It installs on your phone’s home screen like an app.'],
      action: { libelle: 'Open my account', cible: 'lien:espace' },
    },
  ],
};
