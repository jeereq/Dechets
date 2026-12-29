import type { CategorieFonds, Personnel } from '@prisma/client';
import { ErreurMetier } from '../lib/erreurs.js';
import { prochaineReference } from '../lib/references.js';
import { prisma } from '../prisma.js';
import { avisFonds } from './fonds-avis.js';
import { creerVersement } from './versements.js';

/**
 * Fonds de l'équipe : sorties d'argent vers un membre du personnel.
 *
 * - L'agent demande depuis l'application terrain (catégorie, montant, motif) ; il peut annuler
 *   tant que rien n'est décidé.
 * - Une personne autorisée (droit « paiements.verser ») accorde (montant éventuellement corrigé)
 *   et paie : en espèces (remises en main propre, notées tout de suite) ou par Mobile Money
 *   (versement FlexPay sur le numéro enregistré de l'agent, avec toutes ses protections).
 * - Elle peut aussi refuser (motif obligatoire), ou décider elle-même un paiement sans demande.
 */

export const CATEGORIES_FONDS: Record<CategorieFonds, string> = {
  CARBURANT: 'Carburant',
  REPARATION: 'Réparation',
  MATERIEL: 'Achat de matériel',
  AVANCE_SALAIRE: 'Avance sur salaire',
  PRIME: 'Prime',
  TRANSPORT: 'Transport',
  AUTRE: 'Autre',
};

/** Au plus trois demandes en attente par personne : au-delà, il faut attendre une décision. */
export const DEMANDES_EN_ATTENTE_MAX = 3;

async function verifierMontant(montant: number, devise: string) {
  if (devise !== 'CDF') {
    const d = await prisma.devise.findUnique({ where: { code: devise } });
    if (!d || !d.active) throw new ErreurMetier(400, `La devise ${devise} n’est pas dans la liste des devises actives.`);
  }
  if (devise === 'CDF' && !Number.isInteger(montant)) throw new ErreurMetier(400, 'Un montant en francs est un nombre entier.');
  if (!(montant > 0)) throw new ErreurMetier(400, 'Le montant doit être positif.');
  return devise === 'CDF' ? montant : Math.round(montant * 100) / 100;
}

export interface NouvelleDemande {
  categorie: CategorieFonds;
  montant: number;
  devise: 'CDF' | 'USD';
  motif: string;
}

/** Depuis l'application terrain : la demande de l'agent lui-même. */
export async function demanderFonds(agent: Pick<Personnel, 'id'>, c: NouvelleDemande) {
  const montant = await verifierMontant(c.montant, c.devise);
  const enAttente = await prisma.demandeFonds.count({ where: { personnelId: agent.id, statut: 'DEMANDEE' } });
  if (enAttente >= DEMANDES_EN_ATTENTE_MAX) {
    throw new ErreurMetier(409, `Vous avez déjà ${enAttente} demandes en attente. Attendez une réponse avant d’en faire une autre.`);
  }
  const d = await prisma.$transaction(async (tx) =>
    tx.demandeFonds.create({
      data: { reference: await prochaineReference(tx, 'DF'), personnelId: agent.id, categorie: c.categorie, montant, devise: c.devise, motif: c.motif },
    }),
  );
  void avisFonds(d.id, 'demandee');
  return d;
}

/** L'agent retire sa demande tant que rien n'est décidé. */
export async function annulerDemande(agentId: string, id: string) {
  const change = await prisma.demandeFonds.updateMany({ where: { id, personnelId: agentId, statut: 'DEMANDEE' }, data: { statut: 'ANNULEE' } });
  if (change.count === 0) throw new ErreurMetier(409, 'Cette demande ne peut plus être annulée : elle a déjà été traitée.');
}

export interface Decision {
  mode: 'ESPECES' | 'MOBILE_MONEY';
  /** Montant accordé, s'il diffère de celui demandé (dans la même devise). */
  montant?: number;
  reponse?: string;
}

/**
 * Accorde et paie. Le changement d'état est conditionnel : deux personnes qui cliquent en même temps
 * ne paient pas deux fois. Après un échec Mobile Money, la demande reste « accordée » : on peut
 * la repayer (nouvelle tentative) ou la payer en espèces.
 */
