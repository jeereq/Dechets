import { Prisma, type TypeBeneficiaire } from '@prisma/client';
import { ErreurMetier } from '../lib/erreurs.js';
import { prochaineReference } from '../lib/references.js';
import { prisma } from '../prisma.js';
import { envoyerVersement, verifierVersement, type Devise } from './flexpay.js';
import { alerterEquipe } from './paiements.js';
import { avisFonds } from './fonds-avis.js';

/**
 * Versements FlexPay (payout) vers un numéro Mobile Money.
 *
 * Règles tenues :
 * - jamais depuis une route publique : seulement le back-office, avec le droit « paiements.verser » ;
 *   le montant et le numéro sont lus et contrôlés ici, côté serveur ;
 * - la tentative est enregistrée avant l'appel à FlexPay ; la base interdit deux tentatives
 *   en cours (ou une déjà versée) pour la même « source » ;
 * - un versement incertain (délai dépassé, réponse illisible) n'est JAMAIS renvoyé : il est vérifié,
 *   et la direction est prévenue ;
 * - le statut change une seule fois (updateMany conditionnel) ;
 * - un numéro modifié il y a moins de 48 heures ne reçoit pas de versement.
 */

export const DELAI_NUMERO_MS = 48 * 3600 * 1000;
const EN_COURS = ['EN_ATTENTE', 'INCERTAIN'] as const;

export interface DemandeVersement {
  source: string;
  beneficiaire: TypeBeneficiaire;
  menageId?: string;
  personnelId?: string;
  nom?: string;
  telephone?: string;
  montant: number;
  devise: Devise;
  motif: string;
  rembourseCredit?: boolean;
  demandeParId: string;
  /** Fonds de l'équipe : la demande que ce versement règle. */
  demandeFondsId?: string;
}

