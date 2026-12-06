import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { agentDe, exigerPoste } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { telephoneSchema } from '../../lib/telephone.js';
import { prisma } from '../../prisma.js';

const POSTES = ['ADMIN', 'SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR', 'RECOUVREMENT'] as const;

/** Les comptes de direction ne sont geres que par un administrateur. */
const DIRECTION = new Set<string>(['ADMIN', 'SUPERVISEUR']);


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
    if (DIRECTION.has(corps.poste) && agentDe(request).poste !== 'ADMIN') {
      throw new ErreurMetier(403, "Seul un administrateur peut creer un compte de direction (administrateur ou superviseur).");
    }
    try {
      const g = await prisma.personnel.create({ data: { ...corps, equipeId: corps.equipeId ?? null } });
      return reply.status(201).send({ data: { id: g.id } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ErreurMetier(409, 'Ce numéro est déjà enregistré.');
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
        })
        .partial()
        .refine((v) => Object.keys(v).length > 0, 'Rien a modifier'),
      request.body,
    );

    // On ne peut pas se couper soi-meme l'acces ni changer son propre poste.
    if (id === moi.id && (corps.actif === false || (corps.poste && corps.poste !== moi.poste))) {
      throw new ErreurMetier(409, 'Vous ne pouvez pas modifier votre propre acces.');
    }

    // Un superviseur gere le personnel de terrain ; la direction releve d'un administrateur.
    if (moi.poste !== 'ADMIN') {
      const cible = await prisma.personnel.findUnique({ where: { id }, select: { poste: true } });
      if (cible && DIRECTION.has(cible.poste)) {
        throw new ErreurMetier(403, 'Seul un administrateur peut modifier un compte de direction.');
      }
      if (corps.poste && DIRECTION.has(corps.poste)) {
        throw new ErreurMetier(403, 'Seul un administrateur peut donner un poste de direction.');
      }
    } else if (corps.poste !== undefined || corps.actif === false) {
      // Il doit toujours rester un administrateur actif.
      const cible = await prisma.personnel.findUnique({ where: { id }, select: { poste: true, actif: true } });
      const retire = cible?.poste === 'ADMIN' && cible.actif && (corps.actif === false || (corps.poste && corps.poste !== 'ADMIN'));
      if (retire && (await prisma.personnel.count({ where: { poste: 'ADMIN', actif: true, id: { not: id } } })) === 0) {
        throw new ErreurMetier(409, "Il doit rester au moins un administrateur actif.");
      }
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
