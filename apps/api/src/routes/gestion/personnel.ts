import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { agentDe, exigerPoste } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { telephoneSchema } from '../../lib/telephone.js';
import { prisma } from '../../prisma.js';

const POSTES = ['SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR', 'RECOUVREMENT'] as const;

/** Une photo est un fichier du site (/photos/...) ou une adresse https : rien d'autre. */
const photoSchema = z
  .string()
  .trim()
  .max(300)
  .regex(/^(\/photos\/[\w./-]+|https:\/\/\S+)$/, 'Photo : un chemin /photos/... ou une adresse https')
  .nullable();

const texteOptionnel = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable();

export async function personnelGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerPoste('SUPERVISEUR') };

  app.get('/personnel', chef, async (_request, reply) => {
    const gens = await prisma.personnel.findMany({
      orderBy: [{ actif: 'desc' }, { nom: 'asc' }],
      include: { equipe: { select: { id: true, nom: true } } },
    });
    return reply.send({
      data: gens.map((g) => ({
        id: g.id,
        nom: g.nom,
        telephone: g.telephone,
        poste: g.poste,
        actif: g.actif,
        equipe: g.equipe,
        surLeSite: g.surLeSite,
        ordreSite: g.ordreSite,
        fonctionFr: g.fonctionFr,
        fonctionEn: g.fonctionEn,
        presentationFr: g.presentationFr,
        presentationEn: g.presentationEn,
        photo: g.photo,
      })),
    });
  });

  app.post('/personnel', chef, async (request, reply) => {
    const corps = lire(
      z.object({
        nom: z.string().trim().min(2).max(120),
        telephone: telephoneSchema,
        poste: z.enum(POSTES),
        equipeId: z.string().min(1).nullable().optional(),
      }),
      request.body,
    );
    try {
      const g = await prisma.personnel.create({ data: { ...corps, equipeId: corps.equipeId ?? null } });
      return reply.status(201).send({ data: { id: g.id } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ErreurMetier(409, 'Ce numero est deja enregistre.');
      }
      throw e;
    }
  });

  app.patch('/personnel/:id', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const moi = agentDe(request);
    const corps = lire(
      z
        .object({
          nom: z.string().trim().min(2).max(120),
          poste: z.enum(POSTES),
          actif: z.boolean(),
          equipeId: z.string().min(1).nullable(),
          surLeSite: z.boolean(),
          ordreSite: z.number().int().min(0).max(999),
          fonctionFr: texteOptionnel(120),
          fonctionEn: texteOptionnel(120),
          presentationFr: texteOptionnel(400),
          presentationEn: texteOptionnel(400),
          photo: photoSchema.transform((v) => v || null),
        })
        .partial()
        .refine((v) => Object.keys(v).length > 0, 'Rien a modifier'),
      request.body,
    );

    if (corps.surLeSite === true) {
      const actuel = await prisma.personnel.findUnique({ where: { id }, select: { fonctionFr: true } });
      const fonction = corps.fonctionFr !== undefined ? corps.fonctionFr : actuel?.fonctionFr;
      if (!fonction) throw new ErreurMetier(422, 'Indiquez la fonction avant de publier sur le site.');
    }

    // On ne peut pas se couper soi-meme l'acces : il faut toujours un superviseur.
    if (id === moi.id && (corps.actif === false || (corps.poste && corps.poste !== 'SUPERVISEUR'))) {
      throw new ErreurMetier(409, 'Vous ne pouvez pas retirer votre propre acces.');
    }
    try {
      await prisma.personnel.update({ where: { id }, data: corps });
      return reply.send({ data: { id } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        throw new ErreurMetier(404, 'Membre introuvable');
      }
      throw e;
    }
  });
}
