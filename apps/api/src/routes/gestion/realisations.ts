import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { exigerDroit } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { imageFacultative, videoFacultative } from '../../lib/medias.js';
import { prisma } from '../../prisma.js';

const corps = z.object({
  lieu: z.string().trim().min(2).max(160),
  date: z.coerce.date(),
  legende: z.string().trim().max(400).nullable().optional(),
  photoAvant: imageFacultative,
  photoApres: imageFacultative,
  video: videoFacultative,
  publiee: z.boolean().optional(),
});

export async function realisationsGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('site.gerer') };

  app.get('/realisations', { preHandler: exigerDroit('site.gerer', 'site.voir') }, async (_request, reply) => {
    return reply.send({ data: await prisma.realisation.findMany({ orderBy: [{ date: 'desc' }, { id: 'asc' }] }) });
  });

  app.post('/realisations', chef, async (request, reply) => {
    const r = await prisma.realisation.create({ data: lire(corps, request.body) });
    return reply.status(201).send({ data: r });
  });

  app.patch('/realisations/:id', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    try {
      const r = await prisma.realisation.update({ where: { id }, data: lire(corps.partial(), request.body) });
      return reply.send({ data: r });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        throw new ErreurMetier(404, 'Réalisation introuvable.');
      }
      throw e;
    }
  });

  app.delete('/realisations/:id', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    await prisma.realisation.deleteMany({ where: { id } });
    return reply.send({ data: { id } });
  });
}
