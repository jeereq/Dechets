import { droitsDe } from '../lib/acces.js';
import { etatMois, moisPayables, prixAbonnement } from '../lib/abonnement.js';
import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../env.js';
import { ErreurMetier, lire } from '../lib/erreurs.js';
import { prochaineReference } from '../lib/references.js';
import { exiger, sessionDe } from '../lib/session.js';
import { telephoneSchema } from '../lib/telephone.js';
import { prisma } from '../prisma.js';
import { demanderPaiementCarte, demanderPaiementMobile, verifierTransaction } from '../services/flexpay.js';
import { appliquerVerification, confirmerPaiement, echouerPaiement, MODES_MOBILE, suivrePaiement } from '../services/paiements.js';
import { suivreVersement } from '../services/versements.js';

const MONTANT_MIN = 500;
const MONTANT_MAX = 500_000;

// Le montant est dans la devise choisie (francs par défaut, ou dollars) ; ses bornes se comptent en francs.
// Une recharge (montant libre) ou le mois d'abonnement (montant fixé par le serveur : le prix convenu).
const objetEnLigne = {
  objet: z.enum(['RECHARGE_CREDIT', 'ABONNEMENT']).default('RECHARGE_CREDIT'),
  moisCouvert: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois attendu au format AAAA-MM').optional(),
};
const corpsPaiement = z.discriminatedUnion('mode', [
  z.object({
    mode: z.enum(MODES_MOBILE),
    montant: z.number().positive().max(MONTANT_MAX).optional(),
    devise: z.enum(['CDF', 'USD']).default('CDF'),
    // Par defaut le numero du compte ; on peut payer depuis le numero d'un proche.
    telephone: telephoneSchema.optional(),
    ...objetEnLigne,
  }),
  z.object({
    mode: z.literal('CARTE'),
    montant: z.number().positive().max(MONTANT_MAX).optional(),
    devise: z.enum(['CDF', 'USD']).default('CDF'),
    ...objetEnLigne,
  }),
]);

const corpsEncaissement = z.object({
  menageCode: z.string().trim().min(3),
  // Dans la devise choisie (francs par défaut) ; converti en francs au taux du jour.
  montant: z.number().positive().max(1_000_000_000),
  devise: z.string().trim().toUpperCase().min(3).max(6).default('CDF'),
  mode: z.enum(['CASH', 'VIREMENT']),
  objet: z.enum(['PASSAGE', 'ABONNEMENT', 'RECHARGE_CREDIT']).default('RECHARGE_CREDIT'),
  // Mois couvert par un paiement d'abonnement : « 2026-11 ».
  moisCouvert: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois attendu au format AAAA-MM').nullish(),
});

const present = (p: {
  id: string;
  reference: string;
  montant: number;
  mode: string;
  objet: string;
  statut: string;
  creeLe: Date;
  montantDevise?: number | null;
  deviseCode?: string | null;
  moisCouvert?: string | null;
}) => ({
  id: p.id,
  reference: p.reference,
  montant: p.montant,
  montantDevise: p.montantDevise ?? null,
  devise: p.deviseCode ?? 'CDF',
  mode: p.mode,
  objet: p.objet,
  moisCouvert: p.moisCouvert ?? null,
  statut: p.statut,
  creeLe: p.creeLe,
});

