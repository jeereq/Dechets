import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { agentDe, exigerDroit } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';
import { lireSoldePayout, payoutConfigure } from '../../services/flexpay.js';
import { cloreALaMain, creerVersement, suivreVersement } from '../../services/versements.js';
import { accorderEtPayer, CATEGORIES_FONDS, payerDirectement, presenterDemandes, refuserDemande } from '../../services/fonds.js';
import { noter } from '../../lib/journal.js';
import { montantLisible } from '../../services/fonds-avis.js';

/**
 * Versements FlexPay (payout) : rembourser un abonné, payer un membre du personnel ou un tiers
 * sur son numéro Mobile Money. Droit « paiements.verser » (la direction le donne à qui elle veut).
 */
const corpsVersement = z.object({
  /** Clé tirée au sort à l'ouverture du formulaire : un double clic ne paie pas deux fois. */
  source: z.string().trim().min(8).max(80),
  beneficiaire: z.enum(['ABONNE', 'PERSONNEL', 'AUTRE']),
  menageId: z.string().min(1).optional(),
  personnelId: z.string().min(1).optional(),
  nom: z.string().trim().min(2).max(80).optional(),
  telephone: z.string().trim().regex(/^\+243\d{9}$/, 'Numéro attendu au format +243XXXXXXXXX').optional(),
  montant: z.number().positive().max(100_000_000),
  devise: z.enum(['CDF', 'USD']),
  motif: z.string().trim().min(3).max(120),
  rembourseCredit: z.boolean().optional(),
});

export async function versementsGestion(app: FastifyInstance) {
  const voir = { preHandler: exigerDroit('paiements.verser') };

  app.get('/versements', voir, async (request, reply) => {
    const { statut } = lire(z.object({ statut: z.enum(['EN_ATTENTE', 'VERSE', 'ECHEC', 'INCERTAIN']).optional() }), request.query);
    const [elements, solde] = await Promise.all([
      prisma.versement.findMany({
        where: statut ? { statut } : {},
        orderBy: { creeLe: 'desc' },
        take: 100,
        include: { demandePar: { select: { nom: true } }, menage: { select: { code: true } } },
      }),
      lireSoldePayout(),
    ]);
    return reply.send({
      data: {
        // Sans identifiants payout, les versements sont simulés (rien ne part réellement).
        reel: payoutConfigure(),
        solde,
        elements: elements.map((v) => ({
          id: v.id,
          reference: v.reference,
          beneficiaire: v.beneficiaire,
          nom: v.nom,
          telephone: v.telephone,
          code: v.menage?.code ?? null,
          montant: v.montant,
          devise: v.devise,
          francs: v.francs,
          motif: v.motif,
          rembourseCredit: v.rembourseCredit,
          statut: v.statut,
          message: v.message,
          demandePar: v.demandePar?.nom ?? null,
          creeLe: v.creeLe,
          modifieLe: v.modifieLe,
        })),
      },
    });
  });

  app.post('/versements', voir, async (request, reply) => {
    const c = lire(corpsVersement, request.body);
    const v = await creerVersement({ ...c, demandeParId: agentDe(request).id });
    return reply.status(201).send({ data: { id: v.id, reference: v.reference, statut: v.statut, message: v.message } });
  });

  /** Redemander l'état à FlexPay (sans jamais renvoyer l'argent). */
  app.post('/versements/:id/verifier', voir, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const statut = await suivreVersement(id);
    if (!statut) throw new ErreurMetier(404, 'Versement introuvable.');
    return reply.send({ data: { id, statut } });
  });

  /** Versement incertain, vérifié chez FlexPay par la direction : elle dit s'il est parti ou non. */
  app.post('/versements/:id/cloturer', voir, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const { statut } = lire(z.object({ statut: z.enum(['VERSE', 'ECHEC']) }), request.body);
    await cloreALaMain(id, statut, agentDe(request).nom);
    return reply.send({ data: { id, statut } });
  });

  // --- fonds de l'équipe : demandes du terrain et paiements décidés par la direction ----------------

  const categorie = z.enum(['CARBURANT', 'REPARATION', 'MATERIEL', 'AVANCE_SALAIRE', 'PRIME', 'TRANSPORT', 'AUTRE']);

  app.get('/fonds', voir, async (request, reply) => {
    const { statut } = lire(z.object({ statut: z.enum(['DEMANDEE', 'ACCORDEE', 'PAYEE', 'REFUSEE', 'ANNULEE']).optional() }), request.query);
    const [elements, parStatut] = await Promise.all([
      presenterDemandes({ where: statut ? { statut } : {}, orderBy: [{ creeLe: 'desc' }], take: 100 }),
      prisma.demandeFonds.groupBy({ by: ['statut'], _count: { _all: true } }),
    ]);
    return reply.send({
      data: {
        elements,
        categories: CATEGORIES_FONDS,
        aTraiter: parStatut.find((x) => x.statut === 'DEMANDEE')?._count._all ?? 0,
        accordees: parStatut.find((x) => x.statut === 'ACCORDEE')?._count._all ?? 0,
      },
    });
  });

  /** Accorder et payer (espèces ou Mobile Money) ; le montant peut être corrigé à la décision. */
  app.post('/fonds/:id/accorder', voir, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const c = lire(
      z.object({ mode: z.enum(['ESPECES', 'MOBILE_MONEY']), montant: z.number().positive().max(100_000_000).optional(), reponse: z.string().trim().max(200).optional() }),
      request.body,
    );
    const agent = agentDe(request);
    const d = await accorderEtPayer(id, c, agent);
    await noter(agent, 'paiements', c.mode === 'ESPECES' ? 'Fonds remis en espèces' : 'Fonds envoyés (Mobile Money)', `${d.reference} · ${montantLisible(d.montant, d.devise)}`);
    return reply.send({ data: { id: d.id, statut: d.statut } });
  });

  app.post('/fonds/:id/refuser', voir, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const { reponse } = lire(z.object({ reponse: z.string().trim().min(3, 'Donnez le motif du refus.').max(200) }), request.body);
    const agent = agentDe(request);
    await refuserDemande(id, reponse, agent);
    await noter(agent, 'paiements', 'Demande de fonds refusée', reponse);
    return reply.send({ data: { id, statut: 'REFUSEE' } });
  });

  /** Paiement décidé par la direction, sans demande (prime, avance, achat…). */
  app.post('/fonds', voir, async (request, reply) => {
    const c = lire(
      z.object({
        personnelId: z.string().min(1),
        categorie,
        montant: z.number().positive().max(100_000_000),
        devise: z.enum(['CDF', 'USD']),
        motif: z.string().trim().min(3).max(300),
        mode: z.enum(['ESPECES', 'MOBILE_MONEY']),
      }),
      request.body,
    );
    const agent = agentDe(request);
    const d = await payerDirectement(c, agent);
    await noter(agent, 'paiements', 'Fonds payés à l’équipe', `${d.reference} · ${montantLisible(d.montant, d.devise)} · ${c.motif}`);
    return reply.status(201).send({ data: { id: d.id, reference: d.reference, statut: d.statut } });
  });
}
