import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerDroit } from '../../lib/acces.js';
import { lire } from '../../lib/erreurs.js';
import { deviseParDefaut } from './devises.js';
import { prisma } from '../../prisma.js';
import { regrouperParDevise, type GroupeDevise } from './paiements.js';
import { classeurRapport } from './rapport-excel.js';

/**
 * Rapport du mois pour la direction : encaissements, passages en plus (payés et restant à payer),
 * abonnés ajoutés, évacuations. Réservé aux montants globaux (« finances.voir »).
 * Les mois sont ceux de Kinshasa (UTC+1).
 */
const KIN = 3600 * 1000;

/** Début et fin (exclue) d'un mois de Kinshasa, en UTC. */
function bornes(mois: string) {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  return {
    debut: new Date(Date.UTC(a, m - 1, 1) - KIN),
    fin: new Date(Date.UTC(a, m, 1) - KIN),
  };
}
const moisPrecedent = (mois: string) => {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(a, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const moisCourant = () => new Date(Date.now() + KIN).toISOString().slice(0, 7);

const requeteMois = z.object({
  mois: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois : AAAA-MM')
    .optional(),
});

/** Tout le rapport d'un mois. `debiteurs` : combien d'abonnés lister dans « qui doit encore payer » (tous pour l'export). */
export async function calculerRapport(mois: string, debiteurs = 15) {
  const { debut, fin } = bornes(mois);
  const precedent = bornes(moisPrecedent(mois));
  const recu = { statut: 'RECU' as const, modifieLe: { gte: debut, lt: fin } };

  const [total, totalPrecedent, parMode, parObjet, groupesDevise, recus, demandes, restants, nouveaux, actifs, passages, devise] = await Promise.all([
    prisma.paiement.aggregate({
      _sum: { montant: true },
      _count: { _all: true },
      where: recu,
    }),
    prisma.paiement.aggregate({
      _sum: { montant: true },
      where: {
        statut: 'RECU',
        modifieLe: { gte: precedent.debut, lt: precedent.fin },
      },
    }),
    prisma.paiement.groupBy({
      by: ['mode'],
      _sum: { montant: true },
      _count: { _all: true },
      where: recu,
    }),
    prisma.paiement.groupBy({
      by: ['objet'],
      _sum: { montant: true },
      _count: { _all: true },
      where: recu,
    }),
    prisma.paiement.groupBy({
      by: ['deviseCode'],
      _sum: { montant: true, montantDevise: true },
      _count: { _all: true },
      where: recu,
    }),
    prisma.paiement.findMany({
      where: recu,
      select: { montant: true, modifieLe: true },
    }),
    // Passages en plus demandés dans le mois (hors annulés).
    prisma.demandeCollecte.findMany({
      where: { creeLe: { gte: debut, lt: fin }, statut: { not: 'ANNULEE' } },
      select: { reglement: true, cout: true, statut: true, regleeLe: true },
    }),
    // Ce qui reste à payer aujourd'hui, tous mois confondus : passages faits, payés plus tard.
    prisma.demandeCollecte.findMany({
      where: {
        statut: 'TERMINEE',
        regleeLe: null,
        reglement: { not: 'CREDIT' },
      },
      select: {
        cout: true,
        reglement: true,
        rappels: true,
        creeLe: true,
        menage: {
          select: { id: true, nom: true, code: true, telephone: true },
        },
      },
    }),
    prisma.menage.findMany({
      where: { creeLe: { gte: debut, lt: fin } },
      orderBy: { creeLe: 'asc' },
      select: {
        code: true,
        nom: true,
        telephone: true,
        creeLe: true,
        formule: true,
        statut: true,
        inscritParId: true,
        inscritPar: { select: { nom: true } },
        commune: { select: { nom: true } },
      },
    }),
    prisma.menage.count({ where: { statut: 'ACTIF' } }),
    prisma.passage.groupBy({
      by: ['statut'],
      _count: { _all: true },
      where: { date: { gte: debut, lt: fin } },
    }),
    deviseParDefaut(),
  ]);
  // Natures des déchets collectés : combien de collectes (et de sacs) pour chacune.
  const collectes = await prisma.passage.findMany({
    where: {
      date: { gte: debut, lt: fin },
      resultat: 'COLLECTE',
      statut: { in: ['FAIT', 'VALIDE'] },
    },
    select: { natures: true, nbSacs: true, poidsKg: true, tri: true },
  });
  const natures = await prisma.natureDechet.findMany({
    orderBy: [{ ordre: 'asc' }, { nomFr: 'asc' }],
    select: { id: true, nomFr: true, nomEn: true },
  });
  const parNature = natures
    .map((n) => {
      const l = collectes.filter((c) => c.natures.includes(n.id));
      return {
        id: n.id,
        nomFr: n.nomFr,
        nomEn: n.nomEn,
        collectes: l.length,
        sacs: l.reduce((t, c) => t + (c.nbSacs ?? 0), 0),
        poidsKg: Math.round(l.reduce((t, c) => t + (c.poidsKg ?? 0), 0) * 10) / 10,
      };
    })
    .filter((n) => n.collectes > 0)
    .sort((a, b) => b.collectes - a.collectes);

  // Encaissements par jour du mois.
  const jours = Math.round((fin.getTime() - debut.getTime()) / (24 * KIN));
  const parJour = Array.from({ length: jours }, (_, i) => ({
    jour: i + 1,
    montant: 0,
  }));
  for (const p of recus) {
    const j = new Date(p.modifieLe.getTime() + KIN).getUTCDate();
    parJour[j - 1]!.montant += p.montant;
  }

  const modes = ['CREDIT', 'APRES_PASSAGE', 'FIN_DE_MOIS'] as const;
  const parReglement = modes.map((reglement) => {
    const l = demandes.filter((d) => d.reglement === reglement);
    const payes = l.filter((d) => d.regleeLe);
    const faitsNonPayes = l.filter((d) => !d.regleeLe && d.statut === 'TERMINEE');
    return {
      reglement,
      nombre: l.length,
      montant: l.reduce((t, d) => t + d.cout, 0),
      payes: payes.length,
      montantPaye: payes.reduce((t, d) => t + d.cout, 0),
      aPayer: faitsNonPayes.reduce((t, d) => t + d.cout, 0),
      aVenir: l.filter((d) => !d.regleeLe && d.statut !== 'TERMINEE').reduce((t, d) => t + d.cout, 0),
    };
  });

  const parAbonne = new Map<
    string,
    {
      id: string;
      nom: string;
      code: string;
      telephone: string;
      montant: number;
      nombre: number;
      finDeMois: number;
      rappels: number;
      depuis: Date;
    }
  >();
  for (const r of restants) {
    const a = parAbonne.get(r.menage.id) ?? {
      ...r.menage,
      montant: 0,
      nombre: 0,
      finDeMois: 0,
      rappels: 0,
      depuis: r.creeLe,
    };
    a.montant += r.cout;
    a.nombre++;
    if (r.reglement === 'FIN_DE_MOIS') a.finDeMois += r.cout;
    a.rappels = Math.max(a.rappels, r.rappels);
    if (r.creeLe < a.depuis) a.depuis = r.creeLe;
    parAbonne.set(r.menage.id, a);
  }
  const compter = <K extends string>(cles: K[]) => {
    const m = new Map<K, number>();
    for (const k of cles) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m.entries()].map(([cle, nombre]) => ({ cle, nombre })).sort((a, b) => b.nombre - a.nombre);
  };
  const nPassage = (s: string) => passages.find((p) => p.statut === s)?._count._all ?? 0;

  return {
    mois,
    devise: {
      code: devise.code,
      symbole: devise.symbole,
      taux: devise.taux,
      decimales: devise.decimales,
    },
    encaissements: {
      total: total._sum.montant ?? 0,
      nombre: total._count._all,
      moisPrecedent: totalPrecedent._sum.montant ?? 0,
      parMode: parMode
        .map((g) => ({
          cle: g.mode,
          montant: g._sum.montant ?? 0,
          nombre: g._count._all,
        }))
        .sort((a, b) => b.montant - a.montant),
      parObjet: parObjet
        .map((g) => ({
          cle: g.objet,
          montant: g._sum.montant ?? 0,
          nombre: g._count._all,
        }))
        .sort((a, b) => b.montant - a.montant),
      parDevise: regrouperParDevise(groupesDevise as GroupeDevise[]),
      parJour,
    },
    passagesEnPlus: {
      nombre: demandes.length,
      montant: demandes.reduce((t, d) => t + d.cout, 0),
      parReglement,
      // Aujourd'hui, tous mois confondus.
      restant: {
        montant: restants.reduce((t, r) => t + r.cout, 0),
        nombre: restants.length,
        abonnes: [...parAbonne.values()].sort((a, b) => b.montant - a.montant).slice(0, debiteurs),
        nombreAbonnes: parAbonne.size,
      },
    },
    abonnes: {
      nouveaux: nouveaux.length,
      mensuels: nouveaux.filter((m) => m.formule === 'MENSUELLE').length,
      parPassage: nouveaux.filter((m) => m.formule === 'PAR_PASSAGE').length,
      enLigne: nouveaux.filter((m) => !m.inscritParId).length,
      parEquipe: nouveaux.filter((m) => m.inscritParId).length,
      aValider: nouveaux.filter((m) => m.statut === 'A_VALIDER').length,
      parCommune: compter(nouveaux.map((m) => m.commune.nom)).slice(0, 8),
      actifs,
      // Le détail, pour l'export Excel.
      liste: nouveaux.map((m) => ({
        code: m.code,
        nom: m.nom,
        telephone: m.telephone,
        creeLe: m.creeLe,
        formule: m.formule,
        statut: m.statut,
        commune: m.commune.nom,
        inscritPar: m.inscritPar?.nom ?? null,
      })),
    },
    evacuations: {
      valides: nPassage('VALIDE'),
      faits: nPassage('FAIT'),
      refuses: nPassage('REFUSE'),
      aFaire: nPassage('A_FAIRE'),
    },
    dechets: {
      collectes: collectes.length,
      sacs: collectes.reduce((t, c) => t + (c.nbSacs ?? 0), 0),
      sansNature: collectes.filter((c) => c.natures.length === 0).length,
      // Poids noté (estimé ou pesé) et déchets remis triés ou en vrac.
      poidsKg: Math.round(collectes.reduce((t, c) => t + (c.poidsKg ?? 0), 0) * 10) / 10,
      avecPoids: collectes.filter((c) => c.poidsKg != null).length,
      tries: collectes.filter((c) => c.tri === 'TRIES').length,
      enVrac: collectes.filter((c) => c.tri === 'EN_VRAC').length,
      parNature,
    },
  };
}

export type Rapport = Awaited<ReturnType<typeof calculerRapport>>;

export async function rapportGestion(app: FastifyInstance) {
  app.get('/rapport', { preHandler: exigerDroit('finances.voir') }, async (request, reply) => {
    const { mois = moisCourant() } = lire(requeteMois, request.query);
    return reply.send({ data: await calculerRapport(mois) });
  });

  /** Le même rapport en classeur Excel (une feuille par partie ; tous les abonnés qui doivent payer). */
  app.get('/rapport/excel', { preHandler: exigerDroit('finances.voir') }, async (request, reply) => {
    const { mois = moisCourant(), langue } = lire(requeteMois.extend({ langue: z.enum(['fr', 'en']).optional() }), request.query);
    const r = await calculerRapport(mois, 10_000);
    const fichier = await classeurRapport(r, langue ?? 'fr');
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="benime-rapport-${mois}.xlsx"`)
      .header('Cache-Control', 'no-store')
      .send(fichier);
  });
}
