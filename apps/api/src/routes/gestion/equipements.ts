import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerDroit } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';
import { agentDe } from '../../lib/acces.js';
import { prochaineReference } from '../../lib/references.js';

const type = z.object({
  nom: z.string().trim().min(2).max(40),
  categorie: z.enum(['EPI', 'OUTIL', 'TENUE', 'FOURNITURE']),
  quantiteTotale: z.coerce.number().int().min(0).max(100000),
  /** Prix de vente unitaire, dans sa devise (CDF, USD…) : pour les fournitures vendues aux abonnés. */
  prix: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  prixDevise: z.string().trim().toUpperCase().length(3).optional(),
});

/**
 * Equipements : combien BENIME en possede, et a qui chaque piece a ete remise.
 * Perdu ou abime, un equipement sort du stock ; rendu, il y retourne.
 */
export async function equipementsGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('parc.gerer') };

  async function etat() {
    const [types, ouvertes, ventes] = await Promise.all([
      prisma.typeEquipement.findMany({ orderBy: { nom: 'asc' } }),
      prisma.dotation.findMany({
        where: { renduLe: null },
        orderBy: { remisLe: 'desc' },
        include: { type: { select: { nom: true, categorie: true } }, personnel: { select: { id: true, nom: true, poste: true, role: { select: { nom: true } } } } },
      }),
      prisma.vente.findMany({
        orderBy: { creeLe: 'desc' },
        take: 30,
        include: {
          type: { select: { nom: true } },
          menage: { select: { id: true, code: true, nom: true } },
          agent: { select: { nom: true } },
          paiement: { select: { reference: true, montantDevise: true, deviseCode: true } },
        },
      }),
    ]);
    const parType = new Map<string, number>();
    for (const d of ouvertes) parType.set(d.typeId, (parType.get(d.typeId) ?? 0) + d.quantite);
    return {
      types: types.map((t) => {
        const enDotation = parType.get(t.id) ?? 0;
        return { id: t.id, nom: t.nom, categorie: t.categorie, prix: t.prix, prixDevise: t.prixDevise, quantiteTotale: t.quantiteTotale, enDotation, disponible: t.quantiteTotale - enDotation };
      }),
      dotations: ouvertes.map((d) => ({
        id: d.id,
        type: d.type.nom,
        categorie: d.type.categorie,
        personne: d.personnel,
        quantite: d.quantite,
        remisLe: d.remisLe,
        confirmeLe: d.confirmeLe,
        note: d.note,
      })),
      ventes: ventes.map((v) => ({
        id: v.id,
        type: v.type.nom,
        menage: v.menage,
        quantite: v.quantite,
        prixUnitaire: v.prixUnitaire,
        prixDevise: v.prixDevise,
        montant: v.montant,
        reglement: v.reglement,
        paiement: v.paiement,
        agent: v.agent.nom,
        creeLe: v.creeLe,
      })),
    };
  }

  app.get('/equipements', chef, async (_request, reply) => reply.send({ data: await etat() }));

  /** La devise du prix doit être une devise active ; le prix est arrondi à ses décimales. */
  async function prixValide<T extends { prix?: number | null; prixDevise?: string }>(corps: T): Promise<T> {
    if (corps.prixDevise === undefined) return corps;
    const devise = await prisma.devise.findUnique({ where: { code: corps.prixDevise } });
    if (!devise || !devise.active) throw new ErreurMetier(400, `La devise ${corps.prixDevise} n’est pas dans la liste des devises actives.`);
    const facteur = 10 ** devise.decimales;
    return { ...corps, prix: corps.prix == null ? corps.prix : Math.round(corps.prix * facteur) / facteur };
  }

  app.post('/equipements/types', chef, async (request, reply) => {
    const corps = await prixValide(lire(type, request.body));
    if (await prisma.typeEquipement.findUnique({ where: { nom: corps.nom } })) {
      throw new ErreurMetier(409, `« ${corps.nom} » existe déjà.`);
    }
    await prisma.typeEquipement.create({ data: corps });
    return reply.status(201).send({ data: await etat() });
  });

  app.patch<{ Params: { id: string } }>('/equipements/types/:id', chef, async (request, reply) => {
    const corps = await prixValide(lire(type.partial(), request.body));
    const t = await prisma.typeEquipement.findUnique({ where: { id: request.params.id } });
    if (!t) throw new ErreurMetier(404, 'Équipement introuvable.');
    if (corps.quantiteTotale !== undefined) {
      const remis = await prisma.dotation.aggregate({ _sum: { quantite: true }, where: { typeId: t.id, renduLe: null } });
      if (corps.quantiteTotale < (remis._sum.quantite ?? 0)) {
        throw new ErreurMetier(409, `${remis._sum.quantite} pièces sont remises à des personnes : le total ne peut pas être plus bas.`);
      }
    }
    if (corps.nom && corps.nom !== t.nom && (await prisma.typeEquipement.findUnique({ where: { nom: corps.nom } }))) {
      throw new ErreurMetier(409, `« ${corps.nom} » existe déjà.`);
    }
    await prisma.typeEquipement.update({ where: { id: t.id }, data: corps });
    return reply.send({ data: await etat() });
  });

  app.delete<{ Params: { id: string } }>('/equipements/types/:id', chef, async (request, reply) => {
    const t = await prisma.typeEquipement.findUnique({ where: { id: request.params.id }, include: { _count: { select: { dotations: true } } } });
    if (!t) throw new ErreurMetier(404, 'Équipement introuvable.');
    if (t._count.dotations > 0) throw new ErreurMetier(409, 'Cet équipement a déjà été remis : mettez son total à 0 pour garder l’historique.');
    await prisma.typeEquipement.delete({ where: { id: t.id } });
    return reply.send({ data: await etat() });
  });

  /** Remet des pieces a une personne, dans la limite de ce qui est disponible. */
  app.post('/equipements/dotations', chef, async (request, reply) => {
    const corps = lire(
      z.object({
        typeId: z.string().min(1),
        personnelId: z.string().min(1),
        quantite: z.coerce.number().int().min(1).max(100).default(1),
        note: z.string().trim().max(200).optional(),
      }),
      request.body,
    );
    await prisma.$transaction(async (tx) => {
      const t = await tx.typeEquipement.findUnique({ where: { id: corps.typeId } });
      if (!t) throw new ErreurMetier(404, 'Équipement introuvable.');
      const p = await tx.personnel.findFirst({ where: { id: corps.personnelId, actif: true } });
      if (!p) throw new ErreurMetier(404, 'Personne introuvable ou inactive.');
      const remis = await tx.dotation.aggregate({ _sum: { quantite: true }, where: { typeId: t.id, renduLe: null } });
      const dispo = t.quantiteTotale - (remis._sum.quantite ?? 0);
      if (corps.quantite > dispo) throw new ErreurMetier(409, `Il ne reste que ${dispo} « ${t.nom} » disponible${dispo > 1 ? 's' : ''}.`);
      await tx.dotation.create({ data: { typeId: t.id, personnelId: p.id, quantite: corps.quantite, note: corps.note || null } });
    });
    return reply.status(201).send({ data: await etat() });
  });

  /** Rendu : retourne en stock. Perdu ou abime : sort du stock. */
  app.post<{ Params: { id: string } }>('/equipements/dotations/:id/cloturer', chef, async (request, reply) => {
    const { issue, note } = lire(z.object({ issue: z.enum(['RENDU', 'PERDU', 'ABIME']), note: z.string().trim().max(200).optional() }), request.body);
    await prisma.$transaction(async (tx) => {
      const d = await tx.dotation.findUnique({ where: { id: request.params.id } });
      if (!d) throw new ErreurMetier(404, 'Remise introuvable.');
      if (d.renduLe) throw new ErreurMetier(409, 'Cette remise est déjà clôturée.');
      await tx.dotation.update({ where: { id: d.id }, data: { renduLe: new Date(), issue, note: note || d.note } });
      if (issue !== 'RENDU') await tx.typeEquipement.update({ where: { id: d.typeId }, data: { quantiteTotale: { decrement: d.quantite } } });
    });
    return reply.send({ data: await etat() });
  });

  /**
   * Fournitures vendues à un abonné (sachets poubelle…) : elles sortent du stock.
   * Payées sur place, un paiement « fournitures » est enregistré (il ne crédite pas le compte) ;
   * sinon le montant est prélevé sur le crédit de l'abonné.
   */
  app.post('/equipements/ventes', { preHandler: exigerDroit('parc.gerer', 'paiements.encaisser') }, async (request, reply) => {
    const corps = lire(
      z.object({
        typeId: z.string().min(1),
        menageCode: z.string().trim().min(2).max(20),
        quantite: z.coerce.number().int().min(1).max(1000),
        reglement: z.enum(['ESPECES', 'CREDIT']),
        devise: z.string().trim().toUpperCase().length(3).default('CDF'),
      }),
      request.body,
    );
    const agent = agentDe(request);
    await prisma.$transaction(async (tx) => {
      const t = await tx.typeEquipement.findUnique({ where: { id: corps.typeId } });
      if (!t) throw new ErreurMetier(404, 'Fourniture introuvable.');
      if (t.categorie !== 'FOURNITURE') throw new ErreurMetier(409, 'Seules les fournitures (catégorie « Fournitures ») se vendent aux abonnés.');
      if (!t.prix) throw new ErreurMetier(409, `Indiquez d’abord le prix de vente de « ${t.nom} ».`);
      const menage = await tx.menage.findUnique({ where: { code: corps.menageCode.toUpperCase() } });
      if (!menage) throw new ErreurMetier(404, 'Abonné introuvable. Vérifiez le numéro.');
      const remis = await tx.dotation.aggregate({ _sum: { quantite: true }, where: { typeId: t.id, renduLe: null } });
      const dispo = t.quantiteTotale - (remis._sum.quantite ?? 0);
      if (corps.quantite > dispo) throw new ErreurMetier(409, `Il ne reste que ${dispo} « ${t.nom} » en stock.`);
      // Le prix est dans sa devise (CDF ou USD…) : on compte en francs au taux du jour.
      const devisePrix = await tx.devise.findUnique({ where: { code: t.prixDevise } });
      if (!devisePrix) throw new ErreurMetier(409, `La devise ${t.prixDevise} du prix de « ${t.nom} » n’existe plus.`);
      const montantDevisePrix = Math.round(t.prix * corps.quantite * 100) / 100;
      const montant = devisePrix.code === 'CDF' ? Math.round(montantDevisePrix) : Math.round(montantDevisePrix * devisePrix.taux);

      let paiementId: string | null = null;
      if (corps.reglement === 'CREDIT') {
        // Prélèvement conditionnel : jamais de crédit négatif, même avec deux ventes en même temps.
        const pris = await tx.menage.updateMany({ where: { id: menage.id, credit: { gte: montant } }, data: { credit: { decrement: montant } } });
        if (pris.count === 0) {
          throw new ErreurMetier(409, `Crédit insuffisant : ${menage.credit.toLocaleString('fr-FR')} FC pour ${montant.toLocaleString('fr-FR')} FC à payer.`);
        }
      } else {
        const devise = await tx.devise.findUnique({ where: { code: corps.devise } });
        if (!devise || !devise.active) throw new ErreurMetier(400, `La devise ${corps.devise} n’est pas dans la liste des devises actives.`);
        // Payé dans la devise du prix : le montant exact ; sinon converti au taux du jour.
        const enDevise = devise.code === devisePrix.code ? montantDevisePrix : devise.code === 'CDF' ? montant : Math.round((montant / devise.taux) * 100) / 100;
        const p = await tx.paiement.create({
          data: {
            reference: await prochaineReference(tx, 'PM'),
            menageId: menage.id,
            montant,
            montantDevise: enDevise,
            deviseCode: devise.code,
            mode: 'CASH',
            objet: 'FOURNITURE',
            statut: 'RECU',
            agentId: agent.id,
          },
        });
        paiementId = p.id;
      }
      await tx.typeEquipement.update({ where: { id: t.id }, data: { quantiteTotale: { decrement: corps.quantite } } });
      await tx.vente.create({
        data: { typeId: t.id, menageId: menage.id, quantite: corps.quantite, prixUnitaire: t.prix, prixDevise: t.prixDevise, montant, reglement: corps.reglement, paiementId, agentId: agent.id },
      });
    });
    return reply.status(201).send({ data: await etat() });
  });
}
