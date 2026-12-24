import { emailFacultatif } from '../../lib/email.js';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { Droit } from '@benime/shared';
import type { Poste } from '@prisma/client';
import { agentDe, exigerDroit } from '../../lib/acces.js';
import { imageFacultative } from '../../lib/medias.js';
import { DIRECTION, roleDuCode } from '../../lib/roles.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { telephoneSchema } from '../../lib/telephone.js';
import { prisma } from '../../prisma.js';

const POSTES = ['ADMIN', 'SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR', 'RECOUVREMENT', 'BUREAU'] as const;

/**
 * Le rôle demandé : `roleId`, ou à défaut le rôle de départ d'un `poste` (ancienne forme, gardée).
 * Un non-administrateur ne donne ni un rôle de direction ni un rôle qui aurait plus de droits que le sien.
 */
async function roleDemande(request: FastifyRequest, corps: { roleId?: string | null; poste?: Poste }) {
  if (!corps.roleId && !corps.poste) return null;
  const role = corps.roleId ? await prisma.role.findUnique({ where: { id: corps.roleId } }) : await roleDuCode(corps.poste!);
  if (!role) throw new ErreurMetier(400, 'Rôle inconnu.');
  const moi = agentDe(request);
  if (moi.poste !== 'ADMIN') {
    if (DIRECTION.has(role.base)) {
      throw new ErreurMetier(403, 'Seul un administrateur peut donner un rôle de direction (administrateur ou superviseur).');
    }
    const miens = request.droits ?? [];
    if (role.droits.some((d) => !miens.includes(d as Droit))) {
      throw new ErreurMetier(403, 'Vous ne pouvez pas donner un rôle qui a plus de droits que le vôtre.');
    }
  }
  return role;
}

export async function personnelGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('personnel.gerer') };

  app.get('/personnel', { preHandler: exigerDroit('personnel.gerer', 'personnel.voir', 'parc.gerer', 'planning.gerer') }, async (_request, reply) => {
    const gens = await prisma.personnel.findMany({
      orderBy: [{ actif: 'desc' }, { nom: 'asc' }],
      include: { equipe: { select: { id: true, nom: true } }, role: { select: { id: true, nom: true } } },
    });
    return reply.send({
      data: gens.map((g) => ({
        id: g.id,
        nom: g.nom,
        telephone: g.telephone,
        poste: g.poste,
        role: g.role,
        photo: g.photo,
        email: g.email,
        actif: g.actif,
        equipe: g.equipe,
      })),
    });
  });

  app.post('/personnel', chef, async (request, reply) => {
    const corps = lire(
      z
        .object({
          nom: z.string().trim().min(2).max(120),
          telephone: telephoneSchema,
          roleId: z.string().min(1).optional(),
          poste: z.enum(POSTES).optional(),
          equipeId: z.string().min(1).nullable().optional(),
          photo: imageFacultative,
          email: emailFacultatif,
        })
        .refine((v) => v.roleId || v.poste, 'Choisissez un rôle'),
      request.body,
    );
    const role = (await roleDemande(request, corps))!;
    try {
      const g = await prisma.personnel.create({
        data: { nom: corps.nom, telephone: corps.telephone, poste: role.base, roleId: role.id, equipeId: corps.equipeId ?? null, photo: corps.photo ?? null, email: corps.email ?? null },
      });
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
          roleId: z.string().min(1),
          poste: z.enum(POSTES),
          actif: z.boolean(),
          equipeId: z.string().min(1).nullable(),
          photo: imageFacultative,
          email: emailFacultatif,
        })
        .partial()
        .refine((v) => Object.keys(v).length > 0, 'Rien à modifier'),
      request.body,
    );

    const cible = await prisma.personnel.findUnique({ where: { id }, select: { poste: true, actif: true, roleId: true } });
    if (!cible) throw new ErreurMetier(404, 'Membre introuvable');
    const role = await roleDemande(request, corps);
    const changeRole = role !== null && role.id !== cible.roleId;

    // On ne peut pas se couper soi-meme l'acces ni changer son propre role.
    if (id === moi.id && (corps.actif === false || changeRole)) {
      throw new ErreurMetier(409, 'Vous ne pouvez pas modifier votre propre accès.');
    }
    // Un compte de direction ne se modifie que par un administrateur.
    if (moi.poste !== 'ADMIN' && DIRECTION.has(cible.poste) && id !== moi.id) {
      throw new ErreurMetier(403, 'Seul un administrateur peut modifier un compte de direction.');
    }
    // Il doit toujours rester un administrateur actif.
    const retire = cible.poste === 'ADMIN' && cible.actif && (corps.actif === false || (role && role.base !== 'ADMIN'));
    if (retire && (await prisma.personnel.count({ where: { poste: 'ADMIN', actif: true, id: { not: id } } })) === 0) {
      throw new ErreurMetier(409, 'Il doit rester au moins un administrateur actif.');
    }

    await prisma.personnel.update({
      where: { id },
      data: {
        ...(corps.nom !== undefined ? { nom: corps.nom } : {}),
        ...(corps.actif !== undefined ? { actif: corps.actif } : {}),
        ...(corps.equipeId !== undefined ? { equipeId: corps.equipeId } : {}),
        ...(corps.photo !== undefined ? { photo: corps.photo } : {}),
        ...(corps.email !== undefined ? { email: corps.email } : {}),
        ...(role ? { roleId: role.id, poste: role.base } : {}),
      },
    });
    return reply.send({ data: { id } });
  });
}
