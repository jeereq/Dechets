import type { Locale } from '@/lib/i18n';

/** Tous les textes des écrans de connexion et du changement de mot de passe. */
export interface TextesAuth {
  retourSite: string;
  vitrine: { etiquette: string; titre: string; texte: string; points: string[] };
  onglets: { motDePasse: string; sms: string; nom: string };
  ecrans: {
    mdp: { titre: string; texte: string };
    smsTel: { titre: string; texte: string };
    smsCode: { titre: string; texte: string };
    oubliTel: { titre: string; texte: string };
    oubliCode: { titre: string; texte: string };
  };
  telephone: string;
  exemple: string;
  numeroInvalide: string;
  motDePasse: string;
  nouveauMotDePasse: string;
  confirmer: string;
  afficher: string;
  masquer: string;
  code: string;
  actions: {
    seConnecter: string;
    connexion: string;
    recevoirCode: string;
    envoi: string;
    valider: string;
    verification: string;
    changerMotDePasse: string;
    enregistrement: string;
  };
  liens: {
    oublie: string;
    retourConnexion: string;
    changerNumero: string;
    renvoyer: string;
    premiereVisite: string;
  };
  regles: { titre: string; longueur: string; lettre: string; chiffre: string; identiques: string };
  erreurIdentiques: string;
  codeTest: string;
  reinitialise: string;
  compte: {
    titre: string;
    texteDefini: string;
    texteAucun: string;
    changer: string;
    creer: string;
    ancien: string;
    enregistrer: string;
    enregistrement: string;
    ok: string;
    annuler: string;
  };
}

const FR_COMMUN = {
  onglets: { motDePasse: 'Mot de passe', sms: 'Code SMS', nom: 'Méthode de connexion' },
  telephone: 'Votre numéro de téléphone',
  exemple: '81 234 5678',
  numeroInvalide: 'Entrez les 9 chiffres de votre numéro (par exemple 81 234 5678).',
  motDePasse: 'Mot de passe',
  nouveauMotDePasse: 'Nouveau mot de passe',
  confirmer: 'Confirmez le mot de passe',
  afficher: 'Afficher',
  masquer: 'Masquer',
  code: 'Code à 6 chiffres',
  actions: {
    seConnecter: 'Se connecter',
    connexion: 'Connexion…',
    recevoirCode: 'Recevoir mon code',
    envoi: 'Envoi du code…',
    valider: 'Valider',
    verification: 'Vérification…',
    changerMotDePasse: 'Enregistrer le mot de passe',
    enregistrement: 'Enregistrement…',
  },
  liens: {
    oublie: 'Mot de passe oublié ?',
    retourConnexion: 'Retour à la connexion',
    changerNumero: 'Changer de numéro',
    renvoyer: 'Renvoyer le code',
    premiereVisite: 'Première visite, ou pas encore de mot de passe ? Utilisez le code SMS.',
  },
  regles: {
    titre: 'Votre mot de passe doit avoir',
    longueur: '8 caractères ou plus',
    lettre: 'Une lettre',
    chiffre: 'Un chiffre',
    identiques: 'Les deux saisies identiques',
  },
  erreurIdentiques: 'Les deux mots de passe ne sont pas identiques.',
  codeTest: 'Code de test (visible seulement en essai) : {code}',
  reinitialise: 'Mot de passe changé. Connectez-vous avec le nouveau.',
  compte: {
    titre: 'Mot de passe',
    texteDefini: 'Vous pouvez vous connecter avec votre numéro et votre mot de passe, ou avec un code SMS.',
    texteAucun: 'Vous n’en avez pas encore : vous vous connectez par code SMS. Créez-en un pour entrer plus vite.',
    changer: 'Changer mon mot de passe',
    creer: 'Créer un mot de passe',
    ancien: 'Mot de passe actuel',
    enregistrer: 'Enregistrer',
    enregistrement: 'Enregistrement…',
    ok: 'Mot de passe enregistré.',
    annuler: 'Annuler',
  },
};

