import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { agentDe, exigerDroit, pagination } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';

/** Les problemes signales depuis le terrain : le superviseur les suit et les clot. */
export async function incidentsGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('parc.gerer') };

  app.get('/incidents', chef, async (request, reply) => {
    const { statut } = lire(z.object({ statut: z.enum(['OUVERT', 'RESOLU']).optional() }).passthrough(), request.query);
    const { take, skip, page, taille } = pagination(request.query);
    const where = statut ? { statut } : {};
    const [total, incidents] = await Promise.all([prisma.incident.count({ where }), prisma.incident.findMany({
      where,
      orderBy: [{ statut: 'asc' }, { creeLe: 'desc' }, { id: 'asc' }],
      take,
      skip,
      include: {
        vehicule: { select: { id: true, nom: true, statut: true } },
        equipe: { select: { nom: true } },
        signalePar: { select: { nom: true, poste: true } },
        resoluPar: { select: { nom: true } },
      },
    })]);
    return reply.send({ data: { elements: incidents, total, page, taille } });
  });

  /** Clot un incident ; si le signalement avait mis le vehicule en panne, on peut le remettre en service. */
  app.post<{ Params: { id: string } }>('/incidents/:id/resoudre', chef, async (request, reply) => {
    const { note, remettreDisponible } = lire(
      z.object({ note: z.string().trim().max(300).optional(), remettreDisponible: z.boolean().default(false) }),
      request.body ?? {},
    );
    const agent = agentDe(request);
    const incident = await prisma.incident.findUnique({ where: { id: request.params.id } });
    if (!incident) throw new ErreurMetier(404, 'Incident introuvable.');
    if (incident.statut === 'RESOLU') throw new ErreurMetier(409, 'Cet incident est déjà résolu.');

    await prisma.$transaction(async (tx) => {
      await tx.incident.update({
        where: { id: incident.id },
        data: { statut: 'RESOLU', resoluLe: new Date(), resoluParId: agent.id, noteResolution: note || null },
      });
      if (remettreDisponible && incident.vehiculeId) {
        await tx.vehiculeParc.updateMany({ where: { id: incident.vehiculeId, statut: { in: ['EN_PANNE', 'EN_ENTRETIEN'] } }, data: { statut: 'DISPONIBLE' } });
      }
    });
    return reply.send({ data: { id: incident.id } });
  });
}
