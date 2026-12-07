import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerDroit } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { presenterTarif, synchroniserReferences } from '../../lib/tarifs.js';
import { prisma } from '../../prisma.js';

const corps = z.object({
  formule: z.enum(['PAR_PASSAGE', 'MENSUELLE']),
  nomFr: z.string().trim().min(2, 'Le nom du tarif').max(60),
  nomEn: z.string().trim().max(60).nullable().optional(),
  montant: z.coerce.number().positive('Le montant doit être positif').max(1_000_000_000),
  devise: z.string().trim().toUpperCase().min(3).max(6),
  actif: z.boolean().default(true),
});

/** La grille tarifaire : lecture pour les chefs, modification par la direction seulement. */
export async function tarifsGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('reglages.gerer', 'abonnes.gerer', 'tournees.gerer') };
  const direction = { preHandler: exigerDroit('reglages.gerer') };

  const lireTout = async () =>
    (await prisma.tarif.findMany({ orderBy: [{ formule: 'asc' }, { ordre: 'asc' }], include: { devise: true } })).map(presenterTarif);

  async function exigerDevise(code: string) {
    const d = await prisma.devise.findUnique({ where: { code } });
    if (!d || !d.active) throw new ErreurMetier(400, `La devise ${code} n’est pas dans la liste des devises actives.`);
  }

  app.get('/tarifs', chef, async (_r, reply) => reply.send({ data: await lireTout() }));

  app.post('/tarifs', direction, async (request, reply) => {
    const c = lire(corps, request.body);
    await exigerDevise(c.devise);
    const dernier = await prisma.tarif.findFirst({ where: { formule: c.formule }, orderBy: { ordre: 'desc' } });
    const premier = (await prisma.tarif.count({ where: { formule: c.formule } })) === 0;
    await prisma.$transaction(async (tx) => {
      await tx.tarif.create({
        data: { formule: c.formule, nomFr: c.nomFr, nomEn: c.nomEn || null, montant: c.montant, deviseCode: c.devise, actif: c.actif, ordre: (dernier?.ordre ?? -1) + 1, reference: premier },
      });
      await synchroniserReferences(tx);
    });
    return reply.status(201).send({ data: await lireTout() });
  });

  app.patch<{ Params: { id: string } }>('/tarifs/:id', direction, async (request, reply) => {
    const t = await prisma.tarif.findUnique({ where: { id: request.params.id } });
    if (!t) throw new ErreurMetier(404, 'Tarif introuvable.');
    const c = lire(corps.partial(), request.body);
    if (c.devise) await exigerDevise(c.devise);
    if (t.reference && c.actif === false) throw new ErreurMetier(409, 'Le tarif de référence ne peut pas être masqué : choisissez-en un autre d’abord.');
    if (t.reference && c.formule && c.formule !== t.formule) throw new ErreurMetier(409, 'Le tarif de référence ne change pas de formule.');
    await prisma.$transaction(async (tx) => {
      await tx.tarif.update({
        where: { id: t.id },
        data: {
          ...(c.formule ? { formule: c.formule } : {}),
          ...(c.nomFr ? { nomFr: c.nomFr } : {}),
          ...(c.nomEn !== undefined ? { nomEn: c.nomEn || null } : {}),
          ...(c.montant !== undefined ? { montant: c.montant } : {}),
          ...(c.devise ? { deviseCode: c.devise } : {}),
          ...(c.actif !== undefined ? { actif: c.actif } : {}),
        },
      });
      await synchroniserReferences(tx);
    });
    return reply.send({ data: await lireTout() });
  });

  /** Ce tarif devient la référence de sa formule : son prix s'applique aux abonnés de l'application. */
  app.post<{ Params: { id: string } }>('/tarifs/:id/reference', direction, async (request, reply) => {
    const t = await prisma.tarif.findUnique({ where: { id: request.params.id } });
    if (!t) throw new ErreurMetier(404, 'Tarif introuvable.');
    if (!t.actif) throw new ErreurMetier(409, 'Affichez ce tarif avant d’en faire la référence.');
    await prisma.$transaction(async (tx) => {
      await tx.tarif.updateMany({ where: { formule: t.formule, reference: true }, data: { reference: false } });
      await tx.tarif.update({ where: { id: t.id }, data: { reference: true } });
      await synchroniserReferences(tx);
    });
    return reply.send({ data: await lireTout() });
  });

  /** Monter ou descendre une ligne dans sa formule. */
  app.post<{ Params: { id: string } }>('/tarifs/:id/deplacer', direction, async (request, reply) => {
    const { sens } = lire(z.object({ sens: z.enum(['haut', 'bas']) }), request.body);
    const t = await prisma.tarif.findUnique({ where: { id: request.params.id } });
    if (!t) throw new ErreurMetier(404, 'Tarif introuvable.');
    const liste = await prisma.tarif.findMany({ where: { formule: t.formule }, orderBy: { ordre: 'asc' } });
    const i = liste.findIndex((x) => x.id === t.id);
    const j = sens === 'haut' ? i - 1 : i + 1;
    if (j >= 0 && j < liste.length) {
      [liste[i], liste[j]] = [liste[j]!, liste[i]!];
      await prisma.$transaction(liste.map((x, ordre) => prisma.tarif.update({ where: { id: x.id }, data: { ordre } })));
    }
    return reply.send({ data: await lireTout() });
  });

  app.delete<{ Params: { id: string } }>('/tarifs/:id', direction, async (request, reply) => {
    const t = await prisma.tarif.findUnique({ where: { id: request.params.id } });
    if (!t) throw new ErreurMetier(404, 'Tarif introuvable.');
    if (t.reference) throw new ErreurMetier(409, 'Le tarif de référence ne peut pas être supprimé : choisissez-en un autre d’abord.');
    await prisma.tarif.delete({ where: { id: t.id } });
    return reply.send({ data: await lireTout() });
  });
}
