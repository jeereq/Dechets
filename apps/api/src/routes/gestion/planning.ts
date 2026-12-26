import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { estAgentCommercial, exigerDroit } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';
import { prevenirPersonnel } from '../../services/alertes.js';
import { lireConfigCanaux } from '../../lib/canaux.js';

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (AAAA-MM-JJ)');
const minuit = (d: string) => new Date(`${d}T00:00:00.000Z`);
const cle = (d: Date) => d.toISOString().slice(0, 10);

/** Aujourd'hui a Kinshasa (UTC+1). */
const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);
const jourIso = (d: string) => {
  const j = minuit(d).getUTCDay();
  return j === 0 ? 7 : j;
};
const LIBELLE_STATUT: Record<string, string> = {
  EN_PANNE: 'en panne',
  EN_ENTRETIEN: 'en entretien',
  HORS_SERVICE: 'hors service',
};
const LIBELLE_ROLE = { SUPERVISEUR: 'superviseur', CHAUFFEUR: 'chauffeur', EBOUEUR: 'eboueur', COMMERCIAL: 'agent commercial' } as const;
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

const corpsAffectation = z.object({
  vehiculeId: z.string().min(1).nullable(),
  chauffeurId: z.string().min(1).nullable(),
  superviseurId: z.string().min(1).nullable(),
  eboueurIds: z.array(z.string().min(1)).max(8),
  /** Agents commerciaux qui accompagnent l'équipe pour inscrire de nouveaux abonnés. */
  commercialIds: z.array(z.string().min(1)).max(4).default([]),
});

type Ligne = z.infer<typeof corpsAffectation> & { equipeId: string };
type RoleMembre = 'SUPERVISEUR' | 'CHAUFFEUR' | 'EBOUEUR' | 'COMMERCIAL';

/**
 * Enregistre l'affectation de plusieurs equipes pour un jour. Une personne ou un vehicule ne sert
 * qu'une equipe ce jour-la, en comptant les equipes de la demande et celles deja planifiees.
 * Les personnes dont rien ne change (meme role, meme vehicule) gardent leur « prevenu ».
 */
