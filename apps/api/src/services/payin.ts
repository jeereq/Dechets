import type { Menage, Paiement } from '@prisma/client';
import { env } from '../env.js';
import { etatMois, moisPayables, prixAbonnement } from '../lib/abonnement.js';
import { ErreurMetier } from '../lib/erreurs.js';
import { prochaineReference } from '../lib/references.js';
import { prisma } from '../prisma.js';
import { demanderPaiementCarte, demanderPaiementMobile } from './flexpay.js';
import { echouerPaiement, type MODES_MOBILE } from './paiements.js';

export const MONTANT_MIN = 500;
export const MONTANT_MAX = 500_000;

/** Un paiement en ligne en cours depuis moins de 30 minutes bloque un second paiement de la même chose. */
const EN_COURS_MS = 30 * 60_000;

export interface DemandePayin {
  mode: (typeof MODES_MOBILE)[number] | 'CARTE';
  /** Mobile Money : le numéro qui paie (par défaut celui de l'abonné). */
  telephone?: string;
  objet: 'RECHARGE_CREDIT' | 'ABONNEMENT' | 'PASSAGE';
  montant?: number;
  devise?: 'CDF' | 'USD';
  moisCouvert?: string;
  /** Un passage précis (payé à l'avance ou après) : le montant est son coût. */
  demandeId?: string;
  /** Lancé par un agent depuis le terrain (Mobile Money seulement). */
  agentId?: string;
}

export interface ResultatPayin {
  paiement: Paiement;
  etape: 'CONFIRMER_SUR_TELEPHONE' | 'REDIRIGER';
  url?: string;
}

/**
 * Lance un paiement en ligne (FlexPay) : recharge, mois d'abonnement ou passage précis.
 * Le montant d'un abonnement ou d'un passage est fixé ici, jamais par le client.
 * La tentative est enregistrée avant l'appel ; « envoyé » n'est pas « payé » (voir paiements.ts).
 */
