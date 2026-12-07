import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerDroit } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { synchroniserReferences } from '../../lib/tarifs.js';
import { prisma } from '../../prisma.js';

/** Monnaie de stockage : tous les montants de la base sont en francs congolais. */
export const DEVISE_BASE = 'CDF';

const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3,5}$/, 'Le code compte 3 à 5 lettres (ex. USD, EUR)');
const taux = z.coerce.number().finite().positive('Le taux doit être supérieur à 0').max(1_000_000_000);

const creation = z.object({
  code,
  nom: z.string().trim().min(2).max(40),
  symbole: z.string().trim().min(1).max(6),
  taux,
  decimales: z.coerce.number().int().min(0).max(4).default(2),
});
const modification = z.object({
  nom: z.string().trim().min(2).max(40).optional(),
  symbole: z.string().trim().min(1).max(6).optional(),
  taux: taux.optional(),
  decimales: z.coerce.number().int().min(0).max(4).optional(),
  active: z.boolean().optional(),
});

/** La devise du tableau de bord ; à défaut de ligne marquée, le franc. */
export async function deviseParDefaut() {
  return (
    (await prisma.devise.findFirst({ where: { parDefaut: true } })) ??
    (await prisma.devise.findUnique({ where: { code: DEVISE_BASE } })) ?? {
      code: DEVISE_BASE,
      nom: 'Franc congolais',
      symbole: 'FC',
      taux: 1,
      decimales: 0,
      parDefaut: true,
      active: true,
    }
  );
}

export async function devisesGestion(app: FastifyInstance) {
  const direction = { preHandler: exigerDroit('reglages.gerer') };
  const lireTout = () => prisma.devise.findMany({ orderBy: [{ parDefaut: 'desc' }, { code: 'asc' }] });

  // Lecture pour tout le personnel : le tableau de bord en a besoin pour s'afficher.
  app.get('/devises', async (_request, reply) => reply.send({ data: await lireTout() }));

  app.post('/devises', direction, async (request, reply) => {
    const corps = lire(creation, request.body);
    if (corps.code === DEVISE_BASE) throw new ErreurMetier(409, 'Le franc congolais existe déjà.');
    if (await prisma.devise.findUnique({ where: { code: corps.code } })) {
      throw new ErreurMetier(409, `La devise ${corps.code} existe déjà.`);
    }
    await prisma.devise.create({ data: corps });
    return reply.code(201).send({ data: await lireTout() });
  });

  app.patch<{ Params: { code: string } }>('/devises/:code', direction, async (request, reply) => {
    const corps = lire(modification, request.body);
    const courante = await prisma.devise.findUnique({ where: { code: request.params.code.toUpperCase() } });
    if (!courante) throw new ErreurMetier(404, 'Devise introuvable.');
    if (courante.code === DEVISE_BASE && corps.taux !== undefined && corps.taux !== 1) {
      throw new ErreurMetier(400, 'Le franc congolais est la monnaie de base : son taux est toujours 1.');
    }
    if (courante.parDefaut && corps.active === false) {
      throw new ErreurMetier(409, 'Choisissez d’abord une autre devise par défaut avant de désactiver celle-ci.');
    }
    if (corps.active === false && (await prisma.tarif.count({ where: { deviseCode: courante.code, actif: true } }))) {
      throw new ErreurMetier(409, `${courante.code} est utilisée par la grille tarifaire : changez la devise de ces tarifs d’abord.`);
    }
    await prisma.devise.update({ where: { code: courante.code }, data: corps });
    // Un nouveau taux change le prix en francs d'un passage facturé dans cette devise.
    if (corps.taux !== undefined) await synchroniserReferences();
    return reply.send({ data: await lireTout() });
  });

  // Une seule devise par défaut : on change les deux lignes ensemble.
  app.post<{ Params: { code: string } }>('/devises/:code/defaut', direction, async (request, reply) => {
    const cible = await prisma.devise.findUnique({ where: { code: request.params.code.toUpperCase() } });
    if (!cible) throw new ErreurMetier(404, 'Devise introuvable.');
    if (!cible.active) throw new ErreurMetier(409, 'Activez cette devise avant d’en faire la devise par défaut.');
    await prisma.$transaction([
      prisma.devise.updateMany({ where: { parDefaut: true, NOT: { code: cible.code } }, data: { parDefaut: false } }),
      prisma.devise.update({ where: { code: cible.code }, data: { parDefaut: true } }),
    ]);
    return reply.send({ data: await lireTout() });
  });

  app.delete<{ Params: { code: string } }>('/devises/:code', direction, async (request, reply) => {
    const courante = await prisma.devise.findUnique({ where: { code: request.params.code.toUpperCase() } });
    if (!courante) throw new ErreurMetier(404, 'Devise introuvable.');
    if (courante.code === DEVISE_BASE) throw new ErreurMetier(409, 'Le franc congolais ne peut pas être supprimé.');
    if (courante.parDefaut) throw new ErreurMetier(409, 'C’est la devise par défaut : choisissez-en une autre avant de la supprimer.');
    const utilisee = await prisma.reglage.findFirst({
      where: { cle: { in: ['devise', 'devise_mensuel'] }, valeur: courante.code },
    });
    if (utilisee) throw new ErreurMetier(409, `${courante.code} est utilisée par un tarif : changez le tarif d’abord.`);
    const tarifs = await prisma.tarif.count({ where: { deviseCode: courante.code } });
    if (tarifs) throw new ErreurMetier(409, `${courante.code} est utilisée par ${tarifs} ligne(s) de la grille tarifaire : changez leur devise d’abord.`);
    const abonnes = await prisma.menage.count({ where: { prixDevise: courante.code } });
    if (abonnes) throw new ErreurMetier(409, `${courante.code} est la devise du prix de ${abonnes} abonné(s) : changez-la d’abord.`);
    await prisma.devise.delete({ where: { code: courante.code } });
    return reply.send({ data: await lireTout() });
  });
}