async function enregistrerJour(date: string, lignes: Ligne[]) {
  const jour = minuit(date);
  const ids = lignes.map((l) => l.equipeId);
  const equipes = await prisma.equipe.findMany({ where: { id: { in: ids } }, select: { id: true, nom: true } });
  if (equipes.length !== new Set(ids).size) throw new ErreurMetier(404, 'Équipe introuvable.');
  const nomEquipe = new Map(equipes.map((e) => [e.id, e.nom]));

  const parLigne = lignes.map((c) => {
    const membres: Array<{ personnelId: string; role: RoleMembre }> = [
      ...(c.superviseurId ? [{ personnelId: c.superviseurId, role: 'SUPERVISEUR' as const }] : []),
      ...(c.chauffeurId ? [{ personnelId: c.chauffeurId, role: 'CHAUFFEUR' as const }] : []),
      ...[...new Set(c.eboueurIds)].map((personnelId) => ({ personnelId, role: 'EBOUEUR' as const })),
      ...[...new Set(c.commercialIds)].map((personnelId) => ({ personnelId, role: 'COMMERCIAL' as const })),
    ];
    if (new Set(membres.map((m) => m.personnelId)).size !== membres.length) {
      throw new ErreurMetier(400, `${nomEquipe.get(c.equipeId)} : la même personne ne peut pas avoir deux rôles dans l’équipe.`);
    }
    return { ...c, membres };
  });

  // les personnes : actives, au bon poste, une seule equipe ce jour-la
  const tous = parLigne.flatMap((l) => l.membres.map((m) => ({ ...m, equipeId: l.equipeId })));
  const gens = await prisma.personnel.findMany({ where: { id: { in: tous.map((m) => m.personnelId) } }, include: { role: true } });
  const parId = new Map(gens.map((p) => [p.id, p]));
  const posteVoulu = { SUPERVISEUR: ['SUPERVISEUR', 'ADMIN'], CHAUFFEUR: ['CHAUFFEUR'], EBOUEUR: ['EBOUEUR'] } as const;
  // Un agent commercial : quelqu'un du bureau dont le rôle permet d'inscrire des abonnés.
  const estCommercial = (p: (typeof gens)[number]) => estAgentCommercial(p.poste, p.role?.droits);
  const vu = new Map<string, string>();
  for (const m of tous) {
    const p = parId.get(m.personnelId);
    if (!p || !p.actif) throw new ErreurMetier(404, 'Une des personnes choisies est introuvable ou inactive.');
    if (m.role === 'COMMERCIAL' ? !estCommercial(p) : !(posteVoulu[m.role] as readonly string[]).includes(p.poste)) {
      throw new ErreurMetier(400, `${p.nom} n’est pas ${LIBELLE_ROLE[m.role]} : choisissez quelqu’un de ce poste.`);
    }
    const autre = vu.get(m.personnelId);
    if (autre && autre !== m.equipeId) throw new ErreurMetier(409, `${p.nom} est mis(e) dans ${nomEquipe.get(autre)} et dans ${nomEquipe.get(m.equipeId)}.`);
    vu.set(m.personnelId, m.equipeId);
  }
  const ailleurs = await prisma.affectationMembre.findFirst({
    where: { date: jour, personnelId: { in: tous.map((m) => m.personnelId) }, affectation: { equipeId: { notIn: ids } } },
    include: { personnel: { select: { nom: true } }, affectation: { select: { equipe: { select: { nom: true } } } } },
  });
  if (ailleurs) throw new ErreurMetier(409, `${ailleurs.personnel.nom} est déjà affecté(e) à ${ailleurs.affectation.equipe.nom} ce jour-là.`);

  // les vehicules : disponibles, un seul par equipe ce jour-la
  const vehiculeIds = parLigne.map((l) => l.vehiculeId).filter((v): v is string => Boolean(v));
  const vehicules = await prisma.vehiculeParc.findMany({ where: { id: { in: vehiculeIds } } });
  const vehicule = new Map(vehicules.map((v) => [v.id, v]));
  const vehiculeVu = new Map<string, string>();
  for (const l of parLigne) {
    if (!l.vehiculeId) continue;
    const v = vehicule.get(l.vehiculeId);
    if (!v) throw new ErreurMetier(404, 'Véhicule introuvable.');
    if (v.statut !== 'DISPONIBLE') throw new ErreurMetier(409, `${v.nom} est ${LIBELLE_STATUT[v.statut]} : choisissez un autre véhicule.`);
    const autre = vehiculeVu.get(v.id);
    if (autre) throw new ErreurMetier(409, `${v.nom} est choisi pour ${nomEquipe.get(autre)} et pour ${nomEquipe.get(l.equipeId)}.`);
    vehiculeVu.set(v.id, l.equipeId);
  }
  if (vehiculeIds.length) {
    const pris = await prisma.affectation.findFirst({
      where: { date: jour, vehiculeId: { in: vehiculeIds }, equipeId: { notIn: ids } },
      include: { equipe: { select: { nom: true } }, vehicule: { select: { nom: true } } },
    });
    if (pris) throw new ErreurMetier(409, `${pris.vehicule?.nom} est déjà affecté à ${pris.equipe.nom} ce jour-là.`);
  }

  const existantes = await prisma.affectation.findMany({ where: { date: jour, equipeId: { in: ids } }, include: { membres: true } });
  const existante = new Map(existantes.map((a) => [a.equipeId, a]));

  return prisma.$transaction(async (tx) => {
    // On libère d'abord personnes et véhicules des équipes concernées : ils peuvent passer de l'une à l'autre.
    if (existantes.length) {
      await tx.affectationMembre.deleteMany({ where: { affectationId: { in: existantes.map((a) => a.id) } } });
      await tx.affectation.updateMany({ where: { id: { in: existantes.map((a) => a.id) } }, data: { vehiculeId: null } });
    }
    const resultats: Array<{ equipeId: string; id: string | null }> = [];
    for (const l of parLigne) {
      const avant = existante.get(l.equipeId);
      if (!l.vehiculeId && l.membres.length === 0) {
        if (avant) await tx.affectation.delete({ where: { id: avant.id } });
        resultats.push({ equipeId: l.equipeId, id: null });
        continue;
      }
      const memeVehicule = avant ? avant.vehiculeId === l.vehiculeId : false;
      const anciens = new Map((avant?.membres ?? []).map((m) => [m.personnelId, m]));
      const garde = (id: string, role: string) => {
        const m = anciens.get(id);
        return memeVehicule && m && m.role === role ? m.prevenuLe : null;
      };
      const a = avant
        ? await tx.affectation.update({ where: { id: avant.id }, data: { vehiculeId: l.vehiculeId } })
        : await tx.affectation.create({ data: { date: jour, equipeId: l.equipeId, vehiculeId: l.vehiculeId } });
      if (l.membres.length) {
        await tx.affectationMembre.createMany({
          data: l.membres.map((m) => ({ affectationId: a.id, personnelId: m.personnelId, role: m.role, date: jour, prevenuLe: garde(m.personnelId, m.role) })),
        });
      }
      resultats.push({ equipeId: l.equipeId, id: a.id });
    }
    return resultats;
  });
}

