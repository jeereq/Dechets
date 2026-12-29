import type { Menage } from '@prisma/client';
import { prisma } from '../prisma.js';
import { envoyerSms, envoyerWhatsapp, type ResultatEnvoi } from './notifications.js';
import { envoyerPush } from './push.js';
import { canauxPour, lireConfigCanaux, type CanalEnvoi, type ConfigCanaux, type TypeMessage } from '../lib/canaux.js';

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
  | 'recu_paiement'
  | 'passage_a_payer'
  | 'passage_fin_de_mois'
  | 'rappel_a_payer'
  | 'rappel_fin_de_mois';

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
    fr: (v) => `BENIME : demande ${v.reference} planifiee le ${v.date}. Préparez vos sacs poubelle.`,
    en: (v) => `BENIME: request ${v.reference} scheduled for ${v.date}. Please get your rubbish bags ready.`,
  },
  demande_annulee: {
    fr: (v) =>
      v.rendu === 'non'
        ? `BENIME : demande ${v.reference} annulee. Vous n'avez rien a payer.`
        : `BENIME : demande ${v.reference} annulee. ${v.montant} FC ont ete rendus a votre credit.`,
    en: (v) =>
      v.rendu === 'non'
        ? `BENIME: request ${v.reference} cancelled. You have nothing to pay.`
        : `BENIME: request ${v.reference} cancelled. ${v.montant} FC were returned to your credit.`,
  },
  recu_paiement: {
    fr: (v) => `BENIME : paiement de ${v.montant} FC recu (${v.reference}). Merci.`,
    en: (v) => `BENIME: payment of ${v.montant} FC received (${v.reference}). Thank you.`,
  },
  passage_a_payer: {
    fr: (v) => `BENIME : passage ${v.reference} fait. Montant a payer : ${v.montant} FC, a l'agent, par Mobile Money ou par carte dans votre espace.`,
    en: (v) => `BENIME: pickup ${v.reference} done. Amount to pay: ${v.montant} FC, to the agent, by Mobile Money or by card in your account.`,
  },
  passage_fin_de_mois: {
    fr: (v) => `BENIME : passage ${v.reference} fait. ${v.montant} FC s'ajoutent a votre paiement du mois.`,
    en: (v) => `BENIME: pickup ${v.reference} done. ${v.montant} FC are added to your monthly payment.`,
  },
  rappel_a_payer: {
    fr: (v) => `BENIME : rappel, ${v.nombre === '1' ? 'un passage en plus reste' : `${v.nombre} passages en plus restent`} a payer : ${v.montant} FC. Payez a l'agent, par Mobile Money ou par carte dans votre espace.`,
    en: (v) => `BENIME: reminder, ${v.nombre === '1' ? 'one extra pickup is' : `${v.nombre} extra pickups are`} still to pay: ${v.montant} FC. Pay the agent, by Mobile Money or by card in your account.`,
  },
  rappel_fin_de_mois: {
    fr: (v) => `BENIME : votre paiement du mois doit aussi couvrir ${v.montant} FC de passages en plus. Merci.`,
    en: (v) => `BENIME: your monthly payment must also cover ${v.montant} FC of extra pickups. Thank you.`,
  },
};

export function rediger(modele: Modele, langue: 'FR' | 'EN', valeurs: Record<string, string>): string {
  const texte = TEXTES[modele];
  return langue === 'EN' ? texte.en(valeurs) : texte.fr(valeurs);
}

const TYPE_DU_MODELE: Record<Modele, TypeMessage> = {
  code_connexion: 'codes',
  code_reinitialisation: 'codes',
  bienvenue: 'compte',
  inscription_recue: 'compte',
  compte_valide: 'compte',
  compte_refuse: 'compte',
  commune_ouverte: 'commune',
  demande_recue: 'demandes',
  demande_planifiee: 'demandes',
  demande_annulee: 'demandes',
  recu_paiement: 'paiements',
  passage_a_payer: 'passages_a_payer',
  passage_fin_de_mois: 'passages_a_payer',
  rappel_a_payer: 'passages_a_payer',
  rappel_fin_de_mois: 'passages_a_payer',
};

