import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../prisma.js';

/**
 * Journal des modifications du parc et des équipements.
 * Quand une personne autre que la direction (administrateur) modifie un véhicule, un entretien,
 * un plein, un équipement ou une remise, une ligne est ajoutée ; l'administrateur la voit
 * dans « Notifications » du back-office.
 */

type Regle = {
  methode: string;
  url: string;
  domaine: string;
  action: string;
  /** Ce sur quoi porte l'action (nom du véhicule, de l'équipement…), lu avant la modification. */
  detail?: (request: FastifyRequest) => Promise<string | null | undefined>;
};

type Corps = Record<string, unknown> | undefined;
const corpsDe = (r: FastifyRequest) => (r.body && typeof r.body === 'object' ? (r.body as Corps) : undefined);
const idDe = (r: FastifyRequest) => (r.params as { id?: string } | undefined)?.id ?? '';
const texte = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

const vehicule = async (id: unknown) =>
  typeof id === 'string' && id ? (await prisma.vehiculeParc.findUnique({ where: { id }, select: { nom: true } }))?.nom : null;
const typeEquipement = async (id: unknown) =>
  typeof id === 'string' && id ? (await prisma.typeEquipement.findUnique({ where: { id }, select: { nom: true } }))?.nom : null;
const personne = async (id: unknown) =>
  typeof id === 'string' && id ? (await prisma.personnel.findUnique({ where: { id }, select: { nom: true } }))?.nom : null;

const REGLES: Regle[] = [
  { methode: 'POST', url: '/gestion/vehicules', domaine: 'parc', action: 'Véhicule ajouté', detail: async (r) => texte(corpsDe(r)?.nom) },
  {
    methode: 'PATCH',
    url: '/gestion/vehicules/:id',
    domaine: 'parc',
    action: 'Véhicule modifié',
    detail: async (r) => vehicule(idDe(r)),
  },
  { methode: 'DELETE', url: '/gestion/vehicules/:id', domaine: 'parc', action: 'Véhicule supprimé', detail: async (r) => vehicule(idDe(r)) },
  { methode: 'POST', url: '/gestion/entretiens', domaine: 'entretien', action: 'Entretien enregistré', detail: async (r) => vehicule(corpsDe(r)?.vehiculeId) },
  {
    methode: 'PATCH',
    url: '/gestion/entretiens/:id',
    domaine: 'entretien',
    action: 'Entretien modifié',
    detail: async (r) => (await prisma.entretien.findUnique({ where: { id: idDe(r) }, select: { vehicule: { select: { nom: true } } } }))?.vehicule.nom,
  },
  {
    methode: 'DELETE',
    url: '/gestion/entretiens/:id',
    domaine: 'entretien',
    action: 'Entretien supprimé',
    detail: async (r) => (await prisma.entretien.findUnique({ where: { id: idDe(r) }, select: { vehicule: { select: { nom: true } } } }))?.vehicule.nom,
  },
  { methode: 'POST', url: '/gestion/carburant', domaine: 'carburant', action: 'Plein enregistré', detail: async (r) => vehicule(corpsDe(r)?.vehiculeId) },
  {
    methode: 'PATCH',
    url: '/gestion/carburant/:id',
    domaine: 'carburant',
    action: 'Plein modifié',
    detail: async (r) => (await prisma.achatCarburant.findUnique({ where: { id: idDe(r) }, select: { vehicule: { select: { nom: true } } } }))?.vehicule.nom,
  },
  {
    methode: 'DELETE',
    url: '/gestion/carburant/:id',
    domaine: 'carburant',
    action: 'Plein supprimé',
    detail: async (r) => (await prisma.achatCarburant.findUnique({ where: { id: idDe(r) }, select: { vehicule: { select: { nom: true } } } }))?.vehicule.nom,
  },
  { methode: 'POST', url: '/gestion/incidents/:id/resoudre', domaine: 'parc', action: 'Panne ou incident résolu', detail: async (r) => (await prisma.incident.findUnique({ where: { id: idDe(r) }, select: { description: true } }))?.description },
  { methode: 'POST', url: '/gestion/equipements/types', domaine: 'equipements', action: 'Équipement ajouté', detail: async (r) => texte(corpsDe(r)?.nom) },
  { methode: 'PATCH', url: '/gestion/equipements/types/:id', domaine: 'equipements', action: 'Équipement modifié', detail: async (r) => typeEquipement(idDe(r)) },
  { methode: 'DELETE', url: '/gestion/equipements/types/:id', domaine: 'equipements', action: 'Équipement supprimé', detail: async (r) => typeEquipement(idDe(r)) },
  {
    methode: 'POST',
    url: '/gestion/equipements/dotations',
    domaine: 'equipements',
    action: 'Équipement remis',
    detail: async (r) => {
      const c = corpsDe(r);
      const [t, p] = await Promise.all([typeEquipement(c?.typeId), personne(c?.personnelId)]);
      return t && p ? `${c?.quantite ?? 1} × ${t} → ${p}` : t;
    },
  },
  {
    methode: 'POST',
    url: '/gestion/equipements/dotations/:id/cloturer',
    domaine: 'equipements',
    action: 'Remise clôturée',
    detail: async (r) => {
      const d = await prisma.dotation.findUnique({ where: { id: idDe(r) }, select: { quantite: true, type: { select: { nom: true } }, personnel: { select: { nom: true } } } });
      const issue = texte(corpsDe(r)?.issue);
      return d ? `${d.quantite} × ${d.type.nom} · ${d.personnel.nom}${issue ? ` (${issue.toLowerCase()})` : ''}` : null;
    },
  },
  {
    methode: 'POST',
    url: '/gestion/equipements/ventes',
    domaine: 'equipements',
    action: 'Fournitures vendues',
    detail: async (r) => {
      const c = corpsDe(r);
      const t = await typeEquipement(c?.typeId);
      const code = texte(c?.menageCode);
      return t ? `${c?.quantite ?? 1} × ${t}${code ? ` → ${code.toUpperCase()}` : ''}` : null;
    },
  },
];

declare module 'fastify' {
  interface FastifyRequest {
    journal?: { regle: Regle; detail: string | null };
  }
}

/** À brancher sur le préfixe /gestion, après le contrôle d'accès. */
export function brancherJournal(app: FastifyInstance) {
  app.addHook('preHandler', async (request) => {
    const agent = request.agent;
    // La direction n'a pas besoin d'être prévenue de ce qu'elle fait elle-même (même en aperçu d'un rôle).
    if (!agent || agent.poste === 'ADMIN' || request.incarnation) return;
    const url = request.routeOptions.url ?? '';
    const regle = REGLES.find((r) => r.methode === request.method && r.url === url);
    if (!regle) return;
    let detail: string | null = null;
    try {
      detail = ((await regle.detail?.(request)) ?? null)?.slice(0, 160) ?? null;
    } catch {
      detail = null;
    }
    request.journal = { regle, detail };
  });

  app.addHook('onResponse', async (request, reply) => {
    const j = request.journal;
    if (!j || reply.statusCode >= 400 || !request.agent) return;
    await prisma.activite
      .create({ data: { auteurId: request.agent.id, auteurNom: request.agent.nom, domaine: j.regle.domaine, action: j.regle.action, detail: j.detail } })
      .catch(() => undefined);
  });
}
