import type { FastifyInstance } from 'fastify';
import type { Droit } from '@benime/shared';
import { aDroit } from '../../lib/acces.js';
import { prisma } from '../../prisma.js';
import { echeancesParc } from '../../lib/entretien.js';
import { deviseParDefaut } from './devises.js';

export async function tableauGestion(app: FastifyInstance) {
  /**
   * Les chiffres du jour : ce qui demande une action d'abord. L'agent de recouvrement ne recoit que ce qui
   * concerne les abonnes et les paiements : le reste (demandes, planning, parc, messages) n'est meme pas lu.
   */
  app.get('/tableau', async (request, reply) => {
    // Chaque chiffre n'est lu que si le rôle a accès à la page correspondante.
    const si = <T>(droit: Droit, lire: () => Promise<T>, sinon: T): Promise<T> => (aDroit(request, droit) ? lire() : Promise.resolve(sinon));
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
      si('demandes.voir', () => prisma.demandeCollecte.count({ where: { statut: 'RECUE' } }), 0),
      si('demandes.voir', () => prisma.demandeCollecte.count({ where: { statut: 'PLANIFIEE' } }), 0),
      si('tournees.gerer', () => prisma.passage.count({ where: { statut: 'FAIT' } }), 0),
      si('paiements.rapprocher', () => prisma.paiement.count({ where: { statut: 'A_RAPPROCHER' } }), 0),
      si('finances.voir', () => prisma.paiement.aggregate({ _sum: { montant: true }, where: { statut: 'RECU', modifieLe: { gte: debutMois } } }), null),
      prisma.commune.count({ where: { statut: 'OUVERTE' } }),
      si('zones.voir', () => prisma.lead.count({ where: { prevenuLe: null } }).then(async (n) => n + (await prisma.menage.count({ where: { attendOuverture: true } }))), 0),
      si('zones.voir', () => prisma.messageContact.count({ where: { traiteLe: null } }), 0),
      si('abonnes.gerer', () => prisma.menage.count({ where: { statut: 'A_VALIDER' } }), 0),
      si('finances.voir', () => prisma.menage.aggregate({ _sum: { credit: true } }), null),
      si('finances.voir', () => prisma.paiement.findMany({
        where: { statut: 'RECU', modifieLe: { gte: il7Jours } },
        select: { montant: true, modifieLe: true },
      }), []),
      si(
        'demandes.voir',
        () =>
          prisma.demandeCollecte.findMany({
            where: { statut: 'RECUE' },
            orderBy: { creeLe: 'asc' },
            take: 6,
            include: { menage: { select: { nom: true, code: true, avenue: true, commune: { select: { nom: true } } } } },
          }),
        [],
      ),
      deviseParDefaut(),
      si('parc.gerer', () => prisma.vehiculeParc.count({ where: { statut: { in: ['EN_PANNE', 'EN_ENTRETIEN'] } } }), 0),
      si(
        'planning.gerer',
        () =>
          prisma.affectation.findMany({
            where: { date: aujourdhuiMinuit },
            select: { equipeId: true, vehiculeId: true, membres: { select: { role: true } } },
          }),
        [],
      ),
      si('planning.gerer', () => prisma.equipe.findMany({ where: { jours: { has: jourSemaine }, archiveeLe: null }, select: { id: true } }), []),
      si('parc.gerer', () => prisma.incident.count({ where: { statut: 'OUVERT' } }), 0),
      si('parc.gerer', () => echeancesParc(), []),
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
        // Montants globaux : seulement pour la direction et les rôles qui ont « finances.voir ».
        encaisseMois: encaisseMois ? (encaisseMois._sum.montant ?? 0) : null,
        communesOuvertes,
        leadsEnAttente,
        contactsATraiter,
        comptesAValider,
        creditTotal: creditTotal ? (creditTotal._sum.credit ?? 0) : null,
        vehiculesEnPanne,
        incidentsOuverts,
        entretiensAPrevoir: echeances.length,
        equipesIncompletes,
        // Les montants ci-dessus sont en francs ; le tableau de bord les convertit avec ce taux.
        devise: { code: devise.code, symbole: devise.symbole, taux: devise.taux, decimales: devise.decimales },
        serie: aDroit(request, 'finances.voir') ? [...parJour.entries()].map(([date, montant]) => ({ date, montant })) : null,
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