/** Le texte d'une notification push : sans « BENIME : » devant, le titre le dit déjà. */
const sansPrefixe = (texte: string) => texte.replace(/^BENIME\s?:\s*/, '');

async function envoyerPar(canal: 'SMS' | 'WHATSAPP', telephone: string, texte: string) {
  return canal === 'SMS' ? envoyerSms({ telephone, texte }) : envoyerWhatsapp({ telephone, texte });
}

/**
 * Code de connexion : par les canaux choisis pour les codes (SMS et/ou WhatsApp), jamais gardé en base.
 * Si aucun n'est ouvert, il part quand même par SMS : sans code, personne ne peut se connecter.
 */
export async function envoyerCodeConnexion(
  telephone: string,
  code: string,
  langue: 'FR' | 'EN' = 'FR',
  objet: 'CONNEXION' | 'REINITIALISATION' = 'CONNEXION',
) {
  const modele = objet === 'REINITIALISATION' ? 'code_reinitialisation' : 'code_connexion';
  const texte = rediger(modele, langue, { code });
  const canaux = (await canauxPour('codes')).filter((c): c is 'SMS' | 'WHATSAPP' => c !== 'PUSH');
  const resultats = await Promise.all((canaux.length ? canaux : (['SMS'] as const)).map((c) => envoyerPar(c, telephone, texte)));
  return resultats.find((r) => r.envoye) ?? resultats[0]!;
}

type MenageAlerte = Pick<Menage, 'id' | 'telephone' | 'langue' | 'alerteSms' | 'alerteWa'>;

/**
 * Les canaux qui joignent vraiment un abonné pour un type de message : le choix de la direction,
 * puis les préférences de l'abonné (SMS, WhatsApp) et ses téléphones à notifications (push).
 * Personne de joignable : repli par SMS si la direction l'a prévu et que l'abonné accepte les SMS.
 */
async function canauxMenage(menage: MenageAlerte, type: TypeMessage, config: ConfigCanaux): Promise<CanalEnvoi[]> {
  const choisis = await canauxPour(type, config);
  const appareils = choisis.includes('PUSH') ? await prisma.abonnementPush.count({ where: { menageId: menage.id } }) : 0;
  const joignables = choisis.filter((c) => (c === 'SMS' ? menage.alerteSms : c === 'WHATSAPP' ? menage.alerteWa : appareils > 0));
  if (joignables.length === 0 && choisis.length > 0 && config.repliSms && config.globaux.SMS && menage.alerteSms) return ['SMS'];
  return joignables;
}

async function envoyerAuMenage(menage: MenageAlerte, canaux: CanalEnvoi[], modele: string, contenu: string, url: string) {
  for (const canal of canaux) {
    try {
      const trace = await prisma.notification.create({ data: { menageId: menage.id, canal, modele, contenu } });
      const resultat =
        canal === 'PUSH'
          ? await envoyerPush({ menageId: menage.id }, { titre: 'BENIME', texte: sansPrefixe(contenu), url })
          : await envoyerPar(canal, menage.telephone, contenu);
      await prisma.notification.update({
        where: { id: trace.id },
        data: resultat.envoye ? { statut: 'ENVOYEE', envoyeLe: new Date() } : { statut: 'ECHEC', erreur: resultat.erreur ?? 'Échec inconnu' },
      });
    } catch (erreur) {
      console.error('[alertes] %s %s : %s', canal, modele, erreur instanceof Error ? erreur.message : erreur);
    }
  }
}

/**
 * Prévient un abonné par les canaux choisis pour ce type de message et garde une trace.
 * N'échoue jamais : une alerte qui ne part pas ne doit pas annuler un paiement.
 */
export async function alerterMenage(menage: MenageAlerte, modele: Modele, valeurs: Record<string, string>): Promise<void> {
  try {
    const config = await lireConfigCanaux();
    const canaux = await canauxMenage(menage, TYPE_DU_MODELE[modele], config);
    const contenu = rediger(modele, menage.langue, valeurs);
    await envoyerAuMenage(menage, canaux, modele, contenu, `/${menage.langue === 'EN' ? 'en' : 'fr'}/espace`);
  } catch (erreur) {
    console.error('[alertes] %s : %s', modele, erreur instanceof Error ? erreur.message : erreur);
  }
}

