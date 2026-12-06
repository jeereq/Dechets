import type { Menage } from '@prisma/client';
import { prisma } from '../prisma.js';
import { envoyerSms, envoyerWhatsapp } from './notifications.js';

/**
 * Messages envoyes aux menages, en francais ou en anglais.
 */
type Modele =
  | 'code_connexion'
  | 'code_reinitialisation'
  | 'bienvenue'
  | 'inscription_recue'
  | 'compte_valide'
  | 'compte_refuse'
  | 'commune_ouverte'
  | 'demande_recue'
  | 'demande_planifiee'
  | 'demande_annulee'
  | 'recu_paiement';

const TEXTES: Record<Modele, { fr: (v: Record<string, string>) => string; en: (v: Record<string, string>) => string }> = {
  code_connexion: {
    fr: (v) => `BENIME : votre code est ${v.code}. Il est valable 10 minutes. Ne le donnez a personne.`,
    en: (v) => `BENIME: your code is ${v.code}. It is valid for 10 minutes. Do not share it.`,
  },
  code_reinitialisation: {
    fr: (v) => `BENIME : code pour changer votre mot de passe : ${v.code}. Valable 10 minutes. Ne le donnez a personne.`,
    en: (v) => `BENIME: code to reset your password: ${v.code}. Valid for 10 minutes. Do not share it.`,
  },
  bienvenue: {
    fr: (v) => `Bienvenue chez BENIME, ${v.nom}. Votre numero d'abonne est ${v.code}.`,
    en: (v) => `Welcome to BENIME, ${v.nom}. Your subscriber number is ${v.code}.`,
  },
  inscription_recue: {
    fr: (v) => `BENIME : inscription recue, abonne n° ${v.code}. Notre equipe verifie votre adresse et vous previent des que votre compte est valide.`,
    en: (v) => `BENIME: registration received, subscriber no. ${v.code}. Our team is checking your address and will tell you as soon as your account is approved.`,
  },
  compte_valide: {
    fr: (v) =>
      v.desservie === 'oui'
        ? `BENIME : votre compte ${v.code} est valide. Vous pouvez recharger votre credit et demander un passage.`
        : `BENIME : votre compte ${v.code} est valide. ${v.commune} n'est pas encore desservie : nous vous prevenons des l'ouverture du service.`,
    en: (v) =>
      v.desservie === 'oui'
        ? `BENIME: your account ${v.code} is approved. You can top up your credit and request a pickup.`
        : `BENIME: your account ${v.code} is approved. ${v.commune} is not served yet: we will tell you as soon as the service opens.`,
  },
  compte_refuse: {
    fr: (v) => `BENIME : votre inscription ${v.code} n'a pas pu etre validee.${v.motif ? ` Motif : ${v.motif}.` : ''} Contactez-nous pour la corriger.`,
    en: (v) => `BENIME: your registration ${v.code} could not be approved.${v.motif ? ` Reason: ${v.motif}.` : ''} Contact us to correct it.`,
  },
  commune_ouverte: {
    fr: (v) =>
      v.valide === 'oui'
        ? `BENIME : bonne nouvelle, nous passons maintenant a ${v.commune}. Votre compte ${v.code} est actif : rechargez votre credit pour demander un passage.`
        : `BENIME : bonne nouvelle, nous passons maintenant a ${v.commune}. Votre compte ${v.code} est en cours de validation, nous vous previendrons.`,
    en: (v) =>
      v.valide === 'oui'
        ? `BENIME: good news, we now serve ${v.commune}. Your account ${v.code} is active: top up your credit to request a pickup.`
        : `BENIME: good news, we now serve ${v.commune}. Your account ${v.code} is being checked, we will tell you.`,
  },
  demande_recue: {
    fr: (v) => `BENIME : demande ${v.reference} recue. Nous vous prevenons des que le passage est planifie.`,
    en: (v) => `BENIME: request ${v.reference} received. We will tell you as soon as the pickup is scheduled.`,
  },
  demande_planifiee: {
    fr: (v) => `BENIME : demande ${v.reference} planifiee le ${v.date}. Preparez vos sacs devant la parcelle.`,
    en: (v) => `BENIME: request ${v.reference} scheduled for ${v.date}. Please leave your bags in front of the plot.`,
  },
  demande_annulee: {
    fr: (v) => `BENIME : demande ${v.reference} annulee. ${v.montant} FC ont ete rendus a votre credit.`,
    en: (v) => `BENIME: request ${v.reference} cancelled. ${v.montant} FC were returned to your credit.`,
  },
  recu_paiement: {
    fr: (v) => `BENIME : paiement de ${v.montant} FC recu (${v.reference}). Merci.`,
    en: (v) => `BENIME: payment of ${v.montant} FC received (${v.reference}). Thank you.`,
  },
};

export function rediger(modele: Modele, langue: 'FR' | 'EN', valeurs: Record<string, string>): string {
  const texte = TEXTES[modele];
  return langue === 'EN' ? texte.en(valeurs) : texte.fr(valeurs);
}

/** Code de connexion : SMS uniquement, jamais par WhatsApp ni garde en base. */
export async function envoyerCodeConnexion(
  telephone: string,
  code: string,
  langue: 'FR' | 'EN' = 'FR',
  objet: 'CONNEXION' | 'REINITIALISATION' = 'CONNEXION',
) {
  const modele = objet === 'REINITIALISATION' ? 'code_reinitialisation' : 'code_connexion';
  return envoyerSms({ telephone, texte: rediger(modele, langue, { code }) });
}

/**
 * Previent un menage par les canaux qu'il a choisis et garde une trace.
 * N'echoue jamais : une alerte qui ne part pas ne doit pas annuler un paiement.
 */
export async function alerterMenage(
  menage: Pick<Menage, 'id' | 'telephone' | 'langue' | 'alerteSms' | 'alerteWa'>,
  modele: Modele,
  valeurs: Record<string, string>,
): Promise<void> {
  const contenu = rediger(modele, menage.langue, valeurs);
  // Le choix de l'abonne, puis l'interrupteur general du back-office (Reglages).
  const coupes = new Set(
    (await prisma.reglage.findMany({ where: { cle: { in: ['canal_sms', 'canal_whatsapp'] }, valeur: 'false' } })).map(
      (r) => r.cle,
    ),
  );
  const canaux: Array<'SMS' | 'WHATSAPP'> = [];
  if (menage.alerteSms && !coupes.has('canal_sms')) canaux.push('SMS');
  if (menage.alerteWa && !coupes.has('canal_whatsapp')) canaux.push('WHATSAPP');

  for (const canal of canaux) {
    try {
      const trace = await prisma.notification.create({
        data: { menageId: menage.id, canal, modele, contenu },
      });
      const resultat =
        canal === 'SMS'
          ? await envoyerSms({ telephone: menage.telephone, texte: contenu })
          : await envoyerWhatsapp({ telephone: menage.telephone, texte: contenu });

      await prisma.notification.update({
        where: { id: trace.id },
        data: resultat.envoye
          ? { statut: 'ENVOYEE', envoyeLe: new Date() }
          : { statut: 'ECHEC', erreur: resultat.erreur ?? 'Echec inconnu' },
      });
    } catch (erreur) {
      console.error('[alertes] %s %s : %s', canal, modele, erreur instanceof Error ? erreur.message : erreur);
    }
  }
}
