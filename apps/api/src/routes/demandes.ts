import { naturesActives, naturesValides, nomsDesNatures } from '../lib/natures.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ErreurMetier, lire } from '../lib/erreurs.js';
import { lireReglageEntier } from '../lib/prix.js';
import { prochaineReference } from '../lib/references.js';
import { exiger, sessionDe } from '../lib/session.js';
import { prisma } from '../prisma.js';
import { dusDe } from '../lib/dus.js';
import { alerterMenage } from '../services/alertes.js';
import { MODES_MOBILE } from '../services/paiements.js';
import { lancerPaiementEnLigne } from '../services/payin.js';
import { telephoneSchema } from '../lib/telephone.js';

const DEMANDES_OUVERTES_MAX = 3;
const JOURS_A_L_AVANCE_MAX = 30;

const corpsDemande = z
  .object({
    type: z.enum(['DES_QUE_POSSIBLE', 'JOUR_PRECIS', 'PROCHAIN_PASSAGE']),
    dateSouhaitee: z.coerce.date().optional(),
    reglement: z.enum(['CREDIT', 'EN_LIGNE', 'APRES_PASSAGE', 'FIN_DE_MOIS']).default('CREDIT'),
    // « Payer maintenant » : Mobile Money (numéro au choix) ou carte, pour ce passage.
    paiement: z
      .object({ mode: z.enum([...MODES_MOBILE, 'CARTE']), telephone: telephoneSchema.optional() })
      .optional(),
    natures: z.array(z.string().min(1).max(40)).max(20).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.reglement === 'EN_LIGNE' && !v.paiement) ctx.addIssue({ code: 'custom', path: ['paiement'], message: 'Choisissez comment payer' });
    if (v.type !== 'JOUR_PRECIS') return;
    if (!v.dateSouhaitee) {
      ctx.addIssue({ code: 'custom', path: ['dateSouhaitee'], message: 'Choisissez un jour' });
      return;
    }
    const demain = new Date();
    demain.setHours(0, 0, 0, 0);
    demain.setDate(demain.getDate() + 1);
    const limite = new Date(demain);
    limite.setDate(limite.getDate() + JOURS_A_L_AVANCE_MAX);
    if (v.dateSouhaitee < demain || v.dateSouhaitee > limite) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateSouhaitee'],
        message: `Choisissez un jour entre demain et dans ${JOURS_A_L_AVANCE_MAX} jours`,
      });
    }
  });

const present = (d: {
  id: string;
  reference: string;
  type: string;
  dateSouhaitee: Date | null;
  statut: string;
  datePlanifiee: Date | null;
  cout: number;
  reglement: string;
  regleeLe: Date | null;
  natures: string[];
  creeLe: Date;
}) => ({
  id: d.id,
  reference: d.reference,
  type: d.type,
  dateSouhaitee: d.dateSouhaitee,
  statut: d.statut,
  datePlanifiee: d.datePlanifiee,
  cout: d.cout,
  reglement: d.reglement,
  regleeLe: d.regleeLe,
  natures: d.natures,
  creeLe: d.creeLe,
});

type Reglement = 'CREDIT' | 'EN_LIGNE' | 'APRES_PASSAGE' | 'FIN_DE_MOIS';

/**
 * Les façons de payer un passage en plus ouvertes par la direction (Réglages › Paiements) :
 * le crédit toujours ; après le passage, et à la fin du mois pour les abonnés mensuels, si elles sont activées.
 */
async function reglementsPermis(formule: string): Promise<Reglement[]> {
  const lignes = await prisma.reglage.findMany({ where: { cle: { in: ['demande_en_ligne', 'demande_apres_passage', 'demande_fin_de_mois'] } } });
  const actif = (cle: string) => lignes.find((l) => l.cle === cle)?.valeur !== 'false';
  return [
    'CREDIT',
    ...(actif('demande_en_ligne') ? (['EN_LIGNE'] as const) : []),
    ...(actif('demande_apres_passage') ? (['APRES_PASSAGE'] as const) : []),
    ...(actif('demande_fin_de_mois') && formule === 'MENSUELLE' ? (['FIN_DE_MOIS'] as const) : []),
  ];
}

