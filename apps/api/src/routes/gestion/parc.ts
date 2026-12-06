import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerPoste } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';

const dateOuVide = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (AAAA-MM-JJ)')
  .nullable()
  .optional();

const corps = z.object({
  nom: z.string().trim().min(2).max(40),
  plaque: z.string().trim().toUpperCase().max(20).nullable().optional(),
  type: z.enum(['CAMION', 'TRICYCLE']),
  capaciteSacs: z.coerce.number().int().min(1).max(5000).nullable().optional(),
  kilometrage: z.coerce.number().int().min(0).max(2_000_000).nullable().optional(),
  statut: z.enum(['DISPONIBLE', 'EN_PANNE', 'EN_ENTRETIEN', 'HORS_SERVICE']),
  note: z.string().trim().max(300).nullable().optional(),
  assuranceLe: dateOuVide,
  controleLe: dateOuVide,
});

const enDate = (d: string | null | undefined) => (d ? new Date(`${d}T00:00:00.000Z`) : d === null ? null : undefined);
const nettoye = (c: Partial<z.infer<typeof corps>>) => ({
  ...c,
  plaque: c.plaque === '' ? null : c.plaque,
  note: c.note === '' ? null : c.note,
  assuranceLe: enDate(c.assuranceLe),
  controleLe: enDate(c.controleLe),
});

const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);

/** Le parc de vehicules : les superviseurs et la direction le tiennent a jour. */
export async function parcGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerPoste('SUPERVISEUR') };

  app.get('/vehicules', chef, async (_request, reply) => {
    const jour = new Date(`${aujourdhui()}T00:00:00.000Z`);
    const vehicules = await prisma.vehiculeParc.findMany({
      orderBy: { nom: 'asc' },
      include: {
        affectations: { where: { date: jour }, select: { equipe: { select: { nom: true } } } },
        _count: { select: { affectations: true } },
      },
    });
    return reply.send({
      data: vehicules.map(({ affectations, _count, ...v }) => ({
        ...v,
        assuranceLe: v.assuranceLe?.toISOString().slice(0, 10) ?? null,
        controleLe: v.controleLe?.toISOString().slice(0, 10) ?? null,
        equipeAujourdhui: affectations[0]?.equipe.nom ?? null,
        nbAffectations: _count.affectations,
      })),
    });
  });

  app.post('/vehicules', chef, async (request, reply) => {
    const donnees = nettoye(lire(corps, request.body));
    try {
      const v = await prisma.vehiculeParc.create({ data: donnees as never });
      return reply.status(201).send({ data: { id: v.id } });
    } catch (e) {
      throw doublon(e);
    }
  });

  app.patch<{ Params: { id: string } }>('/vehicules/:id', chef, async (request, reply) => {
    const donnees = nettoye(lire(corps.partial(), request.body));
    if (!(await prisma.vehiculeParc.findUnique({ where: { id: request.params.id } }))) {
      throw new ErreurMetier(404, 'Véhicule introuvable.');
    }
    try {
      await prisma.vehiculeParc.update({ where: { id: request.params.id }, data: donnees as never });
    } catch (e) {
      throw doublon(e);
    }
    return reply.send({ data: { id: request.params.id } });
  });

  // Un vehicule deja affecte garde son historique : on le met hors service plutot que de l'effacer.
  app.delete<{ Params: { id: string } }>('/vehicules/:id', chef, async (request, reply) => {
    const v = await prisma.vehiculeParc.findUnique({
      where: { id: request.params.id },
      include: { _count: { select: { affectations: true } } },
    });
    if (!v) throw new ErreurMetier(404, 'Véhicule introuvable.');
    if (v._count.affectations > 0) {
      throw new ErreurMetier(409, 'Ce véhicule a déjà été affecté : mettez-le « hors service » pour garder son historique.');
    }
    await prisma.vehiculeParc.delete({ where: { id: v.id } });
    return reply.send({ data: { id: v.id } });
  });
}

function doublon(e: unknown): unknown {
  if (typeof e === 'object' && e && (e as { code?: string }).code === 'P2002') {
    return new ErreurMetier(409, 'Un véhicule porte déjà ce nom ou cette plaque.');
  }
  return e;
}
