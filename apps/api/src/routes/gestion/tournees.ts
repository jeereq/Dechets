import { corpsEvacuation, donneesEvacuation } from '../../lib/evacuation.js';
import { preparerEnvoi } from '../../lib/cloudinary.js';
import { apresTerminee } from '../../lib/dus.js';
import type { FastifyInstance } from 'fastify';
import { cleSecteur, dansSecteur } from '../../lib/secteurs.js';
import { z } from 'zod';
import { agentDe, exigerDroit, journee } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (AAAA-MM-JJ)');

const corpsEquipe = z.object({
  nom: z.string().trim().min(2).max(60),
  vehicule: z.enum(['CAMION', 'TRICYCLE']),
  /** Le véhicule précis du parc (facultatif) : son type remplace « vehicule ». */
  vehiculeParcId: z.string().min(1).nullable().optional(),
  jours: z.array(z.number().int().min(1).max(7)).max(7),
  communeSlug: z.string().trim().min(1).nullable().optional(),
  /** Secteur dans la commune : quartiers entiers et/ou avenues précises (vides = toute la commune). */
  quartiers: z.array(z.string().trim().min(1).max(80)).max(60).optional(),
  avenues: z.array(z.string().trim().min(1).max(120)).max(200).optional(),
});

/** Sans doublon (même nom écrit autrement), dans l'ordre alphabétique. */
const nettoyer = (liste: string[] | undefined) => {
  if (!liste) return undefined;
  const vus = new Map<string, string>();
  for (const n of liste) if (!vus.has(cleSecteur(n))) vus.set(cleSecteur(n), n.trim());
  return [...vus.values()].sort((a, b) => a.localeCompare(b, 'fr'));
};

/** 1 = lundi ... 7 = dimanche pour une date AAAA-MM-JJ. */
const jourIso = (date: string) => {
  const j = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return j === 0 ? 7 : j;
};

