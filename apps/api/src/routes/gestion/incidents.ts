import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerPoste, agentDe } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';

/** Les problemes signales depuis le terrain : le superviseur les suit et les clot. */
export async function incidentsGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerPoste('SUPERVISEUR') };

  app.get('/incidents', chef, async (request, reply) => {
    const { statut } = lire(z.object({ statut: z.enum(['OUVERT', 'RESOLU']).optional() }), request.query);
    const incidents = await prisma.incident.findMany({
      where: statut ? { statut } : {},
      orderBy: [{ statut: 'asc' }, { creeLe: 'desc' }],
      take: 200,
      include: {
        vehicule: { select: { id: true, nom: true, statut: true } },
        equipe: { select: { nom: true } },
        signalePar: { select: { nom: true, poste: true } },
        resoluPar: { select: { nom: true } },
      },
    });
    return reply.send({ data: incidents });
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