/**
 * Reprend le planning d'un jour sur un autre. Ce qui n'est plus possible (vehicule en panne,
 * personne inactive ou deja prise) est laisse de cote et signale. Avec `remplacer`, le jour vise
 * devient la copie du jour de depart ; sinon ses equipes deja planifiees sont gardees telles quelles.
 */
async function copierJour(depuis: string, date: string, remplacer = false) {
  const jour = minuit(date);
  const source = await prisma.affectation.findMany({
    where: { date: minuit(depuis) },
    include: { equipe: { select: { nom: true } }, membres: { include: { personnel: { select: { nom: true, actif: true } } } } },
  });
  // Remplacer : le jour devient la copie exacte du jour de départ (ses autres équipes sont retirées).
  if (remplacer) await prisma.affectation.deleteMany({ where: { date: jour } });
  const [dejaLa, vehicules] = await Promise.all([
    prisma.affectation.findMany({ where: { date: jour }, select: { equipeId: true } }),
    prisma.vehiculeParc.findMany({ select: { id: true, nom: true, statut: true } }),
  ]);
  const occupees = new Set(dejaLa.map((a) => a.equipeId));
  const vehicule = new Map(vehicules.map((v) => [v.id, v]));
  const vehiculesPris = new Set((await prisma.affectation.findMany({ where: { date: jour, vehiculeId: { not: null } }, select: { vehiculeId: true } })).map((a) => a.vehiculeId));
  const gensPris = new Set((await prisma.affectationMembre.findMany({ where: { date: jour }, select: { personnelId: true } })).map((m) => m.personnelId));

  let copiees = 0;
  const ignores: string[] = [];
  for (const a of source) {
    if (occupees.has(a.equipeId)) {
      ignores.push(`${a.equipe.nom} : déjà planifiée`);
      continue;
    }
    const v = a.vehiculeId ? vehicule.get(a.vehiculeId) : undefined;
    let vehiculeId: string | null = null;
    if (v) {
      if (v.statut !== 'DISPONIBLE') ignores.push(`${a.equipe.nom} : ${v.nom} est ${LIBELLE_STATUT[v.statut]}, véhicule laissé vide`);
      else if (vehiculesPris.has(v.id)) ignores.push(`${a.equipe.nom} : ${v.nom} est déjà pris, véhicule laissé vide`);
      else vehiculeId = v.id;
    }
    const membres = a.membres.filter((m) => {
      if (!m.personnel.actif) {
        ignores.push(`${a.equipe.nom} : ${m.personnel.nom} n’est plus actif`);
        return false;
      }
      if (gensPris.has(m.personnelId)) {
        ignores.push(`${a.equipe.nom} : ${m.personnel.nom} est déjà affecté(e) ailleurs`);
        return false;
      }
      return true;
    });
    if (!vehiculeId && membres.length === 0) continue;
    if (vehiculeId) vehiculesPris.add(vehiculeId);
    for (const m of membres) gensPris.add(m.personnelId);
    await prisma.affectation.create({
      data: {
        date: jour,
        equipeId: a.equipeId,
        vehiculeId,
        membres: { create: membres.map((m) => ({ personnelId: m.personnelId, role: m.role, date: jour })) },
      },
    });
    copiees += 1;
  }
  return { copiees, ignores };
}

/**
 * Planning du jour : pour chaque equipe, quel vehicule et qui y est. Les superviseurs le composent,
 * le publient (SMS aux personnes concernees), et l'application terrain le montre a chacun.
 * Un jour passe ne se modifie plus : c'est l'historique de ce qui s'est vraiment passe.
 */