export async function tourneesGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('tournees.gerer') };

  // --- equipes ---------------------------------------------------------------

  app.get('/equipes', { preHandler: exigerDroit('tournees.gerer', 'abonnes.gerer', 'planning.gerer', 'personnel.gerer', 'personnel.voir', 'demandes.traiter') }, async (_request, reply) => {
    const equipes = await prisma.equipe.findMany({
      where: { archiveeLe: null },
      orderBy: { nom: 'asc' },
      include: {
        vehiculeParc: { select: { id: true, nom: true, plaque: true, type: true, statut: true } },
        commune: { select: { slug: true, nom: true } },
        membres: { where: { actif: true }, select: { id: true, nom: true, poste: true, role: { select: { nom: true } } } },
        _count: { select: { menages: true } },
      },
    });
    return reply.send({
      data: equipes.map((e) => ({
        id: e.id,
        nom: e.nom,
        vehicule: e.vehicule,
        vehiculeParc: e.vehiculeParc,
        jours: e.jours,
        commune: e.commune,
        quartiers: e.quartiers,
        avenues: e.avenues,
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

  /** Tout le parc (tricycles et camions), pour donner à une équipe son véhicule habituel. */
  app.get('/equipes/vehicules', chef, async (_request, reply) => {
    const vehicules = await prisma.vehiculeParc.findMany({
      orderBy: [{ type: 'asc' }, { nom: 'asc' }],
      select: { id: true, nom: true, plaque: true, type: true, statut: true, equipesHabituelles: { where: { archiveeLe: null }, select: { id: true, nom: true } } },
    });
    return reply.send({ data: vehicules });
  });

  /** Le véhicule du parc choisi : il doit exister ; l'équipe prend son type (tricycle ou camion). */
  async function vehiculeChoisi(id: string | null | undefined) {
    if (!id) return null;
    const v = await prisma.vehiculeParc.findUnique({ where: { id }, select: { id: true, type: true } });
    if (!v) throw new ErreurMetier(404, 'Véhicule introuvable dans le parc.');
    return v;
  }

  app.post('/equipes', chef, async (request, reply) => {
    const corps = lire(corpsEquipe, request.body);
    const v = await vehiculeChoisi(corps.vehiculeParcId);
    const equipe = await prisma.equipe.create({
      data: {
        nom: corps.nom,
        vehicule: v?.type ?? corps.vehicule,
        vehiculeParcId: v?.id ?? null,
        jours: [...new Set(corps.jours)].sort(),
        communeId: await communeId(corps.communeSlug),
        quartiers: nettoyer(corps.quartiers) ?? [],
        avenues: nettoyer(corps.avenues) ?? [],
      },
    });
    return reply.status(201).send({ data: { id: equipe.id } });
  });

  app.patch('/equipes/:id', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const corps = lire(corpsEquipe.partial(), request.body);
    const existe = await prisma.equipe.findUnique({ where: { id } });
    if (!existe || existe.archiveeLe) throw new ErreurMetier(404, 'Équipe introuvable.');
    const v = corps.vehiculeParcId !== undefined ? await vehiculeChoisi(corps.vehiculeParcId) : undefined;
    await prisma.equipe.update({
      where: { id },
      data: {
        ...(corps.nom ? { nom: corps.nom } : {}),
        ...(corps.vehicule ? { vehicule: corps.vehicule } : {}),
        ...(v !== undefined ? { vehiculeParcId: v?.id ?? null, ...(v ? { vehicule: v.type } : {}) } : {}),
        ...(corps.jours ? { jours: [...new Set(corps.jours)].sort() } : {}),
        ...(corps.communeSlug !== undefined ? { communeId: await communeId(corps.communeSlug) } : {}),
        ...(corps.quartiers ? { quartiers: nettoyer(corps.quartiers) } : {}),
        ...(corps.avenues ? { avenues: nettoyer(corps.avenues) } : {}),
      },
    });
    return reply.send({ data: { id } });
  });

  /**
   * Supprimer une équipe. Ses abonnés et ses membres restent, sans équipe (à réattribuer) ; ses passages
   * à venir sont retirés. Sans historique, elle est effacée ; avec des évacuations passées, elle est
   * archivée : cachée partout, son historique (passages, planning, incidents) reste lisible.
   */
  app.delete('/equipes/:id', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const equipe = await prisma.equipe.findUnique({ where: { id } });
    if (!equipe || equipe.archiveeLe) throw new ErreurMetier(404, 'Équipe introuvable.');
    const [historique, affectations, incidents] = await Promise.all([
      prisma.passage.count({ where: { equipeId: id, statut: { not: 'A_FAIRE' } } }),
      prisma.affectation.count({ where: { equipeId: id } }),
      prisma.incident.count({ where: { equipeId: id } }),
    ]);
    const resultat = await prisma.$transaction(async (tx) => {
      const abonnes = await tx.menage.updateMany({ where: { equipeId: id }, data: { equipeId: null } });
      const membres = await tx.personnel.updateMany({ where: { equipeId: id }, data: { equipeId: null } });
      await tx.passage.deleteMany({ where: { equipeId: id, statut: 'A_FAIRE' } });
      await tx.demandeCollecte.updateMany({ where: { equipeId: id }, data: { equipeId: null } });
      if (historique + affectations + incidents === 0) {
        await tx.equipe.delete({ where: { id } });
        return { abonnes: abonnes.count, membres: membres.count, archivee: false };
      }
      await tx.equipe.update({ where: { id }, data: { archiveeLe: new Date(), nom: `${equipe.nom} (supprimée)`, vehiculeParcId: null } });
      return { abonnes: abonnes.count, membres: membres.count, archivee: true };
    });
    return reply.send({ data: resultat });
  });

  /**
   * Les quartiers et avenues d'une commune, tirés des adresses des abonnés, avec leur nombre
   * d'abonnés et l'équipe qui les couvre déjà : pour choisir le secteur d'une équipe.
   */
  app.get('/secteurs', chef, async (request, reply) => {
    const { commune } = lire(z.object({ commune: z.string().trim().min(1) }), request.query);
    const c = await prisma.commune.findUnique({ where: { slug: commune }, select: { id: true } });
    if (!c) throw new ErreurMetier(404, 'Commune inconnue');
    const [menages, equipes] = await Promise.all([
      prisma.menage.findMany({ where: { communeId: c.id, statut: { not: 'RESILIE' } }, select: { quartier: true, avenue: true } }),
      prisma.equipe.findMany({ where: { communeId: c.id, archiveeLe: null }, select: { id: true, nom: true, quartiers: true, avenues: true } }),
    ]);
    const compter = (valeurs: Array<string | null>, cle: 'quartiers' | 'avenues') => {
      const groupes = new Map<string, { nom: string; abonnes: number }>();
      for (const v of valeurs) {
        if (!v?.trim()) continue;
        const k = cleSecteur(v);
        const g = groupes.get(k) ?? { nom: v.trim(), abonnes: 0 };
        g.abonnes += 1;
        groupes.set(k, g);
      }
      return [...groupes.entries()]
        .map(([k, g]) => ({ ...g, equipes: equipes.filter((e) => e[cle].some((x) => cleSecteur(x) === k)).map((e) => ({ id: e.id, nom: e.nom })) }))
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    };
    return reply.send({ data: { quartiers: compter(menages.map((m) => m.quartier), 'quartiers'), avenues: compter(menages.map((m) => m.avenue), 'avenues') } });
  });

  /**
   * Rattache à l'équipe les abonnés de son secteur. Sans « remplacer », seuls ceux qui n'ont pas
   * encore d'équipe changent ; avec, ceux d'une autre équipe aussi. « simuler » donne seulement le compte.
   */
  app.post('/equipes/:id/rattacher', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const { remplacer, simuler } = lire(z.object({ remplacer: z.boolean().default(false), simuler: z.boolean().default(false) }), request.body ?? {});
    const e = await prisma.equipe.findUnique({ where: { id } });
    if (!e) throw new ErreurMetier(404, 'Équipe introuvable.');
    if (!e.communeId) throw new ErreurMetier(400, 'Choisissez d’abord la commune de l’équipe.');
    const candidats = await prisma.menage.findMany({
      where: { communeId: e.communeId, statut: { not: 'RESILIE' }, OR: [{ equipeId: null }, { equipeId: { not: id } }] },
      select: { id: true, quartier: true, avenue: true, equipeId: true },
    });
    const dedans = candidats.filter((m) => dansSecteur(e, m.quartier, m.avenue));
    const sansEquipe = dedans.filter((m) => m.equipeId === null);
    const ailleurs = dedans.filter((m) => m.equipeId !== null);
    const vises = remplacer ? dedans : sansEquipe;
    if (!simuler && vises.length) {
      await prisma.menage.updateMany({ where: { id: { in: vises.map((m) => m.id) } }, data: { equipeId: id } });
    }
    return reply.send({ data: { sansEquipe: sansEquipe.length, autreEquipe: ailleurs.length, rattaches: simuler ? 0 : vises.length } });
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
    const ordreRole = { SUPERVISEUR: 0, CHAUFFEUR: 1, EBOUEUR: 2, COMMERCIAL: 3 } as const;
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
          natures: p.natures,
          poidsKg: p.poidsKg,
          tri: p.tri,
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
   * Abonnés qu'on peut ajouter à l'évacuation d'une équipe un jour donné : actifs, sans passage ce jour-là.
   * Ceux de l'équipe et de sa commune d'abord ; une recherche (nom, n°, avenue, téléphone) élargit à tous.
   */
  app.get('/tournees/:date/:equipeId/candidats', chef, async (request, reply) => {
    const { date, equipeId } = lire(z.object({ date: dateSchema, equipeId: z.string().min(1) }), request.params);
    const { q } = lire(z.object({ q: z.string().trim().max(60).optional() }), request.query);
    const { debut, fin } = journee(date);
    const equipe = await prisma.equipe.findUnique({ where: { id: equipeId }, select: { id: true, communeId: true } });
    if (!equipe) throw new ErreurMetier(404, 'Équipe introuvable.');
    const deja = await prisma.passage.findMany({ where: { date: { gte: debut, lt: fin } }, select: { menageId: true } });
    const chiffres = (q ?? '').replace(/\D/g, '').replace(/^(243|0)/, '');
    const candidats = await prisma.menage.findMany({
      where: {
        statut: 'ACTIF',
        id: { notIn: deja.map((d) => d.menageId) },
        ...(q
          ? {
              OR: [
                { nom: { contains: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
                { avenue: { contains: q, mode: 'insensitive' } },
                { quartier: { contains: q, mode: 'insensitive' } },
                ...(chiffres.length >= 3 ? [{ telephone: { contains: chiffres } }] : []),
              ],
            }
          : { OR: [{ equipeId: equipe.id }, ...(equipe.communeId ? [{ communeId: equipe.communeId }] : [])] }),
      },
      orderBy: [{ avenue: 'asc' }, { nom: 'asc' }],
      take: 60,
      select: { id: true, code: true, nom: true, telephone: true, quartier: true, avenue: true, parcelle: true, equipe: { select: { id: true, nom: true } }, commune: { select: { nom: true } } },
    });
    // L'équipe elle-même d'abord.
    candidats.sort((x, y) => Number(y.equipe?.id === equipe.id) - Number(x.equipe?.id === equipe.id));
    return reply.send({ data: candidats });
  });

  /** Ajoute des abonnés à l'évacuation d'une équipe ce jour-là (un abonné n'a qu'un passage par jour). */
  app.post('/tournees/:date/:equipeId/passages', chef, async (request, reply) => {
    const { date, equipeId } = lire(z.object({ date: dateSchema, equipeId: z.string().min(1) }), request.params);
    const { menageIds } = lire(z.object({ menageIds: z.array(z.string().min(1)).min(1, 'Choisissez au moins un abonné.').max(200) }), request.body);
    const { debut, fin } = journee(date);
    if (!(await prisma.equipe.findUnique({ where: { id: equipeId }, select: { id: true } }))) throw new ErreurMetier(404, 'Équipe introuvable.');
    const ids = [...new Set(menageIds)];
    const [actifs, deja] = await Promise.all([
      prisma.menage.findMany({ where: { id: { in: ids }, statut: 'ACTIF' }, select: { id: true } }),
      prisma.passage.findMany({ where: { date: { gte: debut, lt: fin }, menageId: { in: ids } }, select: { menageId: true } }),
    ]);
    const pris = new Set(deja.map((d) => d.menageId));
    const aCreer = actifs.map((m) => m.id).filter((id) => !pris.has(id));
    if (aCreer.length) await prisma.passage.createMany({ data: aCreer.map((menageId) => ({ menageId, equipeId, date: debut })) });
    return reply.status(201).send({ data: { ajoutes: aCreer.length, dejaPrevus: pris.size, ignores: ids.length - actifs.length } });
  });

  /** Retire un passage pas encore fait (abonné ajouté par erreur, absent prévu…). */
  app.delete('/passages/:id', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const retire = await prisma.passage.deleteMany({ where: { id, statut: 'A_FAIRE' } });
    if (retire.count === 0) {
      const existe = await prisma.passage.findUnique({ where: { id }, select: { id: true } });
      throw existe ? new ErreurMetier(409, 'Ce passage est déjà noté : il ne peut plus être retiré.') : new ErreurMetier(404, 'Passage introuvable.');
    }
    return reply.send({ data: { retire: true } });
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
        where: { jours: { has: jour }, archiveeLe: null },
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

  /** Photos avant / après d'une évacuation notée au bureau. */
  app.post('/passages/photos/signature', chef, async (_request, reply) => {
    const envoi = preparerEnvoi('passages');
    if (!envoi) throw new ErreurMetier(503, "L'envoi de photos n'est pas encore disponible.");
    return reply.send({ data: envoi });
  });

  /**
   * « Évacuer » : le bureau note l'évacuation à la place de l'équipe (résultat, sacs, natures, poids,
   * triés ou en vrac, photos). Il peut corriger tant que le passage n'est pas validé.
   */
  app.post('/passages/:id/marquer', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const corps = lire(corpsEvacuation, request.body);
    const donnees = await donneesEvacuation(corps, { sacsObligatoires: false });
    const change = await prisma.passage.updateMany({
      where: { id, statut: { in: ['A_FAIRE', 'FAIT', 'REFUSE'] } },
      data: { statut: 'FAIT', ...donnees },
    });
    if (change.count === 0) throw new ErreurMetier(409, 'Ce passage est déjà validé.');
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
    // Un passage en plus « payé après » : soldé tout de suite si le crédit le permet.
    await apresTerminee([passage.menageId]);
    return reply.send({ data: { id, statut: 'VALIDE' } });
  });

  app.post('/passages/:id/refuser', chef, async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const change = await prisma.passage.updateMany({ where: { id, statut: 'FAIT' }, data: { statut: 'REFUSE' } });
    if (change.count === 0) throw new ErreurMetier(409, 'Seul un passage fait peut être refusé.');
    return reply.send({ data: { id, statut: 'REFUSE' } });
  });
}
