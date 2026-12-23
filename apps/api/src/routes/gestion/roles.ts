import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { estDroit, TOUS_LES_DROITS } from '@benime/shared';
import { exigerDroit } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';

/** Une fonction de base pour un rôle créé à la main : tout sauf « administrateur » (il n'y en a qu'un). */
const FONCTIONS_LIBRES = ['SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR', 'RECOUVREMENT', 'BUREAU'] as const;

const champs = z.object({
  nom: z.string().trim().min(2).max(60),
  description: z
    .string()
    .trim()
    .max(240)
    .transform((v) => v || null)
    .nullable()
    .optional(),
  base: z.enum(FONCTIONS_LIBRES),
  droits: z
    .array(z.string())
    .max(TOUS_LES_DROITS.length)
    .refine((l) => l.every(estDroit), 'Droit inconnu')
    .transform((l) => [...new Set(l)]),
});

const present = (r: { id: string; code: string | null; nom: string; description: string | null; base: string; droits: string[]; _count?: { personnel: number } }) => ({
  id: r.id,
  code: r.code,
  nom: r.nom,
  description: r.description,
  base: r.base,
  droits: r.base === 'ADMIN' ? TOUS_LES_DROITS : r.droits.filter(estDroit),
  /** L'administrateur garde tous ses droits : son rôle ne se modifie pas. */
  verrouille: r.base === 'ADMIN',
  personnes: r._count?.personnel ?? 0,
});

const doublon = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

/**
 * Les rôles : un nom, une fonction de base et des droits. Lus par ceux qui gèrent le personnel
 * (pour choisir un rôle), créés et modifiés par ceux qui ont le droit « rôles ».
 */
export async function rolesGestion(app: FastifyInstance) {
  const gerer = { preHandler: exigerDroit('roles.gerer') };

  app.get('/roles', { preHandler: exigerDroit('roles.gerer', 'personnel.gerer', 'personnel.voir') }, async (_request, reply) => {
    const roles = await prisma.role.findMany({ orderBy: [{ creeLe: 'asc' }], include: { _count: { select: { personnel: { where: { actif: true } } } } } });
    return reply.send({ data: roles.map(present) });
  });

  app.post('/roles', gerer, async (request, reply) => {
    const c = lire(champs, request.body);
    try {
      const r = await prisma.role.create({ data: { nom: c.nom, description: c.description ?? null, base: c.base, droits: c.droits } });
      return reply.status(201).send({ data: present(r) });
    } catch (e) {
      if (doublon(e)) throw new ErreurMetier(409, 'Un rôle porte déjà ce nom.');
      throw e;
    }
  });

  app.patch('/roles/:id', gerer, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const c = lire(champs.partial().refine((v) => Object.keys(v).length > 0, 'Rien à modifier'), request.body);
    const role = await prisma.role.findUnique({ where: { id } });
    if (!role) throw new ErreurMetier(404, 'Rôle introuvable.');
    if (role.base === 'ADMIN' && (c.base !== undefined || c.droits !== undefined)) {
      throw new ErreurMetier(409, 'Le rôle Administrateur garde tous les droits.');
    }
    try {
      const r = await prisma.$transaction(async (tx) => {
        const maj = await tx.role.update({ where: { id }, data: c });
        // La fonction de base suit le rôle : les personnes qui l'ont changent de poste avec lui.
        if (c.base && c.base !== role.base) await tx.personnel.updateMany({ where: { roleId: id }, data: { poste: c.base } });
        return maj;
      });
      return reply.send({ data: present(r) });
    } catch (e) {
      if (doublon(e)) throw new ErreurMetier(409, 'Un rôle porte déjà ce nom.');
      throw e;
    }
  });

  app.delete('/roles/:id', gerer, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const role = await prisma.role.findUnique({ where: { id }, include: { _count: { select: { personnel: true } } } });
    if (!role) throw new ErreurMetier(404, 'Rôle introuvable.');
    if (role.base === 'ADMIN') throw new ErreurMetier(409, 'Le rôle Administrateur ne se supprime pas.');
    if (role._count.personnel > 0) {
      throw new ErreurMetier(409, `${role._count.personnel} personne${role._count.personnel > 1 ? 's ont' : ' a'} ce rôle : donnez-leur d’abord un autre rôle.`);
    }
    await prisma.role.delete({ where: { id } });
    return reply.send({ data: { id } });
  });
}
