import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerDroit, pagination } from '../../lib/acces.js';
import { echeancesParc } from '../../lib/entretien.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { aujourdhuiKinshasa, minuitUtc } from '../../lib/journee.js';
import { prisma } from '../../prisma.js';
import { deviseParDefaut } from './devises.js';

const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (AAAA-MM-JJ)');
const kmSchema = z.coerce.number().int().min(0).max(2_000_000);
const montant = z.coerce.number().int().min(0).max(2_000_000_000); // francs

const entretienSchema = z.object({
  vehiculeId: z.string().min(1),
  type: z.enum(['VIDANGE', 'PNEUS', 'FREINS', 'REVISION', 'REPARATION', 'AUTRE']),
  faitLe: jour,
  kilometrage: kmSchema.nullable().optional(),
  cout: montant.default(0),
  note: z.string().trim().max(300).nullable().optional(),
  prochainKm: kmSchema.nullable().optional(),
  prochaineDate: jour.nullable().optional(),
});

const carburantSchema = z.object({
  vehiculeId: z.string().min(1),
  faitLe: jour,
  litres: z.coerce.number().min(0.5).max(2000),
  cout: montant,
  kilometrage: kmSchema.nullable().optional(),
});

const moisSchema = z.object({ mois: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois invalide (AAAA-MM)').optional() });

const tropTard = (d: string) => {
  if (d > aujourdhuiKinshasa()) throw new ErreurMetier(400, 'Cette date est dans le futur.');
};

/** Le compteur du vehicule ne recule jamais : un releve plus ancien ne le change pas. */
async function majCompteur(vehiculeId: string, kilometrage: number | null | undefined) {
  if (kilometrage == null) return;
  await prisma.vehiculeParc.updateMany({
    where: { id: vehiculeId, OR: [{ kilometrage: null }, { kilometrage: { lt: kilometrage } }] },
    data: { kilometrage },
  });
}

async function exigerVehicule(id: string) {
  const v = await prisma.vehiculeParc.findUnique({ where: { id }, select: { id: true } });
  if (!v) throw new ErreurMetier(404, 'Véhicule introuvable.');
}

const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

/** Premier jour du mois et du suivant, pour « AAAA-MM ». */
function bornes(mois: string) {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  return { debut: new Date(Date.UTC(a, m - 1, 1)), fin: new Date(Date.UTC(a, m, 1)) };
}
const moisPrecedent = (mois: string) => {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(a, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Cout, kilometres et pannes par vehicule pour un mois. */
async function agregerMois(mois: string) {
  const { debut, fin } = bornes(mois);
  const [vehicules, sorties, achats, entretiens, incidents] = await Promise.all([
    prisma.vehiculeParc.findMany({ select: { id: true, nom: true, plaque: true, type: true, statut: true }, orderBy: { nom: 'asc' } }),
    prisma.sortie.findMany({
      where: { departLe: { not: null }, affectation: { date: { gte: debut, lt: fin }, vehiculeId: { not: null } } },
      select: { kmDepart: true, kmRetour: true, affectation: { select: { vehiculeId: true } } },
    }),
    prisma.achatCarburant.findMany({ where: { faitLe: { gte: debut, lt: fin } }, select: { vehiculeId: true, litres: true, cout: true } }),
    prisma.entretien.findMany({ where: { faitLe: { gte: debut, lt: fin } }, select: { vehiculeId: true, cout: true } }),
    prisma.incident.findMany({ where: { creeLe: { gte: debut, lt: fin }, vehiculeId: { not: null } }, select: { vehiculeId: true } }),
  ]);

  const lignes = new Map(
    vehicules.map((v) => [v.id, { ...v, vehiculeId: v.id, jours: 0, km: 0, litres: 0, coutCarburant: 0, coutEntretien: 0, incidents: 0, interventions: 0 }]),
  );
  for (const s of sorties) {
    const l = lignes.get(s.affectation.vehiculeId!);
    if (!l) continue;
    l.jours += 1;
    if (s.kmDepart !== null && s.kmRetour !== null && s.kmRetour >= s.kmDepart) l.km += s.kmRetour - s.kmDepart;
  }
  for (const a of achats) {
    const l = lignes.get(a.vehiculeId);
    if (l) {
      l.litres += a.litres;
      l.coutCarburant += a.cout;
    }
  }
  for (const e of entretiens) {
    const l = lignes.get(e.vehiculeId);
    if (l) {
      l.coutEntretien += e.cout;
      l.interventions += 1;
    }
  }
  for (const i of incidents) {
    const l = lignes.get(i.vehiculeId!);
    if (l) l.incidents += 1;
  }

  const rows = [...lignes.values()]
    .filter((l) => l.statut !== 'HORS_SERVICE' || l.jours + l.litres + l.coutEntretien + l.incidents > 0)
    .map((l) => {
      const total = l.coutCarburant + l.coutEntretien;
      return { ...l, litres: Math.round(l.litres * 10) / 10, total, coutParKm: l.km > 0 ? Math.round(total / l.km) : null };
    });
  const somme = (cle: 'jours' | 'km' | 'litres' | 'coutCarburant' | 'coutEntretien' | 'incidents' | 'total') => rows.reduce((t, r) => t + r[cle], 0);
  const total = {
    jours: somme('jours'),
    km: somme('km'),
    litres: Math.round(somme('litres') * 10) / 10,
    coutCarburant: somme('coutCarburant'),
    coutEntretien: somme('coutEntretien'),
    incidents: somme('incidents'),
    total: somme('total'),
  };
  return { rows, total: { ...total, coutParKm: total.km > 0 ? Math.round(total.total / total.km) : null } };
}

/** Entretien preventif, carburant et rapport de couts du parc. */
export async function entretienGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('parc.gerer') };
  const enDevise = async () => {
    const d = await deviseParDefaut();
    return { code: d.code, symbole: d.symbole, taux: d.taux, decimales: d.decimales };
  };

  // --- Entretiens -----------------------------------------------------------------------------
  app.get('/entretiens', chef, async (request, reply) => {
    const { take, skip, page, taille } = pagination(request.query);
    const [devise, total, entretiens, echeances] = await Promise.all([
      enDevise(),
      prisma.entretien.count(),
      prisma.entretien.findMany({
        orderBy: [{ faitLe: 'desc' }, { creeLe: 'desc' }, { id: 'asc' }],
        take,
        skip,
        include: { vehicule: { select: { nom: true } } },
      }),
      echeancesParc(),
    ]);
    return reply.send({
      data: {
        devise,
        echeances,
        total,
        page,
        taille,
        entretiens: entretiens.map(({ vehicule, faitLe, prochaineDate, ...e }) => ({
          ...e,
          vehicule: vehicule.nom,
          faitLe: iso(faitLe),
          prochaineDate: iso(prochaineDate),
        })),
      },
    });
  });

  app.post('/entretiens', chef, async (request, reply) => {
    const c = lire(entretienSchema, request.body);
    tropTard(c.faitLe);
    await exigerVehicule(c.vehiculeId);
    if (c.prochainKm != null && c.kilometrage != null && c.prochainKm <= c.kilometrage) {
      throw new ErreurMetier(400, 'Le prochain entretien doit être à un kilométrage supérieur à celui d’aujourd’hui.');
    }
    if (c.prochaineDate && c.prochaineDate <= c.faitLe) {
      throw new ErreurMetier(400, 'La date du prochain entretien doit être après celle-ci.');
    }
    const e = await prisma.entretien.create({
      data: {
        vehiculeId: c.vehiculeId,
        type: c.type,
        faitLe: minuitUtc(c.faitLe),
        kilometrage: c.kilometrage ?? null,
        cout: c.cout,
        note: c.note || null,
        prochainKm: c.prochainKm ?? null,
        prochaineDate: c.prochaineDate ? minuitUtc(c.prochaineDate) : null,
      },
    });
    await majCompteur(c.vehiculeId, c.kilometrage);
    return reply.status(201).send({ data: { id: e.id } });
  });

  app.patch<{ Params: { id: string } }>('/entretiens/:id', chef, async (request, reply) => {
    const e = await prisma.entretien.findUnique({ where: { id: request.params.id } });
    if (!e) throw new ErreurMetier(404, 'Entretien introuvable.');
    const c = lire(entretienSchema.partial(), request.body);
    const faitLe = c.faitLe ?? e.faitLe.toISOString().slice(0, 10);
    tropTard(faitLe);
    if (c.vehiculeId) await exigerVehicule(c.vehiculeId);
    const km = c.kilometrage !== undefined ? c.kilometrage : e.kilometrage;
    const prochainKm = c.prochainKm !== undefined ? c.prochainKm : e.prochainKm;
    const prochaineDate = c.prochaineDate !== undefined ? c.prochaineDate : e.prochaineDate?.toISOString().slice(0, 10) ?? null;
    if (prochainKm != null && km != null && prochainKm <= km) {
      throw new ErreurMetier(400, 'Le prochain entretien doit être à un kilométrage supérieur à celui d’aujourd’hui.');
    }
    if (prochaineDate && prochaineDate <= faitLe) throw new ErreurMetier(400, 'La date du prochain entretien doit être après celle-ci.');
    await prisma.entretien.update({
      where: { id: e.id },
      data: {
        ...(c.vehiculeId ? { vehiculeId: c.vehiculeId } : {}),
        ...(c.type ? { type: c.type } : {}),
        ...(c.faitLe ? { faitLe: minuitUtc(c.faitLe) } : {}),
        ...(c.kilometrage !== undefined ? { kilometrage: c.kilometrage } : {}),
        ...(c.cout !== undefined ? { cout: c.cout } : {}),
        ...(c.note !== undefined ? { note: c.note || null } : {}),
        ...(c.prochainKm !== undefined ? { prochainKm: c.prochainKm } : {}),
        ...(c.prochaineDate !== undefined ? { prochaineDate: c.prochaineDate ? minuitUtc(c.prochaineDate) : null } : {}),
      },
    });
    await majCompteur(c.vehiculeId ?? e.vehiculeId, km);
    return reply.send({ data: { id: e.id } });
  });

  app.delete<{ Params: { id: string } }>('/entretiens/:id', chef, async (request, reply) => {
    const e = await prisma.entretien.findUnique({ where: { id: request.params.id } });
    if (!e) throw new ErreurMetier(404, 'Entretien introuvable.');
    await prisma.entretien.delete({ where: { id: e.id } });
    return reply.send({ data: { id: e.id } });
  });

  // --- Carburant ------------------------------------------------------------------------------
  app.get('/carburant', chef, async (request, reply) => {
    const { take, skip, page, taille } = pagination(request.query);
    const [devise, total, achats] = await Promise.all([
      enDevise(),
      prisma.achatCarburant.count(),
      prisma.achatCarburant.findMany({
        orderBy: [{ faitLe: 'desc' }, { creeLe: 'desc' }, { id: 'asc' }],
        take,
        skip,
        include: { vehicule: { select: { nom: true } } },
      }),
    ]);
    return reply.send({ data: { devise, total, page, taille, achats: achats.map(({ vehicule, faitLe, ...a }) => ({ ...a, vehicule: vehicule.nom, faitLe: iso(faitLe) })) } });
  });

  app.post('/carburant', chef, async (request, reply) => {
    const c = lire(carburantSchema, request.body);
    tropTard(c.faitLe);
    await exigerVehicule(c.vehiculeId);
    const a = await prisma.achatCarburant.create({
      data: { vehiculeId: c.vehiculeId, faitLe: minuitUtc(c.faitLe), litres: c.litres, cout: c.cout, kilometrage: c.kilometrage ?? null },
    });
    await majCompteur(c.vehiculeId, c.kilometrage);
    return reply.status(201).send({ data: { id: a.id } });
  });

  app.patch<{ Params: { id: string } }>('/carburant/:id', chef, async (request, reply) => {
    const a = await prisma.achatCarburant.findUnique({ where: { id: request.params.id } });
    if (!a) throw new ErreurMetier(404, 'Achat introuvable.');
    const c = lire(carburantSchema.partial(), request.body);
    if (c.faitLe) tropTard(c.faitLe);
    if (c.vehiculeId) await exigerVehicule(c.vehiculeId);
    await prisma.achatCarburant.update({
      where: { id: a.id },
      data: {
        ...(c.vehiculeId ? { vehiculeId: c.vehiculeId } : {}),
        ...(c.faitLe ? { faitLe: minuitUtc(c.faitLe) } : {}),
        ...(c.litres !== undefined ? { litres: c.litres } : {}),
        ...(c.cout !== undefined ? { cout: c.cout } : {}),
        ...(c.kilometrage !== undefined ? { kilometrage: c.kilometrage } : {}),
      },
    });
    await majCompteur(c.vehiculeId ?? a.vehiculeId, c.kilometrage);
    return reply.send({ data: { id: a.id } });
  });

  app.delete<{ Params: { id: string } }>('/carburant/:id', chef, async (request, reply) => {
    const a = await prisma.achatCarburant.findUnique({ where: { id: request.params.id } });
    if (!a) throw new ErreurMetier(404, 'Achat introuvable.');
    await prisma.achatCarburant.delete({ where: { id: a.id } });
    return reply.send({ data: { id: a.id } });
  });

  // --- Rapport mensuel ------------------------------------------------------------------------
  app.get('/rapport-parc', chef, async (request, reply) => {
    const { mois: demande } = lire(moisSchema, request.query);
    const mois = demande ?? aujourdhuiKinshasa().slice(0, 7);
    const [devise, courant, precedent] = await Promise.all([enDevise(), agregerMois(mois), agregerMois(moisPrecedent(mois))]);
    return reply.send({ data: { devise, mois, precedent: { mois: moisPrecedent(mois), total: precedent.total }, vehicules: courant.rows, total: courant.total } });
  });
}
