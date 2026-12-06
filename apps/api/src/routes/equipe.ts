import type { FastifyInstance } from 'fastify';
import { prisma } from '../prisma.js';

/**
 * Equipe affichee sur le site public (section « Notre equipe »). C'est une liste a part, geree
 * dans le back-office (Equipe du site), distincte du personnel de terrain : aucune donnee
 * du personnel (telephone, poste, acces) n'y figure.
 */
export async function equipeRoutes(app: FastifyInstance) {
  app.get('/equipe', async (_request, reply) => {
    const gens = await prisma.membreSite.findMany({
      where: { visible: true },
      orderBy: [{ ordre: 'asc' }, { creeLe: 'asc' }],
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
        fonction: { fr: g.fonctionFr, en: g.fonctionEn ?? g.fonctionFr },
        presentation: g.presentationFr || g.presentationEn
          ? { fr: g.presentationFr ?? g.presentationEn ?? '', en: g.presentationEn ?? g.presentationFr ?? '' }
          : null,
        photo: g.photo,
      })),
    });
  });
}
