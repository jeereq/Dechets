import { moisDejaPaye } from '../lib/abonnement.js';
import { reglerDus } from '../lib/dus.js';
import { noter } from '../lib/journal.js';
import { prisma } from '../prisma.js';
import { alerterMenage } from './alertes.js';
import { verifierTransaction, type VerificationPayin } from './flexpay.js';

/**
 * Regle un paiement une seule fois, quoi qu'il arrive : rappel FlexPay en
 * double, verification manuelle en meme temps, agent qui valide deux fois.
 * Le passage EN_ATTENTE/A_RAPPROCHER/A_VERIFIER -> RECU est fait par la base (updateMany
 * conditionnel) ; seule la requete qui l'emporte credite le compte.
 */
export async function confirmerPaiement(paiementId: string): Promise<'confirme' | 'deja_regle'> {
  const resultat = await prisma.$transaction(async (tx) => {
    const change = await tx.paiement.updateMany({
      where: { id: paiementId, statut: { in: ['EN_ATTENTE', 'A_RAPPROCHER', 'A_VERIFIER'] } },
      data: { statut: 'RECU' },
    });
    if (change.count === 0) return null;

    const paiement = await tx.paiement.findUniqueOrThrow({ where: { id: paiementId } });
    // Un achat de fournitures est payé, il ne recharge pas le compte. Un abonnement paie son mois,
    // pas le crédit ; s'il était déjà payé (double paiement), l'argent n'est pas perdu : il va au crédit.
    const versCredit =
      paiement.objet === 'FOURNITURE' ? 0 : paiement.objet === 'ABONNEMENT' && !(await moisDejaPaye(tx, paiement)) ? 0 : paiement.montant;
    const menage = await tx.menage.update({
      where: { id: paiement.menageId },
      data: { credit: { increment: versCredit } },
    });
    // Paiement d'un passage précis (à l'avance ou après) : ce passage est réglé en premier,
    // fait ou pas encore. S'il l'était déjà, ou s'il est annulé, l'argent reste sur le crédit.
    if (paiement.demandeId && versCredit > 0) {
      const d = await tx.demandeCollecte.findUnique({ where: { id: paiement.demandeId }, select: { cout: true } });
      if (d) {
        const marque = await tx.demandeCollecte.updateMany({
          where: { id: paiement.demandeId, regleeLe: null, statut: { not: 'ANNULEE' }, reglement: { not: 'CREDIT' } },
          data: { regleeLe: new Date() },
        });
        if (marque.count) await tx.menage.update({ where: { id: menage.id }, data: { credit: { decrement: d.cout } } });
      }
    }
    // Le crédit reçu solde ensuite les passages en plus déjà faits et pas encore payés.
    if (versCredit > 0) await reglerDus(tx, menage.id);
    return { paiement, menage: await tx.menage.findUniqueOrThrow({ where: { id: menage.id } }) };
  });

  if (!resultat) return 'deja_regle';

  void alerterMenage(resultat.menage, 'recu_paiement', {
    montant: String(resultat.paiement.montant),
    reference: resultat.paiement.reference,
  });
  return 'confirme';
}

/** Un paiement deja recu ne repasse jamais en echec. */
export async function echouerPaiement(paiementId: string, message?: string): Promise<void> {
  await prisma.paiement.updateMany({
    where: { id: paiementId, statut: { in: ['EN_ATTENTE', 'A_RAPPROCHER', 'A_VERIFIER'] } },
    data: { statut: 'ECHEC', ...(message ? { flexpayMessage: message.slice(0, 300) } : {}) },
  });
}

export const MODES_MOBILE = ['AIRTEL_MONEY', 'ORANGE_MONEY', 'M_PESA', 'AFRIMONEY'] as const;
export const MODES_EN_LIGNE = [...MODES_MOBILE, 'CARTE'] as const;

/** Prévient la direction (Notifications du back-office) : un paiement ou un versement demande un regard humain. */
export async function alerterEquipe(action: string, detail: string) {
  console.error('[ALERTE PAIEMENT] %s : %s', action, detail);
  await noter({ nom: 'FlexPay' }, 'paiements', action, detail);
}