export async function accorderEtPayer(id: string, decision: Decision, par: Pick<Personnel, 'id' | 'nom'>) {
  const d = await prisma.demandeFonds.findUnique({ where: { id }, include: { versements: { select: { statut: true } } } });
  if (!d) throw new ErreurMetier(404, 'Demande introuvable.');
  if (d.personnelId === par.id) throw new ErreurMetier(403, 'Vous ne pouvez pas accorder une demande de fonds à vous-même.');
  if (!['DEMANDEE', 'ACCORDEE'].includes(d.statut)) throw new ErreurMetier(409, 'Cette demande est déjà traitée.');
  if (d.versements.some((v) => v.statut === 'EN_ATTENTE' || v.statut === 'INCERTAIN')) {
    throw new ErreurMetier(409, 'Un versement Mobile Money est déjà en cours pour cette demande : vérifiez-le avant toute autre action.');
  }
  // Le montant ne se corrige qu'à la décision ; ensuite, c'est celui accordé qui est payé.
  const montant = d.statut === 'DEMANDEE' && decision.montant !== undefined ? await verifierMontant(decision.montant, d.devise) : d.montant;

  const maintenant = new Date();
  const especes = decision.mode === 'ESPECES';
  const change = await prisma.demandeFonds.updateMany({
    where: { id, statut: d.statut },
    data: {
      statut: especes ? 'PAYEE' : 'ACCORDEE',
      montant,
      modePaiement: decision.mode,
      reponse: decision.reponse?.trim() || d.reponse,
      decideParId: d.decideParId ?? par.id,
      decideLe: d.decideLe ?? maintenant,
      payeeLe: especes ? maintenant : null,
    },
  });
  if (change.count === 0) throw new ErreurMetier(409, 'Cette demande vient d’être traitée par quelqu’un d’autre.');

  if (especes) {
    void avisFonds(id, 'payee');
  } else {
    // Une source par tentative : après un échec, une nouvelle tentative est permise, jamais deux en même temps.
    const tentative = (await prisma.versement.count({ where: { demandeFondsId: id } })) + 1;
    await creerVersement({
      source: `fonds-${id}-${tentative}`,
      beneficiaire: 'PERSONNEL',
      personnelId: d.personnelId,
      montant,
      devise: d.devise as 'CDF' | 'USD',
      motif: `${d.reference} · ${CATEGORIES_FONDS[d.categorie]}`,
      demandeParId: par.id,
      demandeFondsId: id,
    }).catch(async (e) => {
      // Versement refusé avant tout envoi (numéro changé il y a moins de 48 h…) : rien n'est parti,
      // la demande revient à son état d'avant.
      if (tentative === 1) {
        await prisma.demandeFonds.updateMany({
          where: { id, statut: 'ACCORDEE' },
          data: { statut: d.statut, montant: d.montant, modePaiement: d.modePaiement, decideParId: d.decideParId, decideLe: d.decideLe },
        });
      }
      throw e;
    });
  }
  return prisma.demandeFonds.findUniqueOrThrow({ where: { id } });
}

/** Refus : un motif est dû à l'agent. Seulement tant que rien n'est parti. */
export async function refuserDemande(id: string, reponse: string, par: Pick<Personnel, 'id'>) {
  const d = await prisma.demandeFonds.findUnique({ where: { id }, include: { versements: { select: { statut: true } } } });
  if (!d) throw new ErreurMetier(404, 'Demande introuvable.');
  if (d.versements.some((v) => v.statut !== 'ECHEC')) throw new ErreurMetier(409, 'De l’argent est déjà parti ou en route pour cette demande : elle ne peut plus être refusée.');
  const change = await prisma.demandeFonds.updateMany({
    where: { id, statut: { in: ['DEMANDEE', 'ACCORDEE'] } },
    data: { statut: 'REFUSEE', reponse: reponse.trim(), decideParId: par.id, decideLe: new Date() },
  });
  if (change.count === 0) throw new ErreurMetier(409, 'Cette demande est déjà traitée.');
  void avisFonds(id, 'refusee');
}

/** La direction décide elle-même un paiement (prime, avance…) : enregistré comme une demande, puis payé. */
export async function payerDirectement(
  c: NouvelleDemande & { personnelId: string; mode: 'ESPECES' | 'MOBILE_MONEY' },
  par: Pick<Personnel, 'id' | 'nom'>,
) {
  const p = await prisma.personnel.findUnique({ where: { id: c.personnelId } });
  if (!p || p.supprimeLe) throw new ErreurMetier(404, 'Personne introuvable.');
  if (p.id === par.id) throw new ErreurMetier(403, 'Vous ne pouvez pas vous payer vous-même.');
  const montant = await verifierMontant(c.montant, c.devise);
  const d = await prisma.$transaction(async (tx) =>
    tx.demandeFonds.create({
      data: {
        reference: await prochaineReference(tx, 'DF'),
        personnelId: p.id,
        categorie: c.categorie,
        montant,
        devise: c.devise,
        motif: c.motif,
        origine: 'GESTION',
      },
    }),
  );
  try {
    return await accorderEtPayer(d.id, { mode: c.mode }, par);
  } catch (e) {
    // Rien n'est parti : la ligne ne reste pas comme une demande en attente.
    await prisma.demandeFonds.updateMany({ where: { id: d.id, statut: 'DEMANDEE' }, data: { statut: 'ANNULEE', reponse: 'Paiement non abouti.' } });
    throw e;
  }
}

/** La demande telle que l'agent et le back-office la voient (avec l'état du dernier versement). */
export async function presenterDemandes(where: Parameters<typeof prisma.demandeFonds.findMany>[0]) {
  const lignes = await prisma.demandeFonds.findMany({
    ...where,
    include: {
      personnel: { select: { id: true, nom: true, telephone: true, poste: true, photo: true } },
      decidePar: { select: { nom: true } },
      versements: { orderBy: { creeLe: 'desc' }, take: 1, select: { reference: true, statut: true, message: true } },
    },
  });
  return lignes.map((d) => ({
    id: d.id,
    reference: d.reference,
    personnel: d.personnel,
    categorie: d.categorie,
    montant: d.montant,
    devise: d.devise,
    motif: d.motif,
    origine: d.origine,
    statut: d.statut,
    modePaiement: d.modePaiement,
    reponse: d.reponse,
    decidePar: d.decidePar?.nom ?? null,
    decideLe: d.decideLe,
    payeeLe: d.payeeLe,
    versement: d.versements[0] ?? null,
    creeLe: d.creeLe,
  }));
}