export async function lancerPaiementEnLigne(menage: Menage, c: DemandePayin): Promise<ResultatPayin> {
  if (menage.statut === 'A_VALIDER') {
    throw new ErreurMetier(403, "Votre compte est en cours de validation : vous pourrez payer dès qu'il sera validé.");
  }
  if (c.agentId && c.mode === 'CARTE') throw new ErreurMetier(400, 'Depuis le terrain, seul le Mobile Money est possible.');

  let deviseCode: 'CDF' | 'USD' = c.devise ?? 'CDF';
  let saisi = c.montant;
  let demandeId: string | null = null;

  if (c.objet === 'ABONNEMENT') {
    if (menage.formule !== 'MENSUELLE') throw new ErreurMetier(400, 'Le paiement d’un mois d’abonnement est réservé aux abonnés mensuels.');
    if (!c.moisCouvert || !moisPayables().includes(c.moisCouvert)) throw new ErreurMetier(400, 'Choisissez un mois proposé.');
    const [etat] = await etatMois(menage.id, [c.moisCouvert]);
    if (etat?.etat === 'PAYE') throw new ErreurMetier(409, 'Ce mois est déjà payé.');
    if (etat?.etat === 'EN_COURS') throw new ErreurMetier(409, 'Un paiement de ce mois est déjà en cours. Attendez sa confirmation.');
    const prix = await prixAbonnement(menage);
    if (!prix) throw new ErreurMetier(400, 'Le prix de votre abonnement n’est pas encore fixé. Contactez-nous.');
    if (prix.devise === 'USD') {
      deviseCode = 'USD';
      saisi = prix.montant;
    } else {
      const d = prix.devise === 'CDF' ? null : await prisma.devise.findUnique({ where: { code: prix.devise } });
      deviseCode = 'CDF';
      saisi = Math.round(prix.montant * (d?.taux ?? 1));
    }
  } else if (c.objet === 'PASSAGE' && c.demandeId) {
    // Un passage précis : son coût, en francs ; une seule fois, et pas deux paiements en même temps.
    const d = await prisma.demandeCollecte.findUnique({ where: { id: c.demandeId } });
    if (!d || d.menageId !== menage.id) throw new ErreurMetier(404, 'Demande introuvable.');
    if (d.statut === 'ANNULEE') throw new ErreurMetier(409, 'Cette demande est annulée : il n’y a rien à payer.');
    if (d.regleeLe || d.reglement === 'CREDIT') throw new ErreurMetier(409, 'Ce passage est déjà payé.');
    const enCours = await prisma.paiement.count({
      where: { demandeId: d.id, statut: { in: ['EN_ATTENTE', 'A_VERIFIER'] }, creeLe: { gte: new Date(Date.now() - EN_COURS_MS) } },
    });
    if (enCours) throw new ErreurMetier(409, 'Un paiement de ce passage est déjà en cours. Attendez sa confirmation.');
    deviseCode = 'CDF';
    saisi = d.cout;
    demandeId = d.id;
  } else if (saisi === undefined) {
    throw new ErreurMetier(400, 'Indiquez le montant.');
  }

  // Depuis le terrain : une demande à la fois sur le téléphone d'un abonné.
  if (c.agentId) {
    const recent = await prisma.paiement.count({
      where: { menageId: menage.id, agentId: c.agentId, mode: { notIn: ['CASH', 'VIREMENT'] }, statut: 'EN_ATTENTE', creeLe: { gte: new Date(Date.now() - 5 * 60_000) } },
    });
    if (recent) throw new ErreurMetier(409, 'Une demande de paiement vient déjà d’être envoyée à cet abonné. Attendez qu’il la confirme.');
  }

  const montantSaisi = saisi ?? 0;
  const devise = deviseCode === 'CDF' ? { taux: 1, active: true } : await prisma.devise.findUnique({ where: { code: deviseCode } });
  if (!devise || !devise.active) throw new ErreurMetier(400, `Le paiement en ${deviseCode} n’est pas proposé pour l’instant.`);
  if (deviseCode === 'CDF' && !Number.isInteger(montantSaisi)) throw new ErreurMetier(400, 'Un montant en francs est un nombre entier.');
  const montant = deviseCode === 'CDF' ? montantSaisi : Math.round(montantSaisi * 100) / 100;
  const francs = deviseCode === 'CDF' ? montant : Math.round(montant * devise.taux);
  // Les bornes valent pour un montant choisi ; un abonnement ou un passage se paie à son prix.
  if (!demandeId && c.objet !== 'ABONNEMENT' && (francs < MONTANT_MIN || francs > MONTANT_MAX)) {
    throw new ErreurMetier(400, `Le montant doit être compris entre ${MONTANT_MIN.toLocaleString('fr-FR')} et ${MONTANT_MAX.toLocaleString('fr-FR')} FC.`);
  }
  if (!(francs > 0)) throw new ErreurMetier(400, 'Le montant doit être positif.');

  const paiement = await prisma.$transaction(async (tx) =>
    tx.paiement.create({
      data: {
        reference: await prochaineReference(tx, 'PM'),
        menageId: menage.id,
        montant: francs,
        montantDevise: montant,
        deviseCode,
        mode: c.mode,
        objet: c.objet,
        moisCouvert: c.objet === 'ABONNEMENT' ? c.moisCouvert : null,
        demandeId,
        agentId: c.agentId ?? null,
      },
    }),
  );

  if (c.mode === 'CARTE') {
    const reponse = await demanderPaiementCarte({
      reference: paiement.reference,
      montant,
      devise: deviseCode,
      // Retour dans l'espace de l'abonné, sur l'onglet Crédit, qui suit le paiement jusqu'au bout.
      retour: `${env.SITE_URL.replace(/\/$/, '')}/${menage.langue === 'EN' ? 'en' : 'fr'}/espace#credit`,
    });
    if (reponse.issue !== 'envoyee' || !reponse.url) {
      await echouerPaiement(paiement.id, reponse.message);
      throw new ErreurMetier(502, "Le paiement par carte n'a pas pu démarrer. Réessayez ou choisissez le mobile money.");
    }
    const p = await prisma.paiement.update({ where: { id: paiement.id }, data: { flexpayOrderNumber: reponse.orderNumber ?? null } });
    return { paiement: p, etape: 'REDIRIGER', url: reponse.url };
  }

  const reponse = await demanderPaiementMobile({ telephone: c.telephone ?? menage.telephone, montant, devise: deviseCode, reference: paiement.reference });
  if (reponse.issue === 'refusee') {
    await echouerPaiement(paiement.id, reponse.message);
    throw new ErreurMetier(502, "La demande n'a pas pu être envoyée à l'opérateur. Vérifiez le numéro et réessayez.");
  }
  // « incertaine » : pas un échec (la demande est peut-être arrivée) ; le rappel ou le rattrapage tranchera.
  const p = reponse.orderNumber
    ? await prisma.paiement.update({ where: { id: paiement.id }, data: { flexpayOrderNumber: reponse.orderNumber } })
    : paiement;
  return { paiement: p, etape: 'CONFIRMER_SUR_TELEPHONE' };
}
