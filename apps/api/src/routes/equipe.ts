import type { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';

/**
 * Equipe affichee sur le site public (section « Notre equipe »).
 * Seules les personnes que le superviseur a choisi de publier sont renvoyees, et seulement
 * leur presentation : jamais le telephone ni le poste interne.
 */
export async function equipeRoutes(app: FastifyInstance) {
  app.get('/equipe', async (_request, reply) => {
    const gens = await prisma.personnel.findMany({
      where: { surLeSite: true, actif: true, fonctionFr: { not: null } },
      orderBy: [{ ordreSite: 'asc' }, { nom: 'asc' }],
      select: {
        id: true,
        nom: true,
        fonctionFr: true,
        fonctionEn: true,
        presentationFr: true,
        presentationEn: true,
        photo: true,
      },
    });

    reply.header('cache-control', 'public, max-age=60');
    return reply.send({
      data: gens.map((g) => ({
        id: g.id,
        nom: g.nom,
        fonction: { fr: g.fonctionFr ?? '', en: g.fonctionEn ?? g.fonctionFr ?? '' },
        presentation: g.presentationFr || g.presentationEn
          ? { fr: g.presentationFr ?? g.presentationEn ?? '', en: g.presentationEn ?? g.presentationFr ?? '' }
          : null,
        photo: g.photo,
      })),
    });
  });
}
