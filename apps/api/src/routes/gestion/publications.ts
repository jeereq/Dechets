import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { agentDe, exigerDroit, pagination } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { imageFacultative, videoFacultative } from '../../lib/medias.js';
import { prisma } from '../../prisma.js';
import { annoncerPublication } from '../../services/alertes.js';
import { RUBRIQUES } from '@benime/shared';

const corps = z.object({
  titre: z.string().trim().min(3, 'Donnez un titre à la publication.').max(140),
  texte: z.string().trim().min(3, 'Écrivez le texte de la publication.').max(4000),
  titreEn: z.string().trim().max(140).nullable().optional(),
  texteEn: z.string().trim().max(4000).nullable().optional(),
  photo: imageFacultative,
  video: videoFacultative,
  rubrique: z.enum(RUBRIQUES).default('ANNONCE'),
  surSite: z.boolean().default(true),
  pourAbonnes: z.boolean().default(true),
  pourEquipes: z.boolean().default(false),
  publiee: z.boolean().default(false),
});

const CHAMPS = {
  id: true,
  titre: true,
  texte: true,
  titreEn: true,
  texteEn: true,
  photo: true,
  video: true,
  rubrique: true,
  publieLe: true,
} as const;

/** Les dernières publications pour un public : le site, les abonnés ou les équipes. */
export async function publicationsPour(publicVise: 'site' | 'abonnes' | 'equipes', nombre: number, page = 1) {
  const where: Prisma.PublicationWhereInput = {
    publiee: true,
    ...(publicVise === 'site' ? { surSite: true } : publicVise === 'abonnes' ? { pourAbonnes: true } : { pourEquipes: true }),
  };
  const [total, elements] = await Promise.all([
    prisma.publication.count({ where }),
    prisma.publication.findMany({ where, orderBy: { publieLe: 'desc' }, take: nombre, skip: (page - 1) * nombre, select: CHAMPS }),
  ]);
  return { total, page, taille: nombre, elements };
}