function secretValide(fourni: unknown): boolean {
  const attendu = env.FLEXPAY_CALLBACK_SECRET;
  // Sans secret configure (developpement), on n'impose rien ; en production le
  // secret est a definir avec l'adresse de rappel donnee a FlexPay.
  if (!attendu) return env.NODE_ENV !== 'production';
  if (typeof fourni !== 'string') return false;
  const a = Buffer.from(fourni);
  const b = Buffer.from(attendu);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function paiementsRoutes(app: FastifyInstance) {
  /** Recharge de credit par mobile money ou carte. */
  app.post('/paiements', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const corps = lire(corpsPaiement, request.body);
    const menage = await prisma.menage.findUniqueOrThrow({ where: { id: session.id as string } });
    if (menage.statut === 'A_VALIDER') {
      throw new ErreurMetier(403, "Votre compte est en cours de validation : vous pourrez recharger votre crédit dès qu'il sera validé.");
    }

    // Abonnement : le mois et le prix convenu ; l'abonné ne choisit ni le montant ni la devise.
    let deviseCode: 'CDF' | 'USD' = corps.devise;
    let saisi = corps.montant;
    if (corps.objet === 'ABONNEMENT') {
      if (menage.formule !== 'MENSUELLE') throw new ErreurMetier(400, 'Le paiement d’un mois d’abonnement est réservé aux abonnés mensuels.');
      if (!corps.moisCouvert || !moisPayables().includes(corps.moisCouvert)) throw new ErreurMetier(400, 'Choisissez un mois proposé.');
      const [etat] = await etatMois(menage.id, [corps.moisCouvert]);
      if (etat?.etat === 'PAYE') throw new ErreurMetier(409, 'Ce mois est déjà payé.');
      if (etat?.etat === 'EN_COURS') throw new ErreurMetier(409, 'Un paiement de ce mois est déjà en cours. Attendez sa confirmation.');
      const prix = await prixAbonnement(menage);
      if (!prix) throw new ErreurMetier(400, 'Le prix de votre abonnement n’est pas encore fixé. Contactez-nous.');
      if (prix.devise === 'USD') {
        deviseCode = 'USD';
        saisi = prix.montant;
      } else {
        // Toute autre devise est payée en francs, au taux du jour.
        const d = prix.devise === 'CDF' ? null : await prisma.devise.findUnique({ where: { code: prix.devise } });
        deviseCode = 'CDF';
        saisi = Math.round(prix.montant * (d?.taux ?? 1));
      }
    } else if (saisi === undefined) {
      throw new ErreurMetier(400, 'Indiquez le montant.');
    }
    const montantSaisi = saisi ?? 0;

    // La devise doit être active ; le crédit, lui, se compte en francs au taux du jour.
    const devise = deviseCode === 'CDF' ? { taux: 1, active: true } : await prisma.devise.findUnique({ where: { code: deviseCode } });
    if (!devise || !devise.active) throw new ErreurMetier(400, `Le paiement en ${deviseCode} n’est pas proposé pour l’instant.`);
    if (deviseCode === 'CDF' && !Number.isInteger(montantSaisi)) throw new ErreurMetier(400, 'Un montant en francs est un nombre entier.');
    const montant = deviseCode === 'CDF' ? montantSaisi : Math.round(montantSaisi * 100) / 100;
    const francs = deviseCode === 'CDF' ? montant : Math.round(montant * devise.taux);
    // Les bornes valent pour une recharge ; un abonnement se paie à son prix (école, entreprise…).
    if (corps.objet !== 'ABONNEMENT' && (francs < MONTANT_MIN || francs > MONTANT_MAX)) {
      throw new ErreurMetier(400, `Le montant doit être compris entre ${MONTANT_MIN.toLocaleString('fr-FR')} et ${MONTANT_MAX.toLocaleString('fr-FR')} FC.`);
    }

    // La tentative est enregistrée AVANT d'appeler FlexPay : si sa réponse se perd, le rappel la retrouve.
    const paiement = await prisma.$transaction(async (tx) =>
      tx.paiement.create({
        data: {
          reference: await prochaineReference(tx, 'PM'),
          menageId: menage.id,
          montant: francs,
          montantDevise: montant,
          deviseCode,
          mode: corps.mode,
          objet: corps.objet,
          moisCouvert: corps.objet === 'ABONNEMENT' ? corps.moisCouvert : null,
        },
      }),
    );

    if (corps.mode === 'CARTE') {
      const reponse = await demanderPaiementCarte({
        reference: paiement.reference,
        montant,
        devise: deviseCode,
        // Retour dans l'espace de l'abonné, sur l'onglet Crédit, qui suit le paiement jusqu'au bout.
        retour: `${env.SITE_URL.replace(/\/$/, '')}/${menage.langue === 'EN' ? 'en' : 'fr'}/espace#credit`,
      });
      if (reponse.issue !== 'envoyee' || !reponse.url) {
        // Sans page de paiement, le client n'a rien pu payer : la tentative échoue.
        await echouerPaiement(paiement.id, reponse.message);
        request.log.warn({ reference: paiement.reference, issue: reponse.issue }, 'FlexPay carte : pas de page de paiement');
        throw new ErreurMetier(502, "Le paiement par carte n'a pas pu démarrer. Réessayez ou choisissez le mobile money.");
      }
      await prisma.paiement.update({ where: { id: paiement.id }, data: { flexpayOrderNumber: reponse.orderNumber ?? null } });
      return reply.status(201).send({
        data: { ...present(paiement), etape: 'REDIRIGER', url: reponse.url },
      });
    }

    const reponse = await demanderPaiementMobile({
      telephone: corps.telephone ?? menage.telephone,
      montant,
      devise: deviseCode,
      reference: paiement.reference,
    });
    if (reponse.issue === 'refusee') {
      await echouerPaiement(paiement.id, reponse.message);
      request.log.warn({ reference: paiement.reference }, 'FlexPay mobile : demande refusée');
      throw new ErreurMetier(502, "La demande n'a pas pu être envoyée à votre opérateur. Vérifiez le numéro et réessayez.");
    }
    // « incertaine » : pas d'échec (le client a peut-être reçu la demande) ; le rappel ou le rattrapage tranchera.
    if (reponse.orderNumber) {
      await prisma.paiement.update({ where: { id: paiement.id }, data: { flexpayOrderNumber: reponse.orderNumber } });
    }

    return reply.status(201).send({
      data: {
        ...present(paiement),
        etape: 'CONFIRMER_SUR_TELEPHONE',
        message: 'Confirmez le paiement sur votre téléphone avec votre code secret.',
      },
    });
  });

  /** Abonné mensuel : le prix du mois et l'état des mois qu'il peut payer lui-même. */
  app.get('/paiements/abonnement', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const menage = await prisma.menage.findUniqueOrThrow({ where: { id: sessionDe(request).id as string } });
    if (menage.formule !== 'MENSUELLE') return reply.send({ data: { mensuel: false, prix: null, mois: [] } });
    const [prix, mois] = await Promise.all([prixAbonnement(menage), etatMois(menage.id, moisPayables())]);
    return reply.send({ data: { mensuel: true, prix, mois } });
  });

  /** Devises proposées pour recharger, avec le taux du jour (le crédit se compte en francs). */
  app.get('/paiements/devises', { preHandler: exiger('MENAGE') }, async (_request, reply) => {
    const devises = await prisma.devise.findMany({ where: { active: true }, orderBy: { code: 'asc' }, select: { code: true, symbole: true, taux: true, decimales: true } });
    const usd = devises.find((d) => d.code === 'USD');
    return reply.send({ data: [{ code: 'CDF', symbole: 'FC', taux: 1, decimales: 0 }, ...(usd ? [usd] : [])] });
  });

  app.get('/paiements', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const paiements = await prisma.paiement.findMany({
      where: { menageId: session.id as string },
      orderBy: { creeLe: 'desc' },
      take: 50,
    });
    return reply.send({ data: paiements.map(present) });
  });

  /**
   * Suivi d'un paiement. Si le rappel de FlexPay tarde ou se perd, on
   * interroge FlexPay nous-memes : le menage ne reste pas bloque.
   */
  app.get('/paiements/:reference', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const { reference } = lire(z.object({ reference: z.string().min(3) }), request.params);

    let paiement = await prisma.paiement.findFirst({
      where: { reference, menageId: session.id as string },
    });
    if (!paiement) throw new ErreurMetier(404, 'Paiement introuvable');

    if (paiement.statut === 'EN_ATTENTE' && paiement.flexpayOrderNumber) {
      await suivrePaiement(paiement.id);
      paiement = await prisma.paiement.findUniqueOrThrow({ where: { id: paiement.id } });
    }

    const menage = await prisma.menage.findUniqueOrThrow({
      where: { id: session.id as string },
      select: { credit: true },
    });
    return reply.send({ data: { ...present(paiement), credit: menage.credit } });
  });

  /** Recu : donnees structurees, l'application ou le site en fait une page ou un PDF. */
  app.get('/paiements/:reference/recu', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const { reference } = lire(z.object({ reference: z.string().min(3) }), request.params);
    const paiement = await prisma.paiement.findFirst({
      where: { reference, menageId: session.id as string },
      include: { menage: { select: { code: true, nom: true, telephone: true } } },
    });
    if (!paiement) throw new ErreurMetier(404, 'Paiement introuvable');
    if (paiement.statut !== 'RECU') throw new ErreurMetier(409, "Ce paiement n'est pas encore confirmé.");

    return reply.send({
      data: {
        numero: paiement.reference,
        date: paiement.modifieLe,
        montant: paiement.montant,
        devise: 'CDF',
        // Ce qui a été payé, dans sa devise (le montant ci-dessus en est la contre-valeur en francs).
        montantDevise: paiement.montantDevise ?? paiement.montant,
        devisePaiement: paiement.deviseCode ?? 'CDF',
        mode: paiement.mode,
        objet: paiement.objet,
        moisCouvert: paiement.moisCouvert,
        abonne: paiement.menage,
        emetteur: 'BENIME CONGO SARL — BENIME CONGO Assainissement',
      },
    });
  });

  /**
   * Rappel de FlexPay (payin). FlexPay ne signe pas ses rappels : n'importe qui peut appeler cette adresse.
   * On exige le secret, on n'utilise du message que « reference » et « orderNumber » pour retrouver
   * l'opération, et on lit l'état réel auprès de FlexPay avant de créditer quoi que ce soit.
   */
  app.post('/webhooks/flexpay', async (request, reply) => {
    const requete = request.query as { cle?: string };
    if (!secretValide(requete.cle)) {
      return reply.status(401).send({ erreur: 'Non autorisé' });
    }

    const notif = (request.body ?? {}) as { reference?: unknown; orderNumber?: unknown };
    const reference = typeof notif.reference === 'string' ? notif.reference.slice(0, 40) : null;
    const orderNumber = typeof notif.orderNumber === 'string' ? notif.orderNumber.slice(0, 80) : null;
    if (!reference && !orderNumber) return reply.status(400).send({ erreur: 'Référence manquante' });

    const paiement = await prisma.paiement.findFirst({
      where: reference ? { reference } : { flexpayOrderNumber: orderNumber },
    });
    // On répond 200 même si inconnu : FlexPay ne doit pas réessayer indéfiniment.
    if (!paiement || paiement.statut !== 'EN_ATTENTE') return reply.send({ data: { recu: true } });

    // La réponse à l'ouverture s'est perdue : le numéro FlexPay arrive par le rappel. La vérification
    // compare ensuite la référence, la devise et le montant : un numéro d'un autre paiement ne crédite rien.
    const numero = paiement.flexpayOrderNumber ?? orderNumber;
    if (!numero) return reply.send({ data: { recu: true } });
    const verification = await verifierTransaction(numero);
    if (!paiement.flexpayOrderNumber && verification.etat !== 'EN_ATTENTE') {
      const deja = await prisma.paiement.findFirst({ where: { flexpayOrderNumber: numero } });
      if (deja) return reply.send({ data: { recu: true } });
      await prisma.paiement.updateMany({ where: { id: paiement.id, flexpayOrderNumber: null }, data: { flexpayOrderNumber: numero } });
    }
    await appliquerVerification(paiement.id, verification);
    return reply.send({ data: { recu: true } });
  });

  /** Rappel de FlexPay (payout) : même prudence, l'état se lit auprès de FlexPay. */
  app.post('/webhooks/flexpay/payout', async (request, reply) => {
    const requete = request.query as { cle?: string };
    if (!secretValide(requete.cle)) return reply.status(401).send({ erreur: 'Non autorisé' });
    const notif = (request.body ?? {}) as { reference?: unknown; orderNumber?: unknown };
    const reference = typeof notif.reference === 'string' ? notif.reference.slice(0, 40) : null;
    const orderNumber = typeof notif.orderNumber === 'string' ? notif.orderNumber.slice(0, 80) : null;
    if (!reference && !orderNumber) return reply.status(400).send({ erreur: 'Référence manquante' });
    const versement = await prisma.versement.findFirst({ where: reference ? { reference } : { flexpayOrderNumber: orderNumber } });
    if (versement) await suivreVersement(versement.id, { orderNumberRecu: orderNumber });
    return reply.send({ data: { recu: true } });
  });

  /** Especes et virements : l'agent de recouvrement saisit ce qu'il a recu. */
  app.post('/encaissements', { preHandler: exiger('PERSONNEL') }, async (request, reply) => {
    const session = sessionDe(request);
    const corps = lire(corpsEncaissement, request.body);

    const agent = await prisma.personnel.findFirst({
      where: { id: session.id as string, actif: true },
      include: { role: true },
    });
    if (!agent || !(await droitsDe(agent)).includes('paiements.encaisser')) {
      throw new ErreurMetier(403, "Votre rôle ne permet pas d'encaisser.");
    }

    const menage = await prisma.menage.findUnique({ where: { code: corps.menageCode.toUpperCase() } });
    if (!menage) throw new ErreurMetier(404, 'Abonné introuvable. Vérifiez le numéro.');
    if (corps.objet === 'ABONNEMENT' && !corps.moisCouvert) {
      throw new ErreurMetier(400, 'Indiquez le mois d’abonnement que ce paiement couvre.');
    }

    // La devise doit être dans la liste du back-office ; le crédit, lui, reste en francs.
    const devise = await prisma.devise.findUnique({ where: { code: corps.devise } });
    if (!devise || !devise.active) throw new ErreurMetier(400, `La devise ${corps.devise} n’est pas dans la liste des devises actives.`);
    const francs = Math.round(corps.montant * devise.taux);
    if (devise.code === 'CDF' && !Number.isInteger(corps.montant)) throw new ErreurMetier(400, 'Un montant en francs est un nombre entier.');
    // Un abonnement se paie à son prix (une école dépasse vite le plafond d'une recharge).
    if (francs < MONTANT_MIN || (corps.objet !== 'ABONNEMENT' && francs > MONTANT_MAX)) {
      throw new ErreurMetier(400, `Le montant doit être compris entre ${MONTANT_MIN.toLocaleString('fr-FR')} et ${MONTANT_MAX.toLocaleString('fr-FR')} FC (soit ${francs.toLocaleString('fr-FR')} FC ici).`);
    }
    if (corps.objet === 'ABONNEMENT' && corps.moisCouvert) {
      const [etat] = await etatMois(menage.id, [corps.moisCouvert]);
      if (etat?.etat === 'PAYE') throw new ErreurMetier(409, 'Ce mois d’abonnement est déjà payé.');
    }

    const paiement = await prisma.$transaction(async (tx) =>
      tx.paiement.create({
        data: {
          reference: await prochaineReference(tx, 'PM'),
          menageId: menage.id,
          montant: francs,
          // Le paiement garde sa monnaie de perception (francs compris) : la comptabilité se fait par devise.
          montantDevise: corps.montant,
          deviseCode: devise.code,
          mode: corps.mode,
          objet: corps.objet,
          moisCouvert: corps.objet === 'ABONNEMENT' ? corps.moisCouvert : null,
          agentId: agent.id,
          // Un virement n'est vrai qu'une fois vu sur le releve : il attend le rapprochement.
          statut: corps.mode === 'VIREMENT' ? 'A_RAPPROCHER' : 'EN_ATTENTE',
        },
      }),
    );

    if (corps.mode === 'CASH') await confirmerPaiement(paiement.id);

    const final = await prisma.paiement.findUniqueOrThrow({ where: { id: paiement.id } });
    return reply.status(201).send({ data: present(final) });
  });
}
