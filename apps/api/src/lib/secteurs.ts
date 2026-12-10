import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../prisma.js';

type Client = PrismaClient | Prisma.TransactionClient;

/**
 * Forme comparable d'un nom de quartier ou d'avenue : sans accents ni majuscules,
 * sans « Av. » / « Avenue » / « Q. » / « Quartier » devant, espaces réduits.
 */
export function cleSecteur(nom: string | null | undefined) {
  return (nom ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`.,;:()-]/g, ' ')
    .replace(/^\s*(avenue|av|ave|quartier|qtr|q)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

type EquipeSecteur = { id: string; quartiers: string[]; avenues: string[] };

/**
 * L'équipe qui couvre une adresse, dans sa commune : d'abord celle qui a l'avenue dans son secteur,
 * sinon celle qui a le quartier entier, sinon la seule équipe de la commune sans secteur précisé.
 * Plusieurs candidates au même niveau : on ne choisit pas (le bureau tranchera).
 */
export function choisirEquipe(equipes: EquipeSecteur[], quartier: string | null | undefined, avenue: string | null | undefined) {
  const av = cleSecteur(avenue);
  const qu = cleSecteur(quartier);
  const unique = (liste: EquipeSecteur[]) => (liste.length === 1 ? liste[0]!.id : null);
  if (av) {
    const parAvenue = equipes.filter((e) => e.avenues.some((a) => cleSecteur(a) === av));
    if (parAvenue.length) return unique(parAvenue);
  }
  if (qu) {
    const parQuartier = equipes.filter((e) => e.quartiers.some((q) => cleSecteur(q) === qu));
    if (parQuartier.length) return unique(parQuartier);
  }
  return unique(equipes.filter((e) => e.quartiers.length === 0 && e.avenues.length === 0));
}

/** L'équipe de passage pour une adresse (null si aucune ou si plusieurs conviennent). */
export async function equipePourAdresse(
  communeId: string,
  quartier: string | null | undefined,
  avenue: string | null | undefined,
  client: Client = prisma,
) {
  const equipes = await client.equipe.findMany({ where: { communeId }, select: { id: true, quartiers: true, avenues: true } });
  return choisirEquipe(equipes, quartier, avenue);
}

/** Est-ce que l'adresse est dans le secteur de cette équipe ? */
export function dansSecteur(e: { quartiers: string[]; avenues: string[] }, quartier: string | null, avenue: string) {
  if (e.quartiers.length === 0 && e.avenues.length === 0) return true;
  const av = cleSecteur(avenue);
  const qu = cleSecteur(quartier);
  // Le secteur couvre des quartiers entiers et/ou des avenues précises.
  return e.avenues.some((a) => cleSecteur(a) === av) || (!!qu && e.quartiers.some((q) => cleSecteur(q) === qu));
}