/** Fil d'actualités : rédaction et publication depuis le back-office (droit « site »). */
export async function publicationsGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('site.gerer') };

  app.get('/publications', { preHandler: exigerDroit('site.gerer', 'site.voir') }, async (request, reply) => {
    const { take, skip, page, taille } = pagination(request.query);
    const [total, elements] = await Promise.all([
      prisma.publication.count(),
      prisma.publication.findMany({ orderBy: [{ publiee: 'asc' }, { publieLe: 'desc' }, { creeLe: 'desc' }], take, skip }),
    ]);
    return reply.send({ data: { total, page, taille, elements } });
  });

  app.post('/publications', chef, async (request, reply) => {
    const c = lire(corps, request.body);
    if (!c.surSite && !c.pourAbonnes && !c.pourEquipes) throw new ErreurMetier(400, 'Choisissez au moins un public : site, abonnés ou équipes.');
    const p = await prisma.publication.create({
      data: { ...c, auteur: agentDe(request).nom, publieLe: c.publiee ? new Date() : null },
    });
    // Première mise en ligne : abonnés et équipes sont prévenus (par les canaux choisis pour les actualités).
    if (p.publiee) void annoncerPublication(p).catch(() => undefined);
    return reply.status(201).send({ data: p });
  });

  app.patch<{ Params: { id: string } }>('/publications/:id', chef, async (request, reply) => {
    const c = lire(corps.partial(), request.body);
    const avant = await prisma.publication.findUnique({ where: { id: request.params.id } });
    if (!avant) throw new ErreurMetier(404, 'Publication introuvable.');
    const apres = { surSite: c.surSite ?? avant.surSite, pourAbonnes: c.pourAbonnes ?? avant.pourAbonnes, pourEquipes: c.pourEquipes ?? avant.pourEquipes };
    if (!apres.surSite && !apres.pourAbonnes && !apres.pourEquipes) throw new ErreurMetier(400, 'Choisissez au moins un public : site, abonnés ou équipes.');
    // La date de publication est celle de la première mise en ligne.
    const publieLe = c.publiee === true && !avant.publieLe ? new Date() : undefined;
    const p = await prisma.publication.update({ where: { id: avant.id }, data: { ...c, ...(publieLe ? { publieLe } : {}) } });
    if (publieLe) void annoncerPublication(p).catch(() => undefined);
    return reply.send({ data: p });
  });

  app.delete<{ Params: { id: string } }>('/publications/:id', chef, async (request, reply) => {
    try {
      await prisma.publication.delete({ where: { id: request.params.id } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') throw new ErreurMetier(404, 'Publication introuvable.');
      throw e;
    }
    return reply.status(204).send();
  });
}

/** Fil d'actualités public (site) : les publications en ligne, des plus récentes aux plus anciennes. */
export async function publicationsPubliques(app: FastifyInstance) {
  app.get('/actualites', async (request, reply) => {
    const q = lire(
      z.object({
        page: z.coerce.number().int().min(1).default(1),
        taille: z.coerce.number().int().min(1).max(24).default(9),
        q: z.string().trim().max(80).optional(),
        rubrique: z.enum(RUBRIQUES).optional().catch(undefined),
        annee: z.coerce.number().int().min(2020).max(2100).optional().catch(undefined),
        ordre: z.enum(['recentes', 'anciennes']).default('recentes').catch('recentes'),
      }),
      request.query,
    );
    const base: Prisma.PublicationWhereInput = { publiee: true, surSite: true };
    const periode: Prisma.PublicationWhereInput = q.annee
      ? { publieLe: { gte: new Date(Date.UTC(q.annee, 0, 1) - 3600_000), lt: new Date(Date.UTC(q.annee + 1, 0, 1) - 3600_000) } }
      : {};
    const recherche: Prisma.PublicationWhereInput = q.q
      ? {
          OR: (['titre', 'texte', 'titreEn', 'texteEn'] as const).map((champ) => ({ [champ]: { contains: q.q, mode: 'insensitive' as const } })),
        }
      : {};
    const where: Prisma.PublicationWhereInput = { AND: [base, periode, recherche, q.rubrique ? { rubrique: q.rubrique } : {}] };
    // Pour les filtres : combien par rubrique (avec la recherche et la période), et les années qui ont des publications.
    const [total, elements, parRubrique, dates] = await Promise.all([
      prisma.publication.count({ where }),
      prisma.publication.findMany({ where, orderBy: { publieLe: q.ordre === 'anciennes' ? 'asc' : 'desc' }, take: q.taille, skip: (q.page - 1) * q.taille, select: CHAMPS }),
      prisma.publication.groupBy({ by: ['rubrique'], where: { AND: [base, periode, recherche] }, _count: { _all: true } }),
      prisma.publication.findMany({ where: base, select: { publieLe: true } }),
    ]);
    const annees = [...new Set(dates.map((d) => d.publieLe && new Date(d.publieLe.getTime() + 3600_000).getUTCFullYear()).filter((a): a is number => Boolean(a)))].sort((a, b) => b - a);
    return reply.send({
      data: {
        total,
        page: q.page,
        taille: q.taille,
        elements,
        filtres: { rubriques: Object.fromEntries(parRubrique.map((r) => [r.rubrique, r._count._all])), annees, tout: await prisma.publication.count({ where: base }) },
      },
    });
  });

  /** Une publication du site, en entier, avec les trois plus récentes autour pour continuer la lecture. */
  app.get('/actualites/:id', async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().trim().min(5).max(40) }), request.params);
    const p = await prisma.publication.findFirst({ where: { id, publiee: true, surSite: true }, select: CHAMPS });
    if (!p) throw new ErreurMetier(404, 'Cette actualité n’existe pas ou n’est plus en ligne.');
    // D'abord la même rubrique, puis les plus récentes.
    const memes = await prisma.publication.findMany({
      where: { publiee: true, surSite: true, id: { not: p.id }, rubrique: p.rubrique },
      orderBy: { publieLe: 'desc' },
      take: 3,
      select: CHAMPS,
    });
    const autres =
      memes.length >= 3
        ? memes
        : [
            ...memes,
            ...(await prisma.publication.findMany({
              where: { publiee: true, surSite: true, id: { notIn: [p.id, ...memes.map((m) => m.id)] } },
              orderBy: { publieLe: 'desc' },
              take: 3 - memes.length,
              select: CHAMPS,
            })),
          ];
    // Pour passer d'un article à l'autre : le précédent (plus ancien) et le suivant (plus récent).
    const court = { id: true, titre: true, titreEn: true, publieLe: true } as const;
    const [precedente, suivante] = p.publieLe
      ? await Promise.all([
          prisma.publication.findFirst({ where: { publiee: true, surSite: true, publieLe: { lt: p.publieLe } }, orderBy: { publieLe: 'desc' }, select: court }),
          prisma.publication.findFirst({ where: { publiee: true, surSite: true, publieLe: { gt: p.publieLe } }, orderBy: { publieLe: 'asc' }, select: court }),
        ])
      : [null, null];
    return reply.send({ data: { ...p, autres, precedente, suivante } });
  });
}