export async function planningGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('planning.gerer') };

  const exigerJourModifiable = (date: string) => {
    if (date < aujourdhui()) throw new ErreurMetier(409, 'Un jour passé ne se modifie plus.');
  };

  app.get('/planning', chef, async (request, reply) => {
    const { date } = lire(z.object({ date: dateSchema }), request.query);
    const jour = minuit(date);
    const iso = jourIso(date);

    const [equipes, vehicules, personnel, affectations] = await Promise.all([
      prisma.equipe.findMany({
        where: { archiveeLe: null },
        orderBy: { nom: 'asc' },
        include: { membres: { where: { actif: true }, select: { id: true, nom: true, poste: true } }, vehiculeParc: { select: { id: true, nom: true } } },
      }),
      prisma.vehiculeParc.findMany({ orderBy: { nom: 'asc' } }),
      prisma.personnel.findMany({
        where: {
          actif: true,
          OR: [
            { poste: { in: ['ADMIN', 'SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR'] } },
            // agents commerciaux : leur rôle permet d'inscrire des abonnés
            { poste: { in: ['BUREAU', 'RECOUVREMENT'] }, role: { droits: { has: 'abonnes.inscrire' } } },
          ],
        },
        orderBy: { nom: 'asc' },
        select: { id: true, nom: true, poste: true, equipeId: true, role: { select: { droits: true } } },
      }),
      prisma.affectation.findMany({
        where: { date: jour },
        include: { membres: { include: { personnel: { select: { id: true, nom: true, actif: true } } } }, sortie: true },
      }),
    ]);

    const parEquipe = new Map(affectations.map((a) => [a.equipeId, a]));
    const vehiculeDe = new Map(vehicules.map((v) => [v.id, v]));
    const utilise = new Map(affectations.filter((a) => a.vehiculeId).map((a) => [a.vehiculeId as string, a.equipeId]));
    const affecteA = new Map(affectations.flatMap((a) => a.membres.map((m) => [m.personnelId, a.equipeId] as const)));

    return reply.send({
      data: {
        date,
        passe: date < aujourdhui(),
        equipes: equipes.map((e) => {
          const a = parEquipe.get(e.id);
          const alertes: string[] = [];
          const v = a?.vehiculeId ? vehiculeDe.get(a.vehiculeId) : undefined;
          if (a) {
            if (!v) alertes.push('Pas de véhicule');
            else {
              if (v.statut !== 'DISPONIBLE') alertes.push(`${v.nom} est ${LIBELLE_STATUT[v.statut]}`);
              if (v.assuranceLe && v.assuranceLe < jour) alertes.push(`Assurance de ${v.nom} expirée`);
              if (v.controleLe && v.controleLe < jour) alertes.push(`Contrôle technique de ${v.nom} expiré`);
            }
            if (!a.membres.some((m) => m.role === 'CHAUFFEUR')) alertes.push('Pas de chauffeur');
            if (!a.membres.some((m) => m.role === 'EBOUEUR')) alertes.push('Pas d’éboueur');
            for (const m of a.membres) if (!m.personnel.actif) alertes.push(`${m.personnel.nom} n’est plus actif`);
          }
          return {
            id: e.id,
            nom: e.nom,
            vehiculeHabituel: e.vehicule,
            vehiculeParcHabituel: e.vehiculeParc,
            travaille: e.jours.includes(iso),
            membresHabituels: e.membres,
            affectation: a
              ? {
                  id: a.id,
                  vehicule: v ? { id: v.id, nom: v.nom, type: v.type, statut: v.statut } : null,
                  membres: a.membres.map((m) => ({ id: m.personnelId, nom: m.personnel.nom, role: m.role, prevenu: m.prevenuLe !== null })),
                  publieLe: a.publieLe,
                  aPrevenir: a.membres.filter((m) => m.prevenuLe === null).length,
                  sortie: a.sortie
                    ? {
                        departLe: a.sortie.departLe,
                        retourLe: a.sortie.retourLe,
                        kmDepart: a.sortie.kmDepart,
                        kmRetour: a.sortie.kmRetour,
                        carburantDepart: a.sortie.carburantDepart,
                        carburantRetour: a.sortie.carburantRetour,
                        controlesRates: Object.entries((a.sortie.checklist ?? {}) as Record<string, boolean>).filter(([, ok]) => !ok).map(([k]) => k),
                      }
                    : null,
                  alertes,
                }
              : null,
          };
        }),
        vehicules: vehicules.map((v) => ({ id: v.id, nom: v.nom, type: v.type, statut: v.statut, equipeId: utilise.get(v.id) ?? null })),
        personnel: personnel.map((p) => ({
          id: p.id,
          nom: p.nom,
          poste: p.poste,
          commercial: estAgentCommercial(p.poste, p.role?.droits),
          equipeHabituelle: p.equipeId,
          equipeId: affecteA.get(p.id) ?? null,
        })),
      },
    });
  });

  /** Compose (ou remplace) l'affectation d'une equipe pour un jour. Tout vide : l'affectation disparait. */
  app.put<{ Params: { date: string; equipeId: string } }>('/planning/:date/:equipeId', chef, async (request, reply) => {
    const date = lire(dateSchema, request.params.date);
    exigerJourModifiable(date);
    const c = lire(corpsAffectation, request.body);
    const [r] = await enregistrerJour(date, [{ ...c, equipeId: request.params.equipeId }]);
    return reply.send({ data: r!.id ? { id: r!.id } : { supprimee: true } });
  });

  /** Tableau du jour : toutes les equipes enregistrees d'un coup, en une transaction. */
  app.put<{ Params: { date: string } }>('/planning/:date', chef, async (request, reply) => {
    const date = lire(dateSchema, request.params.date);
    exigerJourModifiable(date);
    const { equipes } = lire(z.object({ equipes: z.array(corpsAffectation.extend({ equipeId: z.string().min(1) })).min(1).max(100) }), request.body);
    if (new Set(equipes.map((e) => e.equipeId)).size !== equipes.length) throw new ErreurMetier(400, 'Une équipe apparaît deux fois.');
    const r = await enregistrerJour(date, equipes);
    return reply.send({ data: { enregistrees: r.filter((x) => x.id).length, videes: r.filter((x) => !x.id).length } });
  });

  app.delete<{ Params: { date: string; equipeId: string } }>('/planning/:date/:equipeId', chef, async (request, reply) => {
    const date = lire(dateSchema, request.params.date);
    exigerJourModifiable(date);
    await prisma.affectation.deleteMany({ where: { date: minuit(date), equipeId: request.params.equipeId } });
    return reply.send({ data: { supprimee: true } });
  });

  /** Reprend le planning d'un autre jour (hier, la semaine derniere) sur ce jour. */
  app.post<{ Params: { date: string } }>('/planning/:date/copier', chef, async (request, reply) => {
    const date = lire(dateSchema, request.params.date);
    exigerJourModifiable(date);
    const { depuis } = lire(z.object({ depuis: dateSchema }), request.body);
    if (depuis === date) throw new ErreurMetier(400, 'Choisissez un autre jour à copier.');
    return reply.send({ data: await copierJour(depuis, date) });
  });

  /** Applique le planning de ce jour à d'autres jours (toute la semaine, un mois…). */
  app.post<{ Params: { date: string } }>('/planning/:date/dupliquer', chef, async (request, reply) => {
    const date = lire(dateSchema, request.params.date);
    const { vers, remplacer } = lire(z.object({ vers: z.array(dateSchema).min(1).max(62), remplacer: z.boolean().default(false) }), request.body);
    const cibles = [...new Set(vers)].filter((d) => d !== date).sort();
    if (cibles.some((d) => d < aujourdhui())) throw new ErreurMetier(409, 'Un jour passé ne se modifie plus : choisissez des jours à venir.');
    if ((await prisma.affectation.count({ where: { date: minuit(date) } })) === 0) {
      throw new ErreurMetier(409, 'Rien à appliquer : aucune équipe n’est planifiée ce jour-là.');
    }
    const jours = [];
    for (const d of cibles) jours.push({ date: d, ...(await copierJour(date, d, remplacer)) });
    return reply.send({ data: { jours } });
  });

  /** Publie le jour : l'application terrain le montre, et chaque personne a prevenir recoit un SMS. */
  app.post<{ Params: { date: string } }>('/planning/:date/publier', chef, async (request, reply) => {
    const date = lire(dateSchema, request.params.date);
    exigerJourModifiable(date);
    const jour = minuit(date);
    const affectations = await prisma.affectation.findMany({
      where: { date: jour },
      include: { equipe: { select: { nom: true } }, vehicule: { select: { nom: true } }, membres: { include: { personnel: { select: { id: true, nom: true, telephone: true } } } } },
    });
    if (affectations.length === 0) throw new ErreurMetier(409, 'Rien à publier : aucune équipe n’est planifiée ce jour-là.');

    const d = minuit(date);
    const quand = `${JOURS[d.getUTCDay()]} ${date.slice(8, 10)}/${date.slice(5, 7)}`;
    let envoyes = 0;
    const echecs: string[] = [];
    const config = await lireConfigCanaux();

    for (const a of affectations) {
      await prisma.affectation.update({ where: { id: a.id }, data: { publieLe: a.publieLe ?? new Date() } });
      await Promise.all(
        a.membres
          .filter((m) => m.prevenuLe === null)
          .map(async (m) => {
            const texte = `BENIME : ${quand}, vous etes ${LIBELLE_ROLE[m.role]} de ${a.equipe.nom}${a.vehicule ? `, vehicule ${a.vehicule.nom}` : ''}. Details dans l'application BENIME.`;
            const r = await prevenirPersonnel(m.personnel, 'planning', texte, config);
            if (r.envoye) {
              envoyes += 1;
              await prisma.affectationMembre.update({ where: { id: m.id }, data: { prevenuLe: new Date() } });
            } else {
              echecs.push(m.personnel.nom);
            }
          }),
      );
    }
    return reply.send({ data: { equipes: affectations.length, envoyes, echecs } });
  });
}
