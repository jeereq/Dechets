import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { exigerDroit } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';

/** Natures des déchets collectés : la direction définit la liste que les équipes cochent à chaque collecte. */
const corps = z.object({
  nomFr: z.string().trim().min(2).max(60),
  nomEn: z.string().trim().max(60).nullable().optional(),
  descriptionFr: z.string().trim().max(200).nullable().optional(),
  descriptionEn: z.string().trim().max(200).nullable().optional(),
  actif: z.boolean().optional(),
});
const vide = (v: string | null | undefined) => (v ? v : null);

export async function naturesGestion(app: FastifyInstance) {
  const liste = async () => {
    const [natures, usages] = await Promise.all([
      prisma.natureDechet.findMany({ orderBy: [{ ordre: 'asc' }, { nomFr: 'asc' }] }),
      prisma.$queryRaw<Array<{ id: string; n: bigint }>>`SELECT unnest("natures") AS id, COUNT(*) AS n FROM "Passage" GROUP BY 1`,
    ]);
    const parId = new Map(usages.map((u) => [u.id, Number(u.n)]));
    return natures.map((n) => ({ ...n, passages: parId.get(n.id) ?? 0 }));
  };

  // Tout le personnel du back-office peut lire la liste (affichage des passages) ; seule la direction la change.
  app.get('/natures', async (_request, reply) => reply.send({ data: await liste() }));

  const gerer = { preHandler: exigerDroit('reglages.gerer') };
  const doublon = (e: unknown) => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ErreurMetier(409, 'Une nature porte déjà ce nom.');
    throw e;
  };

  app.post('/natures', gerer, async (request, reply) => {
    const c = lire(corps, request.body);
    const dernier = await prisma.natureDechet.aggregate({ _max: { ordre: true } });
    await prisma.natureDechet
      .create({ data: { nomFr: c.nomFr, nomEn: vide(c.nomEn), descriptionFr: vide(c.descriptionFr), descriptionEn: vide(c.descriptionEn), actif: c.actif ?? true, ordre: (dernier._max.ordre ?? 0) + 1 } })
      .catch(doublon);
    return reply.status(201).send({ data: await liste() });
  });

  app.patch('/natures/:id', gerer, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const c = lire(corps.partial(), request.body);
    const existe = await prisma.natureDechet.findUnique({ where: { id } });
    if (!existe) throw new ErreurMetier(404, 'Nature introuvable.');
    await prisma.natureDechet
      .update({
        where: { id },
        data: {
          ...(c.nomFr !== undefined ? { nomFr: c.nomFr } : {}),
          ...(c.nomEn !== undefined ? { nomEn: vide(c.nomEn) } : {}),
          ...(c.descriptionFr !== undefined ? { descriptionFr: vide(c.descriptionFr) } : {}),
          ...(c.descriptionEn !== undefined ? { descriptionEn: vide(c.descriptionEn) } : {}),
          ...(c.actif !== undefined ? { actif: c.actif } : {}),
        },
      })
      .catch(doublon);
    return reply.send({ data: await liste() });
  });

  /** Monter ou descendre une nature dans la liste. */
  app.post('/natures/:id/deplacer', gerer, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const { sens } = lire(z.object({ sens: z.enum(['haut', 'bas']) }), request.body);
    const toutes = await prisma.natureDechet.findMany({ orderBy: [{ ordre: 'asc' }, { nomFr: 'asc' }], select: { id: true } });
    const i = toutes.findIndex((n) => n.id === id);
    if (i < 0) throw new ErreurMetier(404, 'Nature introuvable.');
    const j = sens === 'haut' ? i - 1 : i + 1;
    if (j >= 0 && j < toutes.length) [toutes[i], toutes[j]] = [toutes[j]!, toutes[i]!];
    await prisma.$transaction(toutes.map((n, k) => prisma.natureDechet.update({ where: { id: n.id }, data: { ordre: k + 1 } })));
    return reply.send({ data: await liste() });
  });

  /** Supprimer : seulement une nature jamais utilisée ; sinon on la masque (les passages gardent leur historique). */
  app.delete('/natures/:id', gerer, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const utilisee = await prisma.passage.count({ where: { natures: { has: id } } });
    if (utilisee > 0) throw new ErreurMetier(409, `Cette nature figure sur ${utilisee} passage(s) : masquez-la plutôt que de la supprimer.`);
    await prisma.natureDechet.delete({ where: { id } }).catch(() => {
      throw new ErreurMetier(404, 'Nature introuvable.');
    });
    return reply.send({ data: await liste() });
  });
}