export async function demandesRoutes(app: FastifyInstance) {
  /** Ce que coute un passage en plus, et ce qui reste apres : sert a l'ecran « Verifier ». */
  app.get('/demandes/apercu', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const [cout, menage, dus] = await Promise.all([
      lireReglageEntier('prix_par_passage'),
      prisma.menage.findUniqueOrThrow({ where: { id: session.id as string }, select: { credit: true, formule: true } }),
      dusDe(session.id as string),
    ]);
    return reply.send({
      data: {
        cout,
        credit: menage.credit,
        resteApres: Math.max(menage.credit - cout, 0),
        suffisant: menage.credit >= cout,
        reglements: await reglementsPermis(menage.formule),
        aPayer: dus.aPayer,
        aVenir: dus.aVenir,
        // Ce qu'il peut signaler avoir à évacuer (liste de la direction).
        natures: (await naturesActives()).map((n) => ({ id: n.id, nomFr: n.nomFr, nomEn: n.nomEn, descriptionFr: n.descriptionFr, descriptionEn: n.descriptionEn })),
      },
    });
  });

  app.get('/demandes', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const demandes = await prisma.demandeCollecte.findMany({
      where: { menageId: session.id as string },
      orderBy: { creeLe: 'desc' },
      take: 50,
    });
    // Les noms des natures signalées, pour l'historique (même si la nature a été masquée depuis).
    const noms = await nomsDesNatures();
    return reply.send({
      data: demandes.map((d) => ({ ...present(d), naturesNoms: d.natures.map((id) => noms.get(id)).filter((n) => n !== undefined) })),
    });
  });

  /**
   * Demande d'un passage en plus. Le cout est debite du credit tout de suite
   * (et rendu si la demande est annulee) : pas de dette a recouvrer ensuite.
   */
  app.post('/demandes', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const menageId = session.id as string;
    const corps = lire(corpsDemande, request.body);
    const natures = await naturesValides(corps.natures);
    const cout = await lireReglageEntier('prix_par_passage');

    const demande = await prisma.$transaction(async (tx) => {
      const menage = await tx.menage.findUniqueOrThrow({ where: { id: menageId } });
      if (menage.statut === 'A_VALIDER') {
        throw new ErreurMetier(403, "Votre compte est en cours de validation par notre équipe. Vous pourrez demander un passage dès qu'il sera validé.");
      }
      if (menage.statut !== 'ACTIF') {
        throw new ErreurMetier(403, "Votre compte n'est pas actif. Contactez le service.");
      }

      const ouvertes = await tx.demandeCollecte.count({
        where: { menageId, statut: { in: ['RECUE', 'PLANIFIEE'] } },
      });
      if (ouvertes >= DEMANDES_OUVERTES_MAX) {
        throw new ErreurMetier(409, `Vous avez déjà ${DEMANDES_OUVERTES_MAX} demandes en cours.`);
      }

      const permis = await reglementsPermis(menage.formule);
      if (!permis.includes(corps.reglement)) {
        throw new ErreurMetier(
          409,
          corps.reglement === 'FIN_DE_MOIS' && menage.formule !== 'MENSUELLE'
            ? 'Le paiement à la fin du mois est réservé aux abonnés mensuels.'
            : 'Ce mode de paiement n’est pas proposé pour l’instant.',
        );
      }

      if (corps.reglement === 'CREDIT') {
        // Debit atomique : deux demandes simultanees ne peuvent pas depenser deux fois le meme credit.
        const debit = await tx.menage.updateMany({
          where: { id: menageId, credit: { gte: cout } },
          data: { credit: { decrement: cout } },
        });
        if (debit.count === 0) {
          throw new ErreurMetier(402, 'Votre crédit est insuffisant. Rechargez-le pour demander un passage.', {
            cout,
            credit: menage.credit,
            manque: cout - menage.credit,
          });
        }
      } else {
        // Payé plus tard : on ne laisse pas s'accumuler les passages faits et non payés.
        const impayes = await tx.demandeCollecte.count({ where: { menageId, reglement: { in: ['APRES_PASSAGE', 'EN_LIGNE'] }, regleeLe: null, statut: 'TERMINEE' } });
        if (corps.reglement !== 'FIN_DE_MOIS' && impayes >= 2) {
          throw new ErreurMetier(409, 'Vous avez déjà deux passages faits à payer. Réglez-les avant d’en demander un autre.');
        }
      }

      return tx.demandeCollecte.create({
        data: {
          reference: await prochaineReference(tx, 'DM'),
          menageId,
          type: corps.type,
          dateSouhaitee: corps.type === 'JOUR_PRECIS' ? corps.dateSouhaitee : null,
          equipeId: menage.equipeId,
          cout,
          reglement: corps.reglement,
          regleeLe: corps.reglement === 'CREDIT' ? new Date() : null,
          natures,
        },
      });
    });

    const menage = await prisma.menage.findUniqueOrThrow({ where: { id: menageId } });
    void alerterMenage(menage, 'demande_recue', { reference: demande.reference });

    // Payé à l'avance : la demande est enregistrée, puis le paiement de ce passage part.
    // S'il ne part pas, la demande reste, à payer depuis la liste (ou après le passage).
    if (corps.reglement === 'EN_LIGNE' && corps.paiement) {
      try {
        const p = await lancerPaiementEnLigne(menage, { mode: corps.paiement.mode, telephone: corps.paiement.telephone, objet: 'PASSAGE', demandeId: demande.id });
        return reply.status(201).send({
          data: { ...present(demande), credit: menage.credit, paiement: { reference: p.paiement.reference, etape: p.etape, url: p.url ?? null } },
        });
      } catch (e) {
        request.log.warn({ reference: demande.reference }, 'Demande payée à l’avance : le paiement n’est pas parti');
        return reply.status(201).send({
          data: { ...present(demande), credit: menage.credit, paiement: { erreur: e instanceof ErreurMetier ? e.message : 'Le paiement n’a pas pu partir.' } },
        });
      }
    }

    return reply.status(201).send({ data: { ...present(demande), credit: menage.credit } });
  });

  /** Ce qui reste à payer pour des passages en plus (payés après le passage ou à la fin du mois). */
  app.get('/demandes/a-payer', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const dus = await dusDe(sessionDe(request).id as string);
    return reply.send({ data: { aPayer: dus.aPayer, aVenir: dus.aVenir, finDeMois: dus.finDeMois, lignes: dus.lignes } });
  });

  app.post('/demandes/:id/annuler', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);

    const demande = await prisma.$transaction(async (tx) => {
      // La transition RECUE/PLANIFIEE -> ANNULEE ne reussit qu'une fois : pas de double remboursement.
      const change = await tx.demandeCollecte.updateMany({
        where: { id, menageId: session.id as string, statut: { in: ['RECUE', 'PLANIFIEE'] } },
        data: { statut: 'ANNULEE' },
      });
      if (change.count === 0) return null;

      const d = await tx.demandeCollecte.findUniqueOrThrow({ where: { id } });
      // Rendu seulement ce qui a été payé ; un passage « payé après » n'avait rien coûté.
      if (d.cout > 0 && d.regleeLe) {
        await tx.menage.update({ where: { id: d.menageId }, data: { credit: { increment: d.cout } } });
      }
      return d;
    });

    if (!demande) {
      const existe = await prisma.demandeCollecte.findFirst({ where: { id, menageId: session.id as string } });
      throw existe
        ? new ErreurMetier(409, 'Cette demande ne peut plus être annulée.')
        : new ErreurMetier(404, 'Demande introuvable');
    }

    const menage = await prisma.menage.findUniqueOrThrow({ where: { id: session.id as string } });
    void alerterMenage(menage, 'demande_annulee', { reference: demande.reference, montant: String(demande.cout), rendu: demande.regleeLe ? 'oui' : 'non' });

    return reply.send({ data: { ...present(demande), credit: menage.credit } });
  });
}