export async function creerVersement(d: DemandeVersement) {
  const devise = await prisma.devise.findUnique({ where: { code: d.devise } });
  if (!devise || !devise.active) throw new ErreurMetier(400, `La devise ${d.devise} n’est pas dans la liste des devises actives.`);
  if (d.devise === 'CDF' && !Number.isInteger(d.montant)) throw new ErreurMetier(400, 'Un montant en francs est un nombre entier.');
  const montant = d.devise === 'CDF' ? d.montant : Math.round(d.montant * 100) / 100;
  if (!(montant > 0)) throw new ErreurMetier(400, 'Le montant doit être positif.');
  const francs = d.devise === 'CDF' ? montant : Math.round(montant * devise.taux);

  // Le bénéficiaire : pour un abonné ou un membre du personnel, son numéro enregistré (on ne le saisit pas).
  let nom = d.nom?.trim() ?? '';
  let telephone = d.telephone ?? '';
  let numeroModifieLe: Date | null = null;
  if (d.beneficiaire === 'ABONNE') {
    const m = d.menageId ? await prisma.menage.findUnique({ where: { id: d.menageId } }) : null;
    if (!m) throw new ErreurMetier(404, 'Abonné introuvable.');
    nom = m.nom;
    telephone = m.telephone;
    numeroModifieLe = m.telephoneModifieLe;
  } else if (d.beneficiaire === 'PERSONNEL') {
    const p = d.personnelId ? await prisma.personnel.findUnique({ where: { id: d.personnelId } }) : null;
    if (!p || p.supprimeLe) throw new ErreurMetier(404, 'Personne introuvable.');
    nom = p.nom;
    telephone = p.telephone;
    numeroModifieLe = p.telephoneModifieLe;
  } else if (!nom || !telephone) {
    throw new ErreurMetier(400, 'Indiquez le nom et le numéro Mobile Money du bénéficiaire.');
  }
  if (!/^\+243\d{9}$/.test(telephone)) throw new ErreurMetier(400, 'Le numéro du bénéficiaire doit être un numéro congolais (+243…).');
  if (numeroModifieLe && Date.now() - numeroModifieLe.getTime() < DELAI_NUMERO_MS) {
    throw new ErreurMetier(409, 'Le numéro de ce bénéficiaire a changé il y a moins de 48 heures : par prudence, attendez avant de lui verser de l’argent.');
  }
  const rembourse = Boolean(d.rembourseCredit && d.beneficiaire === 'ABONNE');

  // Double clic ou deuxième envoi du même formulaire : refusé avant tout (l'index unique reste le garde-fou).
  const deja = await prisma.versement.findFirst({ where: { source: d.source, statut: { in: ['EN_ATTENTE', 'INCERTAIN', 'VERSE'] } } });
  if (deja) throw new ErreurMetier(409, 'Ce versement est déjà en cours ou a déjà été fait.');

  // La tentative d'abord (et le crédit retiré dans la même transaction), FlexPay ensuite.
  let versement;
  try {
    versement = await prisma.$transaction(async (tx) => {
      if (rembourse) {
        const retire = await tx.menage.updateMany({ where: { id: d.menageId, credit: { gte: francs } }, data: { credit: { decrement: francs } } });
        if (retire.count === 0) throw new ErreurMetier(409, 'Le crédit de l’abonné est inférieur au montant à rembourser.');
      }
      return tx.versement.create({
        data: {
          reference: await prochaineReference(tx, 'VS'),
          source: d.source,
          beneficiaire: d.beneficiaire,
          menageId: d.beneficiaire === 'ABONNE' ? d.menageId : null,
          personnelId: d.beneficiaire === 'PERSONNEL' ? d.personnelId : null,
          nom,
          telephone,
          montant,
          devise: d.devise,
          francs,
          motif: d.motif,
          rembourseCredit: rembourse,
          demandeParId: d.demandeParId,
          demandeFondsId: d.demandeFondsId ?? null,
        },
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new ErreurMetier(409, 'Ce versement est déjà en cours ou a déjà été fait.');
    }
    throw e;
  }

  const r = await envoyerVersement({ reference: versement.reference, telephone, montant, devise: d.devise, description: d.motif });
  if (r.issue === 'envoyee') {
    await prisma.versement.update({ where: { id: versement.id }, data: { flexpayOrderNumber: r.orderNumber ?? null, message: r.message.slice(0, 300) } });
    // En simulation, ou si FlexPay répond vite : l'état réel tout de suite.
    await suivreVersement(versement.id);
  } else if (r.issue === 'refusee') {
    await clore(versement.id, 'ECHEC', r.message);
  } else {
    await prisma.versement.updateMany({ where: { id: versement.id, statut: 'EN_ATTENTE' }, data: { statut: 'INCERTAIN', message: r.message.slice(0, 300) } });
    await alerterEquipe('Versement incertain', `${versement.reference} (${montant} ${d.devise} à ${nom}) : FlexPay n’a pas répondu clairement. Ne pas renvoyer avant vérification.`);
  }
  return prisma.versement.findUniqueOrThrow({ where: { id: versement.id } });
}

/** Change le statut une seule fois ; un remboursement qui échoue rend le crédit à l'abonné. */
async function clore(id: string, statut: 'VERSE' | 'ECHEC', message?: string) {
  const v = await prisma.$transaction(async (tx) => {
    const change = await tx.versement.updateMany({ where: { id, statut: { in: [...EN_COURS] } }, data: { statut, ...(message ? { message: message.slice(0, 300) } : {}) } });
    if (change.count === 0) return null;
    const v = await tx.versement.findUniqueOrThrow({ where: { id } });
    if (statut === 'ECHEC' && v.rembourseCredit && v.menageId) {
      await tx.menage.update({ where: { id: v.menageId }, data: { credit: { increment: v.francs } } });
    }
    // Fonds de l'équipe : l'argent est parti, la demande est payée.
    if (statut === 'VERSE' && v.demandeFondsId) {
      await tx.demandeFonds.updateMany({ where: { id: v.demandeFondsId, statut: 'ACCORDEE' }, data: { statut: 'PAYEE', payeeLe: new Date() } });
    }
    return v;
  });
  if (v?.demandeFondsId) void avisFonds(v.demandeFondsId, statut === 'VERSE' ? 'versee' : 'echec');
  return Boolean(v);
}

/** Lit l'état réel d'un versement chez FlexPay et l'applique. */
export async function suivreVersement(id: string, options: { orderNumberRecu?: string | null } = {}) {
  const v = await prisma.versement.findUnique({ where: { id } });
  if (!v || !(EN_COURS as readonly string[]).includes(v.statut)) return v?.statut ?? null;
  const numero = v.flexpayOrderNumber ?? options.orderNumberRecu ?? null;
  if (!numero) return v.statut;
  const etat = await verifierVersement(numero);
  // Un numéro arrivé par un rappel n'est retenu que si FlexPay confirme qu'il porte notre référence.
  if (!v.flexpayOrderNumber) {
    if (etat.reference !== v.reference) return v.statut;
    await prisma.versement.updateMany({ where: { id, flexpayOrderNumber: null }, data: { flexpayOrderNumber: numero } });
  }
  if (etat.etat === 'VERSE') await clore(id, 'VERSE', etat.message);
  if (etat.etat === 'ECHEC') await clore(id, 'ECHEC', etat.message ?? 'FlexPay : versement échoué.');
  return (await prisma.versement.findUniqueOrThrow({ where: { id } })).statut;
}

/**
 * Après vérification chez FlexPay (incertain sans numéro) : la direction clôt elle-même.
 * Seul un versement incertain se clôt à la main.
 */
export async function cloreALaMain(id: string, statut: 'VERSE' | 'ECHEC', par: string) {
  const v = await prisma.versement.findUnique({ where: { id } });
  if (!v) throw new ErreurMetier(404, 'Versement introuvable.');
  if (v.statut !== 'INCERTAIN') throw new ErreurMetier(409, 'Seul un versement incertain se clôt à la main ; les autres suivent FlexPay.');
  await clore(id, statut, `Clôturé à la main par ${par} après vérification chez FlexPay.`);
}

/** Rattrapage (toutes les 15 minutes) : les rappels de versement perdus. */
export async function rattraperVersements(maintenant = new Date()) {
  const enCours = await prisma.versement.findMany({
    where: { statut: { in: [...EN_COURS] }, flexpayOrderNumber: { not: null }, creeLe: { lte: new Date(maintenant.getTime() - 60_000) } },
    select: { id: true },
    take: 200,
  });
  for (const v of enCours) await suivreVersement(v.id);
  return enCours.length;
}
