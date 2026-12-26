import type { Fiche } from './moteur';

/** Espace abonné. `cible` : « vue:accueil|passages|credit|messages|profil », ou « visite ». */
export const BASE_ABONNE: Record<'fr' | 'en', Fiche[]> = {
  fr: [
    {
      id: 'presentation',
      titre: 'Que puis-je faire dans mon espace ?',
      mots: ['espace', 'aide', 'fonctionnalites', 'que faire', 'menu', 'commencer'],
      reponse: [
        '• Accueil : votre crédit, « Recharger », « Demander un passage » et votre demande en cours.',
        '• Passages : vos passages et vos demandes.',
        '• Crédit : recharger et voir vos reçus.',
        '• Messages : les alertes de BENIME (passages, paiements).',
        '• Votre initiale, en haut à droite : votre profil.',
      ],
      action: { libelle: 'Lancer la visite guidée', cible: 'visite' },
    },
    {
      id: 'visite',
      titre: 'Comment revoir la visite guidée ?',
      mots: ['visite guidee', 'tour', 'tutoriel', 'guide'],
      reponse: ['Relancez-la d’ici, ou depuis votre profil.'],
      action: { libelle: 'Lancer la visite guidée', cible: 'visite' },
    },
    {
      id: 'recharger',
      titre: 'Comment recharger mon crédit ?',
      mots: ['recharger', 'credit', 'payer', 'paiement', 'mobile money', 'airtel', 'orange', 'm-pesa', 'mpesa', 'afrimoney', 'carte', 'argent'],
      reponse: [
        'Accueil › « Recharger » (ou l’onglet Crédit) : choisissez le montant puis le moyen — Airtel Money, Orange Money, M-Pesa, Afrimoney ou carte bancaire. Validez sur votre téléphone : le crédit est ajouté dès que le paiement est confirmé.',
        'Vous pouvez aussi payer en espèces à un agent BENIME, qui vous crédite tout de suite.',
      ],
      action: { libelle: 'Recharger', cible: 'vue:credit' },
    },
    {
      id: 'demander',
      titre: 'Comment demander un passage ?',
      mots: ['demander passage', 'passage', 'collecte', 'ramassage', 'poubelle', 'dechets', 'venir chercher'],
      reponse: [
        'Accueil › « Demander un passage » : choisissez le jour souhaité. Le prix d’un passage est pris sur votre crédit ; rechargez d’abord s’il ne suffit pas.',
        'Vous recevez un message quand l’équipe a planifié le passage. Une demande non encore faite peut être annulée : le crédit vous est rendu.',
      ],
      action: { libelle: 'Ouvrir l’accueil', cible: 'vue:accueil' },
    },
    {
      id: 'suivre',
      titre: 'Où voir mes passages ?',
      mots: ['mes passages', 'historique', 'suivi', 'quand passe', 'jour de passage', 'annuler'],
      reponse: ['Onglet Passages : vos demandes (reçue, planifiée, faite ou annulée) et les passages de votre tournée habituelle, avec leur résultat.'],
      action: { libelle: 'Voir mes passages', cible: 'vue:passages' },
    },
    {
      id: 'recus',
      titre: 'Où trouver mes reçus ?',
      mots: ['recu', 'recus', 'facture', 'preuve', 'imprimer', 'historique paiements'],
      reponse: ['Onglet Crédit : chaque paiement a son reçu, que vous pouvez ouvrir et imprimer.'],
      action: { libelle: 'Voir mes reçus', cible: 'vue:credit' },
    },
    {
      id: 'messages',
      titre: 'Comment suis-je prévenu ?',
      mots: ['messages', 'alertes', 'sms', 'whatsapp', 'notification', 'prevenir'],
      reponse: ['Sur votre téléphone, par les moyens que BENIME utilise (SMS, WhatsApp ou notification) et que vous gardez dans votre profil. Tous les messages se retrouvent aussi dans l’onglet Messages.'],
      action: { libelle: 'Voir mes messages', cible: 'vue:messages' },
    },
    {
      id: 'profil',
      titre: 'Comment modifier mes informations ?',
      mots: ['profil', 'modifier', 'nom', 'repere', 'langue', 'formule', 'mot de passe', 'deconnexion', 'adresse'],
      reponse: [
        'Touchez votre initiale en haut à droite : nom, repère, langue des messages, alertes, formule, et un mot de passe si vous en voulez un.',
        'Pour changer d’adresse, contactez BENIME : l’équipe doit la vérifier.',
      ],
      action: { libelle: 'Ouvrir mon profil', cible: 'vue:profil' },
    },
    {
      id: 'validation',
      titre: 'Pourquoi mon compte est-il « à valider » ?',
      mots: ['a valider', 'validation', 'compte en attente', 'pas encore actif', 'inscription'],
      reponse: ['Après une inscription en ligne, l’équipe vérifie votre adresse. Vous recevez un SMS dès que le compte est validé ; si votre commune n’est pas encore desservie, vous serez prévenu à l’ouverture.'],
    },
    {
      id: 'prix',
      titre: 'Combien coûte un passage ?',
      mots: ['prix', 'tarif', 'cout', 'combien', 'mensuel', 'abonnement', 'formule'],
      reponse: ['Le prix d’un passage et celui de l’abonnement mensuel sont rappelés à l’inscription et dans votre profil ; la grille complète est sur la page Tarification du site.'],
    },
    {
      id: 'aide',
      titre: 'Comment joindre BENIME ?',
      mots: ['contact', 'appeler', 'telephone', 'aide', 'probleme', 'reclamation', 'joindre'],
      reponse: ['Appelez le +243 823 678 354 ou le +243 844 664 989, ou écrivez à benimecongo.sarl@gmail.com.'],
    },
  ],
  en: [
    {
      id: 'presentation',
      titre: 'What can I do in my account?',
      mots: ['account', 'help', 'features', 'what can', 'menu', 'start'],
      reponse: [
        '• Home: your credit, “Top up”, “Request a pickup” and your current request.',
        '• Pickups: your pickups and requests.',
        '• Credit: top up and see your receipts.',
        '• Messages: alerts from BENIME (pickups, payments).',
        '• Your initial, top right: your profile.',
      ],
      action: { libelle: 'Start the guided tour', cible: 'visite' },
    },
    {
      id: 'visite',
      titre: 'How do I replay the guided tour?',
      mots: ['guided tour', 'tour', 'tutorial', 'guide'],
      reponse: ['Start it from here, or from your profile.'],
      action: { libelle: 'Start the guided tour', cible: 'visite' },
    },
    {
      id: 'recharger',
      titre: 'How do I top up my credit?',
      mots: ['top up', 'credit', 'pay', 'payment', 'mobile money', 'airtel', 'orange', 'm-pesa', 'mpesa', 'afrimoney', 'card', 'money'],
      reponse: [
        'Home › “Top up” (or the Credit tab): choose the amount, then Airtel Money, Orange Money, M-Pesa, Afrimoney or bank card. Confirm on your phone: the credit is added as soon as the payment is confirmed.',
        'You can also pay cash to a BENIME agent, who credits you right away.',
      ],
      action: { libelle: 'Top up', cible: 'vue:credit' },
    },
    {
      id: 'demander',
      titre: 'How do I request a pickup?',
      mots: ['request pickup', 'pickup', 'collection', 'waste', 'garbage', 'trash', 'come collect'],
      reponse: [
        'Home › “Request a pickup”: choose the day. The price of one pickup is taken from your credit; top up first if it is not enough.',
        'You get a message when the team has scheduled it. A request not yet done can be cancelled and your credit is refunded.',
      ],
      action: { libelle: 'Open home', cible: 'vue:accueil' },
    },
    {
      id: 'suivre',
      titre: 'Where can I see my pickups?',
      mots: ['my pickups', 'history', 'tracking', 'when', 'pickup day', 'cancel'],
      reponse: ['Pickups tab: your requests (received, scheduled, done or cancelled) and your regular round, with the result of each pickup.'],
      action: { libelle: 'See my pickups', cible: 'vue:passages' },
    },
    {
      id: 'recus',
      titre: 'Where are my receipts?',
      mots: ['receipt', 'receipts', 'invoice', 'proof', 'print', 'payment history'],
      reponse: ['Credit tab: every payment has a receipt you can open and print.'],
      action: { libelle: 'See my receipts', cible: 'vue:credit' },
    },
    {
      id: 'messages',
      titre: 'How am I notified?',
      mots: ['messages', 'alerts', 'sms', 'whatsapp', 'notification'],
      reponse: ['On your phone, through the channels BENIME uses (SMS, WhatsApp or notification) that you keep in your profile. All messages are also in the Messages tab.'],
      action: { libelle: 'See my messages', cible: 'vue:messages' },
    },
    {
      id: 'profil',
      titre: 'How do I change my details?',
      mots: ['profile', 'change', 'name', 'landmark', 'language', 'plan', 'password', 'log out', 'address'],
      reponse: [
        'Tap your initial at the top right: name, landmark, message language, alerts, plan, and a password if you want one.',
        'To change address, contact BENIME: the team needs to check it.',
      ],
      action: { libelle: 'Open my profile', cible: 'vue:profil' },
    },
    {
      id: 'validation',
      titre: 'Why is my account “pending”?',
      mots: ['pending', 'approval', 'waiting', 'not active', 'registration'],
      reponse: ['After an online registration, the team checks your address. You get an SMS as soon as the account is approved; if your area is not served yet, you will be told when it opens.'],
    },
    {
      id: 'prix',
      titre: 'How much does a pickup cost?',
      mots: ['price', 'cost', 'how much', 'monthly', 'subscription', 'plan', 'rate'],
      reponse: ['The pickup price and the monthly plan are shown at registration and in your profile; the full price list is on the Pricing page of the website.'],
    },
    {
      id: 'aide',
      titre: 'How do I contact BENIME?',
      mots: ['contact', 'call', 'phone', 'help', 'problem', 'complaint', 'reach'],
      reponse: ['Call +243 823 678 354 or +243 844 664 989, or write to benimecongo.sarl@gmail.com.'],
    },
  ],
};
