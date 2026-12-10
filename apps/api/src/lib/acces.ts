import type { Personnel, Poste, Role } from '@prisma/client';
import { estDroit, ROLES_DE_DEPART, TOUS_LES_DROITS, type Droit } from '@benime/shared';
import type { FastifyRequest } from 'fastify';
import { prisma } from '../prisma.js';
import { ErreurMetier } from './erreurs.js';
import { verifierJeton, type Session } from './jeton.js';
import { verifierOrigine } from './session.js';

declare module 'fastify' {
  interface FastifyRequest {
    agent?: Personnel;
    /** Droits du back-office de l'agent connecté (tous pour l'administrateur). */
    droits?: Droit[];
    /** Connexion « en tant que » ouverte par un administrateur. */
    incarnation?: Session;
  }
}

/** Direction et superviseurs : ceux qui pilotent l'activite (le reste du personnel execute). */
export const estChef = (poste: Poste) => poste === 'ADMIN' || poste === 'SUPERVISEUR';

/** Les droits d'une personne : ceux de son rôle (le rôle de départ de son poste s'il n'en a pas). */
export async function droitsDe(agent: Personnel & { role?: Role | null }): Promise<Droit[]> {
  if (agent.poste === 'ADMIN') return TOUS_LES_DROITS;
  const role =
    agent.role ??
    (agent.roleId ? await prisma.role.findUnique({ where: { id: agent.roleId } }) : null) ??
    (await prisma.role.findUnique({ where: { code: agent.poste } }));
  if (role) return role.droits.filter(estDroit);
  return ROLES_DE_DEPART.find((r) => r.code === agent.poste)?.droits ?? [];
}

/** Session de personnel valide et compte actif ; relu en base à chaque appel (un retrait d'accès prend effet tout de suite). */
async function authentifier(request: FastifyRequest) {
  const entete = request.headers.authorization ?? '';
  const session = entete.startsWith('Bearer ') ? verifierJeton(entete.slice(7)) : null;
  if (!session) throw new ErreurMetier(401, 'Connectez-vous pour continuer.');
  if (session.typ !== 'PERSONNEL' || !session.id) {
    throw new ErreurMetier(403, "Cet espace est réservé à l'équipe BENIME.");
  }
  await verifierOrigine(session);
  let agent = await prisma.personnel.findFirst({ where: { id: session.id, actif: true }, include: { role: true } });
  if (!agent) throw new ErreurMetier(401, 'Compte introuvable ou désactivé.');
  if (session.rv) {
    // Aperçu d'un rôle : l'administrateur garde son identité, avec la fonction et les droits du rôle.
    const role = await prisma.role.findUnique({ where: { id: session.rv } });
    if (!role) throw new ErreurMetier(401, 'Ce rôle n’existe plus. Reconnectez-vous.');
    agent = { ...agent, poste: role.base, roleId: role.id, role };
  }
  if (session.ori) request.incarnation = session;
  request.agent = agent;
  request.droits = await droitsDe(agent);
  return agent;
}

/**
 * Garde par fonction de base (application terrain, planning). L'administrateur passe partout.
 */
export function exigerPoste(...postes: Poste[]) {
  return async (request: FastifyRequest) => {
    const agent = await authentifier(request);
    if (agent.poste !== 'ADMIN' && !postes.includes(agent.poste)) {
      throw new ErreurMetier(403, "Votre poste n'a pas accès à cette page.");
    }
  };
}

/** Garde du back-office : il faut au moins un des droits donnés (sans droit donné : n'importe lequel). */
export function exigerDroit(...droits: Droit[]) {
  return async (request: FastifyRequest) => {
    await authentifier(request);
    const miens = request.droits ?? [];
    const ok = droits.length === 0 ? miens.length > 0 : droits.some((d) => miens.includes(d));
    if (!ok) throw new ErreurMetier(403, "Votre rôle n'a pas accès à cette page ou à cette action.");
  };
}

export const aDroit = (request: FastifyRequest, droit: Droit) => (request.droits ?? []).includes(droit);

export function agentDe(request: FastifyRequest): Personnel {
  if (!request.agent) throw new ErreurMetier(401, 'Connectez-vous pour continuer.');
  return request.agent;
}

/** « 2026-11-25 » -> minuit UTC ; renvoie aussi le lendemain pour borner une journee. */
export function journee(date: string): { debut: Date; fin: Date } {
  const debut = new Date(`${date}T00:00:00.000Z`);
  return { debut, fin: new Date(debut.getTime() + 24 * 3600 * 1000) };
}

export const pagination = (query: unknown) => {
  const q = (query ?? {}) as { page?: string; taille?: string };
  const taille = Math.min(Math.max(Number.parseInt(q.taille ?? '20', 10) || 20, 1), 100);
  const page = Math.max(Number.parseInt(q.page ?? '1', 10) || 1, 1);
  return { take: taille, skip: (page - 1) * taille, page, taille };
};

/**
 * Agent commercial : une personne du bureau (ou du recouvrement) dont le rôle permet d'inscrire
 * des abonnés. Il peut accompagner une équipe de terrain et inscrire depuis l'application terrain.
 */
export function estAgentCommercial(poste: string, droits: readonly string[] | null | undefined) {
  return (poste === 'BUREAU' || poste === 'RECOUVREMENT') && (droits ?? []).includes('abonnes.inscrire');
}

/** Garde de l'application terrain : les postes de terrain, et les agents commerciaux. */
export function exigerTerrain() {
  return async (request: FastifyRequest) => {
    const agent = await authentifier(request);
    const terrain = ['ADMIN', 'SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR', 'RECOUVREMENT'].includes(agent.poste);
    if (!terrain && !estAgentCommercial(agent.poste, request.droits)) {
      throw new ErreurMetier(403, "Votre poste n'a pas accès à cette page.");
    }
  };
}