/**
 * Applique ce que FlexPay répond à la vérification d'un paiement en ligne.
 * « Payé » n'est cru que si la référence, la devise et le montant sont ceux que nous avons enregistrés ;
 * sinon le paiement passe « à vérifier » et la direction est prévenue : personne n'est crédité à tort.
 */
export async function appliquerVerification(paiementId: string, v: VerificationPayin): Promise<'RECU' | 'ECHEC' | 'EN_ATTENTE' | 'A_VERIFIER'> {
  if (v.etat === 'EN_ATTENTE') return 'EN_ATTENTE';
  const p = await prisma.paiement.findUnique({ where: { id: paiementId } });
  if (!p) return 'EN_ATTENTE';
  if (v.etat === 'ECHEC') {
    await echouerPaiement(p.id, 'FlexPay : paiement échoué, annulé ou remboursé.');
    return 'ECHEC';
  }
  const devise = p.deviseCode ?? 'CDF';
  const attendu = p.montantDevise ?? p.montant;
  const ecarts: string[] = [];
  if (v.reference && v.reference !== p.reference) ecarts.push(`référence ${v.reference} au lieu de ${p.reference}`);
  if (v.devise && v.devise.toUpperCase() !== devise) ecarts.push(`devise ${v.devise} au lieu de ${devise}`);
  if (v.montant !== undefined && Number.isFinite(v.montant) && Math.abs(v.montant - attendu) > 0.009) ecarts.push(`montant ${v.montant} au lieu de ${attendu}`);
  if (ecarts.length) {
    const change = await prisma.paiement.updateMany({
      where: { id: p.id, statut: 'EN_ATTENTE' },
      data: { statut: 'A_VERIFIER', flexpayMessage: `FlexPay dit « payé » mais : ${ecarts.join(', ')}.`.slice(0, 300) },
    });
    if (change.count) await alerterEquipe('Paiement à vérifier', `${p.reference} : ${ecarts.join(', ')}`);
    return 'A_VERIFIER';
  }
  await confirmerPaiement(p.id);
  return 'RECU';
}

/** Vérifie un paiement en ligne encore en attente auprès de FlexPay et l'applique. */
export async function suivrePaiement(paiementId: string) {
  const p = await prisma.paiement.findUnique({ where: { id: paiementId } });
  if (!p || p.statut !== 'EN_ATTENTE' || !p.flexpayOrderNumber) return p?.statut ?? null;
  return appliquerVerification(p.id, await verifierTransaction(p.flexpayOrderNumber));
}

/**
 * Rattrapage (toutes les 15 minutes) : les rappels FlexPay perdus, les clients partis avant la fin.
 * - un paiement en attente avec un numéro FlexPay est vérifié ;
 * - sans numéro FlexPay (la réponse s'est perdue) et sans rappel depuis 24 heures : rien n'a été retrouvé,
 *   il passe en échec (le client n'a pas été débité, sinon FlexPay nous aurait rappelés avec le numéro).
 */
export async function rattraperPaiements(maintenant = new Date()): Promise<{ verifies: number; abandonnes: number }> {
  const enAttente = await prisma.paiement.findMany({
    where: {
      statut: 'EN_ATTENTE',
      mode: { in: [...MODES_EN_LIGNE] },
      creeLe: { lte: new Date(maintenant.getTime() - 2 * 60_000), gte: new Date(maintenant.getTime() - 30 * 86_400_000) },
    },
    select: { id: true, flexpayOrderNumber: true, creeLe: true, reference: true },
    take: 200,
    orderBy: { creeLe: 'asc' },
  });
  let verifies = 0;
  let abandonnes = 0;
  for (const p of enAttente) {
    if (p.flexpayOrderNumber) {
      await suivrePaiement(p.id);
      verifies++;
    } else if (p.creeLe.getTime() < maintenant.getTime() - 86_400_000) {
      await echouerPaiement(p.id, 'Aucune trace chez FlexPay après 24 heures.');
      abandonnes++;
    }
  }
  return { verifies, abandonnes };
}
