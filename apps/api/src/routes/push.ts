import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { env } from '../env.js';
import { ErreurMetier, lire } from '../lib/erreurs.js';
import { exiger, sessionDe } from '../lib/session.js';
import { prisma } from '../prisma.js';
import { CLE_CANAL, canauxActifs } from '../lib/canaux.js';
import { envoyerPush, pushConfigure } from '../services/push.js';

const corpsAbonnement = z.object({
  endpoint: z.string().url().max(1000).startsWith('https://'),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
  appareil: z.string().trim().max(120).optional(),
});

/** À qui appartient l'appareil : l'abonné ou la personne du personnel connectée. */
function proprietaire(request: FastifyRequest) {
  const s = sessionDe(request);
  if (!s.id) throw new ErreurMetier(401, 'Connectez-vous pour continuer.');
  // En « en tant que », le téléphone est celui de l'administrateur : on ne l'inscrit pas pour un autre.
  if (s.ori || s.rv) throw new ErreurMetier(409, 'Pendant une connexion « en tant que », les notifications ne s’activent pas.');
  return s.typ === 'MENAGE' ? { menageId: s.id } : { personnelId: s.id };
}

/**
 * Notifications push : la clé publique pour s'abonner, l'inscription d'un téléphone, et un essai.
 * Le téléphone n'est relié qu'à une personne à la fois (le dernier compte connecté).
 */
export async function pushRoutes(app: FastifyInstance) {
  app.get('/push/cle', async (_request, reply) => {
    const coupe = await prisma.reglage.findUnique({ where: { cle: CLE_CANAL.PUSH } });
    const actifs = await canauxActifs();
    return reply.send({
      data: {
        cle: env.VAPID_PUBLIC_KEY ?? null,
        active: coupe?.valeur !== 'false',
        configure: pushConfigure(),
        // Le push sert-il vraiment à ce public ? Sinon l'écran ne propose pas de l'activer.
        abonnes: actifs.abonnes.includes('PUSH'),
        equipes: actifs.equipes.includes('PUSH'),
      },
    });
  });

  /** Les canaux ouverts par la direction pour chaque public : les écrans n'affichent que ceux-là. */
  app.get('/canaux', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    return reply.send({ data: await canauxActifs() });
  });

  const connecte = { preHandler: exiger('MENAGE', 'PERSONNEL') };

  app.get('/push/appareils', connecte, async (request, reply) => {
    const s = sessionDe(request);
    const nombre = await prisma.abonnementPush.count({ where: s.typ === 'MENAGE' ? { menageId: s.id } : { personnelId: s.id } });
    return reply.send({ data: { nombre } });
  });

  app.post('/push/appareils', connecte, async (request, reply) => {
    const c = lire(corpsAbonnement, request.body);
    const coupe = await prisma.reglage.findUnique({ where: { cle: CLE_CANAL.PUSH } });
    if (coupe?.valeur === 'false') throw new ErreurMetier(409, 'Les notifications sont coupées pour tous par la direction.');
    const qui = proprietaire(request);
    const data = { p256dh: c.keys.p256dh, auth: c.keys.auth, appareil: c.appareil ?? null, menageId: null, personnelId: null, ...qui, vuLe: new Date() };
    await prisma.abonnementPush.upsert({ where: { endpoint: c.endpoint }, update: data, create: { endpoint: c.endpoint, ...data } });
    return reply.status(201).send({ data: { active: true } });
  });

  app.delete('/push/appareils', connecte, async (request, reply) => {
    const { endpoint } = lire(z.object({ endpoint: z.string().min(10).max(1000) }), request.body);
    const s = sessionDe(request);
    await prisma.abonnementPush.deleteMany({ where: { endpoint, ...(s.typ === 'MENAGE' ? { menageId: s.id } : { personnelId: s.id }) } });
    return reply.send({ data: { active: false } });
  });

  /** Une notification d'essai sur ses propres téléphones. */
  app.post('/push/essai', connecte, async (request, reply) => {
    const qui = proprietaire(request);
    const s = sessionDe(request);
    const enAnglais = s.typ === 'MENAGE' && (await prisma.menage.findUnique({ where: { id: s.id }, select: { langue: true } }))?.langue === 'EN';
    const r = await envoyerPush(qui, {
      titre: s.typ === 'MENAGE' ? 'BENIME' : 'BENIME Terrain',
      texte: enAnglais ? 'Notifications are on. You will be told here about your pickups and payments.' : 'Les notifications sont activées. Vous serez prévenu ici.',
      url: s.typ === 'MENAGE' ? `/${enAnglais ? 'en' : 'fr'}/espace` : '/fr/terrain',
    });
    if (!r.envoye) throw new ErreurMetier(409, 'Aucun téléphone n’a reçu la notification. Réactivez les notifications.');
    return reply.send({ data: { envoye: true } });
  });
}