const TEXTES_MENAGE: Record<Locale, TextesAuth> = {
  fr: {
    ...FR_COMMUN,
    retourSite: 'Retour au site',
    vitrine: {
      etiquette: 'Espace abonnés',
      titre: 'Vos passages et votre crédit, en un coup d’œil.',
      texte: 'Suivez la collecte devant chez vous, rechargez par mobile money et demandez un passage depuis votre téléphone.',
      points: ['Alerte la veille de chaque passage', 'Recharge par mobile money', 'Demande de collecte en quelques touches'],
    },
    ecrans: {
      mdp: { titre: 'Bon retour', texte: 'Entrez votre numéro et votre mot de passe.' },
      smsTel: { titre: 'Bienvenue', texte: 'Entrez votre numéro : nous vous envoyons un code par SMS. Si vous êtes nouveau, ce code crée votre compte.' },
      smsCode: { titre: 'Entrez le code reçu', texte: 'Nous avons envoyé un code à six chiffres au {telephone}.' },
      oubliTel: { titre: 'Mot de passe oublié', texte: 'Entrez votre numéro : nous vous envoyons un code par SMS pour en choisir un nouveau.' },
      oubliCode: { titre: 'Nouveau mot de passe', texte: 'Code envoyé au {telephone}. Entrez-le, puis choisissez votre nouveau mot de passe.' },
    },
  },
  en: {
    retourSite: 'Back to the site',
    vitrine: {
      etiquette: 'Subscriber area',
      titre: 'Your pickups and your credit, at a glance.',
      texte: 'Follow the collection at your door, top up with mobile money and request a pickup from your phone.',
      points: ['A reminder the day before each pickup', 'Top up with mobile money', 'Request a collection in a few taps'],
    },
    onglets: { motDePasse: 'Password', sms: 'SMS code', nom: 'Sign-in method' },
    ecrans: {
      mdp: { titre: 'Welcome back', texte: 'Enter your phone number and your password.' },
      smsTel: { titre: 'Welcome', texte: 'Enter your number: we text you a code. If you are new, this code creates your account.' },
      smsCode: { titre: 'Enter the code', texte: 'We sent a six-digit code to {telephone}.' },
      oubliTel: { titre: 'Forgot your password?', texte: 'Enter your number: we text you a code so you can choose a new password.' },
      oubliCode: { titre: 'New password', texte: 'Code sent to {telephone}. Enter it, then choose your new password.' },
    },
    telephone: 'Your phone number',
    exemple: '81 234 5678',
    numeroInvalide: 'Enter the 9 digits of your number (for example 81 234 5678).',
    motDePasse: 'Password',
    nouveauMotDePasse: 'New password',
    confirmer: 'Confirm the password',
    afficher: 'Show',
    masquer: 'Hide',
    code: '6-digit code',
    actions: {
      seConnecter: 'Sign in',
      connexion: 'Signing in…',
      recevoirCode: 'Get my code',
      envoi: 'Sending the code…',
      valider: 'Confirm',
      verification: 'Checking…',
      changerMotDePasse: 'Save the password',
      enregistrement: 'Saving…',
    },
    liens: {
      oublie: 'Forgot your password?',
      retourConnexion: 'Back to sign in',
      changerNumero: 'Change number',
      renvoyer: 'Resend the code',
        premiereVisite: 'First visit, or no password yet? Use the SMS code.',
    },
    regles: {
      titre: 'Your password needs',
      longueur: '8 characters or more',
      lettre: 'A letter',
      chiffre: 'A digit',
      identiques: 'Both entries identical',
    },
    erreurIdentiques: 'The two passwords do not match.',
    codeTest: 'Test code (shown in trial mode only): {code}',
    reinitialise: 'Password changed. Sign in with the new one.',
    compte: {
      titre: 'Password',
      texteDefini: 'You can sign in with your phone number and password, or with an SMS code.',
      texteAucun: 'You do not have one yet: you sign in with an SMS code. Create one to get in faster.',
      changer: 'Change my password',
      creer: 'Create a password',
      ancien: 'Current password',
      enregistrer: 'Save',
      enregistrement: 'Saving…',
      ok: 'Password saved.',
      annuler: 'Cancel',
    },
  },
};

export const textesMenage = (locale: Locale): TextesAuth => TEXTES_MENAGE[locale] ?? TEXTES_MENAGE.fr;

/** Équipe BENIME (back-office et application de terrain). */
export const TEXTES_PERSONNEL: TextesAuth = {
  ...FR_COMMUN,
  retourSite: 'Retour au site',
  vitrine: {
    etiquette: 'Équipe BENIME',
    titre: 'Tournées, encaissements et suivi des abonnés.',
    texte: 'Un seul accès pour le back-office et l’application de terrain.',
    points: [
      'Connexion personnelle, selon votre poste',
      'Accès retiré dès qu’un compte est désactivé',
      'Mot de passe oublié : un code SMS suffit',
    ],
  },
  ecrans: {
    mdp: { titre: 'Connexion', texte: 'Réservé à l’équipe BENIME. Entrez votre numéro et votre mot de passe.' },
    smsTel: { titre: 'Connexion par SMS', texte: 'Entrez votre numéro : nous vous envoyons un code à six chiffres.' },
    smsCode: { titre: 'Entrez le code reçu', texte: 'Code envoyé au {telephone}.' },
    oubliTel: { titre: 'Mot de passe oublié', texte: 'Entrez votre numéro : nous vous envoyons un code par SMS pour en choisir un nouveau.' },
    oubliCode: { titre: 'Nouveau mot de passe', texte: 'Code envoyé au {telephone}. Entrez-le, puis choisissez votre nouveau mot de passe.' },
  },
};

/** Équipe BENIME, en anglais (back-office ouvert sous /en/). */
const TEXTES_PERSONNEL_EN: TextesAuth = {
  ...TEXTES_MENAGE.en,
  retourSite: 'Back to the site',
  vitrine: {
    etiquette: 'BENIME team',
    titre: 'Rounds, payments and subscriber follow-up.',
    texte: 'One access for the back office and the field app.',
    points: ['Personal sign-in, according to your role', 'Access removed as soon as an account is deactivated', 'Forgot your password: an SMS code is enough'],
  },
  ecrans: {
    mdp: { titre: 'Sign in', texte: 'For the BENIME team only. Enter your number and your password.' },
    smsTel: { titre: 'Sign in by SMS', texte: 'Enter your number: we send you a six-digit code.' },
    smsCode: { titre: 'Enter the code you received', texte: 'Code sent to {telephone}.' },
    oubliTel: { titre: 'Forgot password', texte: 'Enter your number: we send you a code by SMS to choose a new one.' },
    oubliCode: { titre: 'New password', texte: 'Code sent to {telephone}. Enter it, then choose your new password.' },
  },
};

export const textesPersonnel = (locale: Locale): TextesAuth => (locale === 'en' ? TEXTES_PERSONNEL_EN : TEXTES_PERSONNEL);
