import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { agentDe, droitsDe } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { signerJeton } from '../../lib/jeton.js';
import { prisma } from '../../prisma.js';

/** Une connexion « en tant que » dure deux heures au plus. */
const DUREE = 2 * 3600;

const cible = z.union([
  z.object({ roleId: z.string().min(1) }),
  z.object({ personnelId: z.string().min(1) }),
  z.object({ menageId: z.string().min(1) }),
]);

/** Seul un vrai administrateur, connecté sous son propre compte, peut ouvrir une session « en tant que ». */
function adminReel(request: FastifyRequest) {
  const agent = agentDe(request);
  if (agent.poste !== 'ADMIN' || request.incarnation) {
    throw new ErreurMetier(403, 'Seul un administrateur, connecté avec son propre compte, peut se connecter en tant qu’un autre.');
  }
  return agent;
}

/** Le back-office si le rôle y donne au moins un droit, sinon l'application de terrain. */
const espaceDe = (droits: string[]) => (droits.length > 0 ? 'gestion' : 'terrain');

/**
 * « Se connecter en tant que » : l'administrateur voit l'application comme un rôle
 * (aperçu avec les droits du rôle), comme une personne de l'équipe, ou comme un abonné.
 */
export async function incarnerGestion(app: FastifyInstance) {
  /** Les rôles et, pour chacun, les personnes actives qui l'ont. */
  app.get('/incarner', async (request, reply) => {
    adminReel(request);
    const [roles, personnes] = await Promise.all([
      prisma.role.findMany({ orderBy: [{ base: 'asc' }, { nom: 'asc' }] }),
      prisma.personnel.findMany({
        where: { actif: true, poste: { not: 'ADMIN' } },
        orderBy: { nom: 'asc' },
        select: { id: true, nom: true, photo: true, poste: true, roleId: true, equipe: { select: { nom: true } } },
      }),
    ]);
    const roleDe = (p: (typeof personnes)[number]) => p.roleId ?? roles.find((r) => r.code === p.poste)?.id ?? null;
    return reply.send({
      data: roles
        .filter((r) => r.base !== 'ADMIN')
        .map((r) => ({
          id: r.id,
          nom: r.nom,
          base: r.base,
          espace: espaceDe(r.droits),
          membres: personnes
            .filter((p) => roleDe(p) === r.id)
            .map((p) => ({ id: p.id, nom: p.nom, photo: p.photo, equipe: p.equipe?.nom ?? null })),
        })),
    });
  });

  app.post('/incarner', async (request, reply) => {
    const admin = adminReel(request);
    const c = lire(cible, request.body);

    if ('roleId' in c) {
      const role = await prisma.role.findUnique({ where: { id: c.roleId } });
      if (!role) throw new ErreurMetier(404, 'Rôle introuvable.');
      if (role.base === 'ADMIN') throw new ErreurMetier(400, 'Vous avez déjà tous les droits de l’administrateur.');
      request.log.info({ admin: admin.id, role: role.id }, 'connexion en tant que : aperçu de rôle');
      return reply.send({
        data: {
          jeton: signerJeton({ tel: admin.telephone, typ: 'PERSONNEL', id: admin.id, ori: admin.id, rv: role.id }, DUREE),
          espace: espaceDe(role.droits),
          nom: role.nom,
        },
      });
    }

    if ('personnelId' in c) {
      const personne = await prisma.personnel.findFirst({ where: { id: c.personnelId, actif: true }, include: { role: true } });
      if (!personne) throw new ErreurMetier(404, 'Personne introuvable ou désactivée.');
      if (personne.poste === 'ADMIN') throw new ErreurMetier(400, 'On ne peut pas se connecter en tant qu’un autre administrateur.');
      request.log.info({ admin: admin.id, personnel: personne.id }, 'connexion en tant que : personne');
      return reply.send({
        data: {
          jeton: signerJeton({ tel: personne.telephone, typ: 'PERSONNEL', id: personne.id, ori: admin.id }, DUREE),
          espace: espaceDe(await droitsDe(personne)),
          nom: personne.nom,
        },
      });
    }

    const menage = await prisma.menage.findUnique({ where: { id: c.menageId } });
    if (!menage) throw new ErreurMetier(404, 'Abonné introuvable.');
    request.log.info({ admin: admin.id, menage: menage.id }, 'connexion en tant que : abonné');
    return reply.send({
      data: {
        jeton: signerJeton({ tel: menage.telephone, typ: 'MENAGE', id: menage.id, ori: admin.id }, DUREE),
        espace: 'abonne',
        nom: menage.nom,
      },
    });
  });
}

/** Ce que l'application affiche dans son bandeau pendant une connexion « en tant que ». */
export async function bandeauIncarnation(session: { ori?: string; rv?: string } | undefined) {
  if (!session?.ori) return null;
  const [admin, role] = await Promise.all([
    prisma.personnel.findUnique({ where: { id: session.ori }, select: { nom: true } }),
    session.rv ? prisma.role.findUnique({ where: { id: session.rv }, select: { nom: true } }) : null,
  ]);
  return { par: admin?.nom ?? '', apercuRole: role?.nom ?? null };
}
