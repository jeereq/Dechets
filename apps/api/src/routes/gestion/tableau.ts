import type { FastifyInstance } from 'fastify';
import { prisma } from '../../prisma.js';
import { echeancesParc } from '../../lib/entretien.js';
import { deviseParDefaut } from './devises.js';

export async function tableauGestion(app: FastifyInstance) {
  /** Les chiffres du jour : ce qui demande une action d'abord. */
  app.get('/tableau', async (_request, reply) => {
    const maintenant = new Date();
    const aujourdhuiMinuit = new Date(`${new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10)}T00:00:00.000Z`);
    const jourSemaine = aujourdhuiMinuit.getUTCDay() === 0 ? 7 : aujourdhuiMinuit.getUTCDay();
    const debutMois = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), 1));
    const il7Jours = new Date(maintenant.getTime() - 6 * 24 * 3600 * 1000);
    il7Jours.setUTCHours(0, 0, 0, 0);

    const [
      menagesActifs,
      demandesARecevoir,
      demandesPlanifiees,
      passagesAValider,
      paiementsARapprocher,
      encaisseMois,
      communesOuvertes,
      leadsEnAttente,
      contactsATraiter,
      comptesAValider,
      creditTotal,
      recents,
      dernieresDemandes,
      devise,
      vehiculesEnPanne,
      planifiees,
      equipesDuJour,
      incidentsOuverts,
      echeances,
    ] = await Promise.all([
      prisma.menage.count({ where: { statut: 'ACTIF' } }),
      prisma.demandeCollecte.count({ where: { statut: 'RECUE' } }),
      prisma.demandeCollecte.count({ where: { statut: 'PLANIFIEE' } }),
      prisma.passage.count({ where: { statut: 'FAIT' } }),
      prisma.paiement.count({ where: { statut: 'A_RAPPROCHER' } }),
      prisma.paiement.aggregate({ _sum: { montant: true }, where: { statut: 'RECU', modifieLe: { gte: debutMois } } }),
      prisma.commune.count({ where: { statut: 'OUVERTE' } }),
      prisma.lead.count({ where: { prevenuLe: null } }).then(async (n) => n + (await prisma.menage.count({ where: { attendOuverture: true } }))),
      prisma.messageContact.count({ where: { traiteLe: null } }),
      prisma.menage.count({ where: { statut: 'A_VALIDER' } }),
      prisma.menage.aggregate({ _sum: { credit: true } }),
      prisma.paiement.findMany({
        where: { statut: 'RECU', modifieLe: { gte: il7Jours } },
        select: { montant: true, modifieLe: true },
      }),
      prisma.demandeCollecte.findMany({
        where: { statut: 'RECUE' },
        orderBy: { creeLe: 'asc' },
        take: 6,
        include: { menage: { select: { nom: true, code: true, avenue: true, commune: { select: { nom: true } } } } },
      }),
      deviseParDefaut(),
      prisma.vehiculeParc.count({ where: { statut: { in: ['EN_PANNE', 'EN_ENTRETIEN'] } } }),
      prisma.affectation.findMany({
        where: { date: aujourdhuiMinuit },
        select: { equipeId: true, vehiculeId: true, membres: { select: { role: true } } },
      }),
      prisma.equipe.findMany({ where: { jours: { has: jourSemaine } }, select: { id: true } }),
      prisma.incident.count({ where: { statut: 'OUVERT' } }),
      echeancesParc(),
    ]);

    // Les equipes qui travaillent aujourd'hui sans planning complet (vehicule, chauffeur, au moins un eboueur).
    const complete = new Set(
      planifiees
        .filter((a) => a.vehiculeId && a.membres.some((m) => m.role === 'CHAUFFEUR') && a.membres.some((m) => m.role === 'EBOUEUR'))
        .map((a) => a.equipeId),
    );
    const equipesIncompletes = equipesDuJour.filter((e) => !complete.has(e.id)).length;

    // Encaissements des sept derniers jours, un total par jour.
    const parJour = new Map<string, number>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(il7Jours.getTime() + i * 24 * 3600 * 1000);
      parJour.set(d.toISOString().slice(0, 10), 0);
    }
    for (const p of recents) {
      const cle = p.modifieLe.toISOString().slice(0, 10);
      if (parJour.has(cle)) parJour.set(cle, (parJour.get(cle) ?? 0) + p.montant);
    }

    return reply.send({
      data: {
        menagesActifs,
        demandesARecevoir,
        demandesPlanifiees,
        passagesAValider,
        paiementsARapprocher,
        encaisseMois: encaisseMois._sum.montant ?? 0,
        communesOuvertes,
        leadsEnAttente,
        contactsATraiter,
        comptesAValider,
        creditTotal: creditTotal._sum.credit ?? 0,
        vehiculesEnPanne,
        incidentsOuverts,
        entretiensAPrevoir: echeances.length,
        equipesIncompletes,
        // Les montants ci-dessus sont en francs ; le tableau de bord les convertit avec ce taux.
        devise: { code: devise.code, symbole: devise.symbole, taux: devise.taux, decimales: devise.decimales },
        serie: [...parJour.entries()].map(([date, montant]) => ({ date, montant })),
        dernieresDemandes: dernieresDemandes.map((d) => ({
          id: d.id,
          reference: d.reference,
          type: d.type,
          dateSouhaitee: d.dateSouhaitee,
          creeLe: d.creeLe,
          menage: d.menage,
        })),
      },
    });
  });
}
