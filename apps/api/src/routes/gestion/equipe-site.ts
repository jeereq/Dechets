import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { exigerPoste } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';

/** Une photo est un fichier du site (/photos/...) ou une adresse https : rien d'autre. */
const photo = z
  .string()
  .trim()
  .max(300)
  .regex(/^(\/photos\/[\w./-]+|https:\/\/\S+)$/, 'Photo : un chemin /photos/... ou une adresse https');

/** Champ facultatif : une chaine vide efface la valeur. */
const facultatif = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const corps = z.object({
  nom: z.string().trim().min(2).max(120),
  fonctionFr: z.string().trim().min(2).max(120),
  fonctionEn: facultatif(120),
  presentationFr: facultatif(400),
  presentationEn: facultatif(400),
  photo: photo.or(z.literal('').transform(() => null)).nullable().optional(),
  ordre: z.number().int().min(0).max(999).optional(),
  visible: z.boolean().optional(),
});

/** Equipe presentee sur le site public : une liste a part, sans lien avec le personnel de terrain. */
export async function equipeSiteGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerPoste('SUPERVISEUR') };

  app.get('/equipe-site', chef, async (_request, reply) => {
    const membres = await prisma.membreSite.findMany({ orderBy: [{ ordre: 'asc' }, { creeLe: 'asc' }] });
    return reply.send({ data: membres });
  });

  app.post('/equipe-site', chef, async (request, reply) => {
    const donnees = lire(corps, request.body);
    const dernier = await prisma.membreSite.aggregate({ _max: { ordre: true } });
    const membre = await prisma.membreSite.create({
      data: { ...donnees, ordre: donnees.ordre ?? (dernier._max.ordre ?? 0) + 1 },
    });
    return reply.status(201).send({ data: membre });
  });

  app.patch('/equipe-site/:id', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const donnees = lire(
      corps.partial().refine((v) => Object.keys(v).length > 0, 'Rien a modifier'),
      request.body,
    );
    try {
      const membre = await prisma.membreSite.update({ where: { id }, data: donnees });
      return reply.send({ data: membre });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        throw new ErreurMetier(404, 'Membre introuvable');
      }
      throw e;
    }
  });

  app.delete('/equipe-site/:id', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    await prisma.membreSite.deleteMany({ where: { id } });
    return reply.send({ data: { id } });
  });
}
