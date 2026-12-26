import type { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';

/**
 * Avant/apres affiches sur le site public (page « Nos réalisations »). Seules les realisations
 * publiees depuis le back-office et qui ont leurs deux photos sortent d'ici : sans elles,
 * le site masque la section.
 */
export async function realisationsRoutes(app: FastifyInstance) {
  app.get('/realisations', async (_request, reply) => {
    const lignes = await prisma.realisation.findMany({
      where: { publiee: true, photoAvant: { not: null }, photoApres: { not: null } },
      orderBy: { date: 'desc' },
      take: 24,
      select: { id: true, lieu: true, date: true, legende: true, photoAvant: true, photoApres: true, video: true },
    });

    reply.header('cache-control', 'public, max-age=60');
    return reply.send({
      data: lignes.map((r) => ({
        id: r.id,
        lieu: r.lieu,
        date: r.date.toISOString(),
        legende: r.legende,
        photoAvant: r.photoAvant as string,
        photoApres: r.photoApres as string,
        video: r.video,
      })),
    });
  });
}
