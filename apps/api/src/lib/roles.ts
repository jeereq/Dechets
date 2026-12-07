import type { Poste, Role } from '@prisma/client';
import { ROLES_DE_DEPART } from '@benime/shared';
import { prisma } from '../prisma.js';

/** Fonctions de direction : seul un administrateur donne ou retire un rôle de cette fonction. */
export const DIRECTION = new Set<Poste>(['ADMIN', 'SUPERVISEUR']);

/** Le rôle de départ d'un code (ADMIN, SUPERVISEUR, …, COMMERCIAL), créé s'il manque. */
export async function roleDuCode(code: string): Promise<Role | null> {
  const existant = await prisma.role.findUnique({ where: { code } });
  if (existant) return existant;
  const modele = ROLES_DE_DEPART.find((r) => r.code === code);
  if (!modele) return null;
  // Un rôle créé à la main peut déjà porter ce nom : on garde le sien.
  const homonyme = await prisma.role.findUnique({ where: { nom: modele.nom } });
  return prisma.role.create({
    data: { code: modele.code, nom: homonyme ? `${modele.nom} (${modele.code.toLowerCase()})` : modele.nom, base: modele.base, droits: modele.droits, description: modele.description },
  });
}

/**
 * Au démarrage : les rôles de départ existent, et chaque personne a un rôle (celui de son poste).
 * Les rôles déjà là ne sont pas touchés : la direction a pu les modifier.
 */
export async function assurerRoles() {
  for (const r of ROLES_DE_DEPART) await roleDuCode(r.code);
  const sansRole = await prisma.personnel.findMany({ where: { roleId: null }, select: { id: true, poste: true } });
  for (const p of sansRole) {
    const role = await roleDuCode(p.poste);
    if (role) await prisma.personnel.update({ where: { id: p.id }, data: { roleId: role.id } });
  }
}
