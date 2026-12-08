import { droitsDe } from '../lib/acces.js';
import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../env.js';
import { ErreurMetier, lire } from '../lib/erreurs.js';
import { prochaineReference } from '../lib/references.js';
import { exiger, sessionDe } from '../lib/session.js';
import { telephoneSchema } from '../lib/telephone.js';
import { prisma } from '../prisma.js';
import {
  demanderPaiementCarte,
  demanderPaiementMobile,
  paiementConfirme,
  verifierTransaction,
  type NotificationFlexpay,
} from '../services/flexpay.js';
import { confirmerPaiement, echouerPaiement, MODES_MOBILE } from '../services/paiements.js';

const MONTANT_MIN = 500;
const MONTANT_MAX = 500_000;

const corpsPaiement = z.discriminatedUnion('mode', [
  z.object({
    mode: z.enum(MODES_MOBILE),
    montant: z.number().int().min(MONTANT_MIN).max(MONTANT_MAX),
    // Par defaut le numero du compte ; on peut payer depuis le numero d'un proche.
    telephone: telephoneSchema.optional(),
  }),
  z.object({
    mode: z.literal('CARTE'),
    montant: z.number().int().min(MONTANT_MIN).max(MONTANT_MAX),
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

    const paiement = await prisma.$transaction(async (tx) =>
      tx.paiement.create({
        data: {
          reference: await prochaineReference(tx, 'PM'),
          menageId: menage.id,
          montant: corps.montant,
          montantDevise: corps.montant,
          deviseCode: 'CDF',
          mode: corps.mode,
          objet: 'RECHARGE_CREDIT',
        },
      }),
    );

    if (corps.mode === 'CARTE') {
      const reponse = await demanderPaiementCarte({
        reference: paiement.reference,
        montant: paiement.montant,
        description: `Recharge BENIME ${menage.code}`,
        retour: `${env.SITE_URL}/paiement`,
      });
      if (!reponse.accepte) {
        await echouerPaiement(paiement.id);
        throw new ErreurMetier(502, "Le paiement par carte n'a pas pu démarrer. Réessayez ou choisissez le mobile money.");
      }
      await prisma.paiement.update({
        where: { id: paiement.id },
        data: { flexpayOrderNumber: reponse.orderNumber ?? null },
      });
      return reply.status(201).send({
        data: { ...present(paiement), etape: 'REDIRIGER', url: reponse.url, message: reponse.message },
      });
    }

    const reponse = await demanderPaiementMobile({
      telephone: corps.telephone ?? menage.telephone,
      montant: paiement.montant,
      reference: paiement.reference,
    });
    if (!reponse.accepte) {
      await echouerPaiement(paiement.id);
      throw new ErreurMetier(502, "La demande n'a pas pu être envoyée à votre opérateur. Vérifiez le numéro et réessayez.");
    }
    await prisma.paiement.update({
      where: { id: paiement.id },
      data: { flexpayOrderNumber: reponse.orderNumber ?? null },
    });

    return reply.status(201).send({
      data: {
        ...present(paiement),
        etape: 'CONFIRMER_SUR_TELEPHONE',
        message: 'Confirmez le paiement sur votre téléphone avec votre code secret.',
      },
    });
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
      const etat = await verifierTransaction(paiement.flexpayOrderNumber);
      if (etat === 'RECU') await confirmerPaiement(paiement.id);
      if (etat === 'ECHEC') await echouerPaiement(paiement.id);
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
        mode: paiement.mode,
        objet: paiement.objet,
        moisCouvert: paiement.moisCouvert,
        abonne: paiement.menage,
        emetteur: 'BENIME CONGO SARL — BENIME CONGO Assainissement',
      },
    });
  });

  /**
   * Rappel de FlexPay. N'importe qui peut appeler cette adresse : on exige le
   * secret, puis on redemande l'etat reel a FlexPay avant de creditier quoi que ce soit.
   */
  app.post('/webhooks/flexpay', async (request, reply) => {
    const requete = request.query as { cle?: string };
    if (!secretValide(requete.cle)) {
      return reply.status(401).send({ erreur: 'Non autorisé' });
    }

    const notif = (request.body ?? {}) as Partial<NotificationFlexpay>;
    if (!notif.reference) return reply.status(400).send({ erreur: 'Référence manquante' });

    const paiement = await prisma.paiement.findUnique({ where: { reference: notif.reference } });
    // On repond 200 meme si inconnu : FlexPay ne doit pas reessayer indefiniment.
    if (!paiement || !paiement.flexpayOrderNumber) return reply.send({ data: { recu: true } });

    const etat = await verifierTransaction(paiement.flexpayOrderNumber);
    if (etat === 'RECU' && paiementConfirme(notif as NotificationFlexpay)) {
      await confirmerPaiement(paiement.id);
    } else if (etat === 'ECHEC') {
      await echouerPaiement(paiement.id);
    }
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
    if (francs < MONTANT_MIN || francs > MONTANT_MAX) {
      throw new ErreurMetier(400, `Le montant doit être compris entre ${MONTANT_MIN.toLocaleString('fr-FR')} et ${MONTANT_MAX.toLocaleString('fr-FR')} FC (soit ${francs.toLocaleString('fr-FR')} FC ici).`);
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
