import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerPoste } from '../../lib/acces.js';
import { preparerEnvoi } from '../../lib/cloudinary.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';

/** Images du site : l'API signe l'envoi, le navigateur envoie le fichier a Cloudinary. */
export async function mediasGestion(app: FastifyInstance) {
  app.post('/medias/signature', { preHandler: exigerPoste('SUPERVISEUR') }, async (request, reply) => {
    const { dossier } = lire(z.object({ dossier: z.enum(['equipe', 'realisations']) }), request.body);
    const envoi = preparerEnvoi(dossier);
    if (!envoi) {
      throw new ErreurMetier(503, "L'envoi d'images n'est pas encore configure (Cloudinary).");
    }
    return reply.send({ data: envoi });
  });
}