/**
 * Prévient une personne du personnel (planning publié, alerte aux responsables, actualité) par les
 * canaux choisis pour ce type. Réussi si au moins un canal est parti.
 */
export async function prevenirPersonnel(
  personne: { id: string; telephone: string },
  type: 'planning' | 'alertes_chefs' | 'actualites_equipes' | 'fonds_equipe',
  texte: string,
  config?: ConfigCanaux,
): Promise<ResultatEnvoi> {
  const c = config ?? (await lireConfigCanaux());
  const choisis = await canauxPour(type, c);
  const appareils = choisis.includes('PUSH') ? await prisma.abonnementPush.count({ where: { personnelId: personne.id } }) : 0;
  let canaux = choisis.filter((x) => x !== 'PUSH' || appareils > 0);
  if (canaux.length === 0 && choisis.length > 0 && c.repliSms && c.globaux.SMS) canaux = ['SMS'];
  if (canaux.length === 0) return { envoye: false, fournisseur: 'aucun', erreur: 'Aucun canal ouvert pour ce message' };
  const resultats = await Promise.all(
    canaux.map((canal) =>
      canal === 'PUSH'
        ? envoyerPush({ personnelId: personne.id }, { titre: 'BENIME Terrain', texte: sansPrefixe(texte), url: '/fr/terrain' })
        : envoyerPar(canal, personne.telephone, texte),
    ),
  );
  return resultats.find((r) => r.envoye) ?? resultats[0]!;
}

/** Une personne qui a seulement laissé son numéro (pas de compte) : SMS et/ou WhatsApp. */
export async function prevenirProspect(telephone: string, texte: string): Promise<ResultatEnvoi> {
  const canaux = (await canauxPour('prospects')).filter((c): c is 'SMS' | 'WHATSAPP' => c !== 'PUSH');
  if (canaux.length === 0) return { envoye: false, fournisseur: 'aucun', erreur: 'Aucun canal ouvert pour ce message' };
  const resultats = await Promise.all(canaux.map((c) => envoyerPar(c, telephone, texte)));
  return resultats.find((r) => r.envoye) ?? resultats[0]!;
}

/**
 * Une publication vient d'être mise en ligne : on prévient les abonnés actifs et/ou les équipes,
 * selon son public et les canaux choisis pour les actualités. Tourne en arrière-plan.
 */
export async function annoncerPublication(p: { titre: string; titreEn: string | null; texte: string; texteEn: string | null; pourAbonnes: boolean; pourEquipes: boolean }) {
  const config = await lireConfigCanaux();
  const court = (t: string) => (t.length > 140 ? `${t.slice(0, 137).trimEnd()}…` : t);
  if (p.pourAbonnes && (await canauxPour('actualites_abonnes', config)).length > 0) {
    const menages = await prisma.menage.findMany({ where: { statut: 'ACTIF' }, select: { id: true, telephone: true, langue: true, alerteSms: true, alerteWa: true } });
    for (const m of menages) {
      const canaux = await canauxMenage(m, 'actualites_abonnes', { ...config, repliSms: false });
      if (canaux.length === 0) continue;
      const en = m.langue === 'EN';
      const titre = en && p.titreEn ? p.titreEn : p.titre;
      const texte = en && p.texteEn ? p.texteEn : p.texte;
      await envoyerAuMenage(m, canaux, 'actualite', `BENIME : ${titre}. ${court(texte)}`, `/${en ? 'en' : 'fr'}/espace`);
    }
  }
  if (p.pourEquipes && (await canauxPour('actualites_equipes', config)).length > 0) {
    const equipes = await prisma.personnel.findMany({ where: { actif: true, poste: { not: 'ADMIN' } }, select: { id: true, telephone: true } });
    for (const personne of equipes) {
      await prevenirPersonnel(personne, 'actualites_equipes', `BENIME : ${p.titre}. ${court(p.texte)}`, { ...config, repliSms: false }).catch(() => undefined);
    }
  }
}
