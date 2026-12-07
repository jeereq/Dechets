import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { agentDe, exigerDroit, journee } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (AAAA-MM-JJ)');

const corpsEquipe = z.object({
  nom: z.string().trim().min(2).max(60),
  vehicule: z.enum(['CAMION', 'TRICYCLE']),
  jours: z.array(z.number().int().min(1).max(7)).max(7),
  communeSlug: z.string().trim().min(1).nullable().optional(),
});

/** 1 = lundi ... 7 = dimanche pour une date AAAA-MM-JJ. */
const jourIso = (date: string) => {
  const j = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return j === 0 ? 7 : j;
};

export async function tourneesGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('tournees.gerer') };

  // --- equipes ---------------------------------------------------------------

  app.get('/equipes', { preHandler: exigerDroit('tournees.gerer', 'abonnes.gerer', 'planning.gerer', 'personnel.gerer', 'demandes.traiter') }, async (_request, reply) => {
    const equipes = await prisma.equipe.findMany({
      orderBy: { nom: 'asc' },
      include: {
        commune: { select: { slug: true, nom: true } },
        membres: { where: { actif: true }, select: { id: true, nom: true, poste: true } },
        _count: { select: { menages: true } },
      },
    });
    return reply.send({
      data: equipes.map((e) => ({
        id: e.id,
        nom: e.nom,
        vehicule: e.vehicule,
        jours: e.jours,
        commune: e.commune,
        membres: e.membres,
        menages: e._count.menages,
      })),
    });
  });

  async function communeId(slug: string | null | undefined) {
    if (!slug) return null;
    const commune = await prisma.commune.findUnique({ where: { slug } });
    if (!commune) throw new ErreurMetier(404, 'Commune inconnue');
    return commune.id;
  }

  app.post('/equipes', chef, async (request, reply) => {
    const corps = lire(corpsEquipe, request.body);
    const equipe = await prisma.equipe.create({
      data: {
        nom: corps.nom,
        vehicule: corps.vehicule,
        jours: [...new Set(corps.jours)].sort(),
        communeId: await communeId(corps.communeSlug),
      },
    });
    return reply.status(201).send({ data: { id: equipe.id } });
  });

  app.patch('/equipes/:id', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const corps = lire(corpsEquipe.partial(), request.body);
    const existe = await prisma.equipe.findUnique({ where: { id } });
    if (!existe) throw new ErreurMetier(404, 'Équipe introuvable.');
    await prisma.equipe.update({
      where: { id },
      data: {
        ...(corps.nom ? { nom: corps.nom } : {}),
        ...(corps.vehicule ? { vehicule: corps.vehicule } : {}),
        ...(corps.jours ? { jours: [...new Set(corps.jours)].sort() } : {}),
        ...(corps.communeSlug !== undefined ? { communeId: await communeId(corps.communeSlug) } : {}),
      },
    });
    return reply.send({ data: { id } });
  });

  // --- passages du jour --------------------------------------------------------

  app.get('/passages', chef, async (request, reply) => {
    const { date, equipeId } = lire(
      z.object({ date: dateSchema, equipeId: z.string().min(1).optional() }),
      request.query,
    );
    const { debut, fin } = journee(date);
    const passages = await prisma.passage.findMany({
      where: { date: { gte: debut, lt: fin }, ...(equipeId ? { equipeId } : {}) },
      orderBy: [{ equipeId: 'asc' }, { creeLe: 'asc' }],
      include: {
        menage: {
          select: { id: true, code: true, nom: true, telephone: true, quartier: true, avenue: true, parcelle: true, repere: true, commune: { select: { slug: true, nom: true } } },
        },
        equipe: { select: { id: true, nom: true } },
        agent: { select: { nom: true } },
      },
    });
    return reply.send({ data: passages });
  });

  // --- tournées : une équipe un jour ----------------------------------------------

  /**
   * Les tournées d'un jour : chaque équipe qui a des passages ou une affectation ce jour-là,
   * avec son avancement, son véhicule, son chauffeur et où en est sa sortie.
   */
  app.get('/tournees', chef, async (request, reply) => {
    const { date } = lire(z.object({ date: dateSchema }), request.query);
    const { debut, fin } = journee(date);
    const [passages, affectations] = await Promise.all([
      prisma.passage.groupBy({ by: ['equipeId', 'statut'], where: { date: { gte: debut, lt: fin } }, _count: true, _sum: { nbSacs: true } }),
      prisma.affectation.findMany({
        where: { date: debut },
        include: {
          vehicule: { select: { nom: true } },
          sortie: { select: { departLe: true, retourLe: true } },
          membres: { where: { role: 'CHAUFFEUR' }, include: { personnel: { select: { nom: true } } } },
        },
      }),
    ]);
    const ids = [...new Set([...passages.map((p) => p.equipeId), ...affectations.map((a) => a.equipeId)])];
    const equipes = await prisma.equipe.findMany({ where: { id: { in: ids } }, orderBy: { nom: 'asc' }, include: { commune: { select: { slug: true, nom: true } } } });
    const affectation = new Map(affectations.map((a) => [a.equipeId, a]));
    return reply.send({
      data: equipes.map((e) => {
        const lignes = passages.filter((p) => p.equipeId === e.id);
        const n = (statut: string) => lignes.find((l) => l.statut === statut)?._count ?? 0;
        const a = affectation.get(e.id);
        return {
          equipe: { id: e.id, nom: e.nom, commune: e.commune },
          passages: { total: lignes.reduce((t, l) => t + l._count, 0), aFaire: n('A_FAIRE'), faits: n('FAIT'), valides: n('VALIDE'), refuses: n('REFUSE') },
          sacs: lignes.reduce((t, l) => t + (l._sum.nbSacs ?? 0), 0),
          vehicule: a?.vehicule?.nom ?? null,
          chauffeur: a?.membres[0]?.personnel.nom ?? null,
          planifiee: Boolean(a),
          publiee: Boolean(a?.publieLe),
          sortie: !a?.sortie?.departLe ? 'PAS_PARTIE' : a.sortie.retourLe ? 'RENTREE' : 'EN_ROUTE',
        };
      }),
    });
  });

  /** Le détail d'une tournée : l'équipe ce jour-là, sa sortie, ses passages, ses signalements. */
  app.get('/tournees/:date/:equipeId', chef, async (request, reply) => {
    const { date, equipeId } = lire(z.object({ date: dateSchema, equipeId: z.string().min(1) }), request.params);
    const { debut, fin } = journee(date);
    const equipe = await prisma.equipe.findUnique({ where: { id: equipeId }, include: { commune: { select: { slug: true, nom: true } } } });
    if (!equipe) throw new ErreurMetier(404, 'Équipe introuvable.');
    const [affectation, passages, incidents, demandes] = await Promise.all([
      prisma.affectation.findUnique({
        where: { date_equipeId: { date: debut, equipeId } },
        include: {
          vehicule: { select: { id: true, nom: true, type: true, plaque: true } },
          membres: { include: { personnel: { select: { id: true, nom: true, telephone: true, photo: true } } } },
          sortie: { include: { departPar: { select: { nom: true } }, retourPar: { select: { nom: true } } } },
        },
      }),
      prisma.passage.findMany({
        where: { date: { gte: debut, lt: fin }, equipeId },
        orderBy: [{ creeLe: 'asc' }, { id: 'asc' }],
        include: {
          menage: { select: { id: true, code: true, nom: true, telephone: true, quartier: true, avenue: true, parcelle: true, repere: true, commune: { select: { nom: true } } } },
          agent: { select: { nom: true } },
          validePar: { select: { nom: true } },
        },
      }),
      prisma.incident.findMany({
        where: { creeLe: { gte: debut, lt: fin }, equipeId },
        orderBy: { creeLe: 'asc' },
        include: { vehicule: { select: { nom: true } }, signalePar: { select: { nom: true } } },
      }),
      prisma.demandeCollecte.findMany({ where: { equipeId, datePlanifiee: { gte: debut, lt: fin } }, select: { menageId: true } }),
    ]);
    const surDemande = new Set(demandes.map((d) => d.menageId));
    const resultats: Record<string, number> = {};
    for (const p of passages) if (p.resultat) resultats[p.resultat] = (resultats[p.resultat] ?? 0) + 1;
    const ordreRole = { SUPERVISEUR: 0, CHAUFFEUR: 1, EBOUEUR: 2 } as const;
    const s = affectation?.sortie;
    return reply.send({
      data: {
        date,
        equipe: { id: equipe.id, nom: equipe.nom, vehiculeHabituel: equipe.vehicule, jours: equipe.jours, commune: equipe.commune },
        affectation: affectation
          ? {
              vehicule: affectation.vehicule,
              publieLe: affectation.publieLe,
              membres: [...affectation.membres]
                .sort((x, y) => ordreRole[x.role] - ordreRole[y.role] || x.personnel.nom.localeCompare(y.personnel.nom))
                .map((m) => ({ ...m.personnel, role: m.role, prevenu: m.prevenuLe !== null })),
            }
          : null,
        sortie: s
          ? {
              departLe: s.departLe,
              departPar: s.departPar?.nom ?? null,
              kmDepart: s.kmDepart,
              carburantDepart: s.carburantDepart,
              controlesRates: Object.entries((s.checklist ?? {}) as Record<string, boolean>).filter(([, ok]) => !ok).map(([k]) => k),
              retourLe: s.retourLe,
              retourPar: s.retourPar?.nom ?? null,
              kmRetour: s.kmRetour,
              carburantRetour: s.carburantRetour,
              litresAjoutes: s.litresAjoutes,
              remarque: s.remarque,
            }
          : null,
        bilan: {
          total: passages.length,
          aFaire: passages.filter((p) => p.statut === 'A_FAIRE').length,
          faits: passages.filter((p) => p.statut === 'FAIT').length,
          valides: passages.filter((p) => p.statut === 'VALIDE').length,
          refuses: passages.filter((p) => p.statut === 'REFUSE').length,
          sacs: passages.reduce((t, p) => t + (p.nbSacs ?? 0), 0),
          resultats,
        },
        passages: passages.map((p) => ({
          id: p.id,
          statut: p.statut,
          resultat: p.resultat,
          nbSacs: p.nbSacs,
          photoAvant: p.photoAvant,
          photoApres: p.photoApres,
          noteLe: p.statut === 'A_FAIRE' ? null : p.modifieLe,
          agent: p.agent?.nom ?? null,
          validePar: p.validePar?.nom ?? null,
          surDemande: surDemande.has(p.menageId),
          menage: p.menage,
        })),
        incidents: incidents.map((i) => ({ id: i.id, type: i.type, description: i.description, statut: i.statut, creeLe: i.creeLe, vehicule: i.vehicule?.nom ?? null, signalePar: i.signalePar.nom })),
      },
    });
  });

  /**
   * Prepare la tournee d'un jour : un passage par abonne actif des equipes qui
   * travaillent ce jour-la, plus les demandes planifiees pour cette date.
   * Rejouer la commande ne cree jamais de doublon.
   */
  app.post('/passages/generer', chef, async (request, reply) => {
    const { date } = lire(z.object({ date: dateSchema }), request.body);
    const { debut, fin } = journee(date);
    const jour = jourIso(date);

    const [equipes, demandes, existants] = await Promise.all([
      prisma.equipe.findMany({
        where: { jours: { has: jour } },
        include: { menages: { where: { statut: 'ACTIF' }, select: { id: true } } },
      }),
      prisma.demandeCollecte.findMany({
        where: { statut: 'PLANIFIEE', datePlanifiee: { gte: debut, lt: fin }, equipeId: { not: null } },
        select: { menageId: true, equipeId: true },
      }),
      prisma.passage.findMany({ where: { date: { gte: debut, lt: fin } }, select: { menageId: true } }),
    ]);

    const deja = new Set(existants.map((p) => p.menageId));
    const aCreer: Array<{ menageId: string; equipeId: string }> = [];
    for (const e of equipes) {
      for (const m of e.menages) {
        if (!deja.has(m.id)) {
          deja.add(m.id);
          aCreer.push({ menageId: m.id, equipeId: e.id });
        }
      }
    }
    for (const d of demandes) {
      if (d.equipeId && !deja.has(d.menageId)) {
        deja.add(d.menageId);
        aCreer.push({ menageId: d.menageId, equipeId: d.equipeId });
      }
    }

    if (aCreer.length) {
      await prisma.passage.createMany({ data: aCreer.map((p) => ({ ...p, date: debut })) });
    }
    return reply.send({ data: { crees: aCreer.length } });
  });

  /** Tant que l'application de terrain n'existe pas, le superviseur note le resultat. */
  app.post('/passages/:id/marquer', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const corps = lire(
      z.object({
        resultat: z.enum(['COLLECTE', 'PERSONNE_SUR_PLACE', 'ACCES_IMPOSSIBLE', 'DECHETS_REFUSES', 'RIEN_A_PRENDRE']),
        nbSacs: z.number().int().min(0).max(200).optional(),
      }),
      request.body,
    );
    const change = await prisma.passage.updateMany({
      where: { id, statut: 'A_FAIRE' },
      data: { statut: 'FAIT', resultat: corps.resultat, nbSacs: corps.nbSacs ?? null },
    });
    if (change.count === 0) throw new ErreurMetier(409, 'Ce passage est déjà enregistré.');
    return reply.send({ data: { id, statut: 'FAIT' } });
  });

  app.post('/passages/:id/valider', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const agent = agentDe(request);
    const passage = await prisma.$transaction(async (tx) => {
      const change = await tx.passage.updateMany({
        where: { id, statut: 'FAIT' },
        data: { statut: 'VALIDE', valideParId: agent.id, valideLe: new Date() },
      });
      if (change.count === 0) return null;
      const p = await tx.passage.findUniqueOrThrow({ where: { id } });
      // La demande planifiee ce jour-la est maintenant servie.
      const { debut, fin } = journee(p.date.toISOString().slice(0, 10));
      await tx.demandeCollecte.updateMany({
        where: { menageId: p.menageId, statut: 'PLANIFIEE', datePlanifiee: { gte: debut, lt: fin } },
        data: { statut: 'TERMINEE' },
      });
      return p;
    });
    if (!passage) throw new ErreurMetier(409, 'Seul un passage fait peut être validé.');
    return reply.send({ data: { id, statut: 'VALIDE' } });
  });

  app.post('/passages/:id/refuser', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const change = await prisma.passage.updateMany({ where: { id, statut: 'FAIT' }, data: { statut: 'REFUSE' } });
    if (change.count === 0) throw new ErreurMetier(409, 'Seul un passage fait peut être refusé.');
    return reply.send({ data: { id, statut: 'REFUSE' } });
  });
}
