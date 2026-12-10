import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aDroit } from '../../lib/acces.js';
import { preparerEnvoi } from '../../lib/cloudinary.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';

/** Images du site : l'API signe l'envoi, le navigateur envoie le fichier a Cloudinary. */
export async function mediasGestion(app: FastifyInstance) {
  app.post('/medias/signature', async (request, reply) => {
    const { dossier } = lire(z.object({ dossier: z.enum(['equipe', 'realisations', 'personnel', 'actualites']) }), request.body);
    // Photos de profil : chacun la sienne, et la gestion du personnel ; les images du site : droit « site ».
    const permis = dossier === 'personnel' ? aDroit(request, 'personnel.gerer') || Boolean(request.agent) : aDroit(request, 'site.gerer');
    if (!permis) throw new ErreurMetier(403, "Votre rôle n'a pas accès à cette action.");
    const envoi = preparerEnvoi(dossier);
    if (!envoi) {
      throw new ErreurMetier(503, "L'envoi d'images n'est pas encore configuré (Cloudinary).");
    }
    return reply.send({ data: envoi });
  });
}
