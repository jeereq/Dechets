import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerPoste } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';

const type = z.object({
  nom: z.string().trim().min(2).max(40),
  categorie: z.enum(['EPI', 'OUTIL']),
  quantiteTotale: z.coerce.number().int().min(0).max(100000),
});

/**
 * Equipements : combien BENIME en possede, et a qui chaque piece a ete remise.
 * Perdu ou abime, un equipement sort du stock ; rendu, il y retourne.
 */
export async function equipementsGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerPoste('SUPERVISEUR') };

  async function etat() {
    const [types, ouvertes] = await Promise.all([
      prisma.typeEquipement.findMany({ orderBy: { nom: 'asc' } }),
      prisma.dotation.findMany({
        where: { renduLe: null },
        orderBy: { remisLe: 'desc' },
        include: { type: { select: { nom: true, categorie: true } }, personnel: { select: { id: true, nom: true, poste: true } } },
      }),
    ]);
    const parType = new Map<string, number>();
    for (const d of ouvertes) parType.set(d.typeId, (parType.get(d.typeId) ?? 0) + d.quantite);
    return {
      types: types.map((t) => {
        const enDotation = parType.get(t.id) ?? 0;
        return { id: t.id, nom: t.nom, categorie: t.categorie, quantiteTotale: t.quantiteTotale, enDotation, disponible: t.quantiteTotale - enDotation };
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
    };
  }

  app.get('/equipements', chef, async (_request, reply) => reply.send({ data: await etat() }));

  app.post('/equipements/types', chef, async (request, reply) => {
    const corps = lire(type, request.body);
    if (await prisma.typeEquipement.findUnique({ where: { nom: corps.nom } })) {
      throw new ErreurMetier(409, `« ${corps.nom} » existe déjà.`);
    }
    await prisma.typeEquipement.create({ data: corps });
    return reply.status(201).send({ data: await etat() });
  });

  app.patch<{ Params: { id: string } }>('/equipements/types/:id', chef, async (request, reply) => {
    const corps = lire(type.partial(), request.body);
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
}
