import { lancerPaiementEnLigne } from '../services/payin.js';
import { MODES_MOBILE, suivrePaiement } from '../services/paiements.js';
import { telephoneSchema } from '../lib/telephone.js';
import { annulerDemande, CATEGORIES_FONDS, demanderFonds, presenterDemandes } from '../services/fonds.js';
import { naturesActives } from '../lib/natures.js';
import { corpsEvacuation, donneesEvacuation } from '../lib/evacuation.js';
import { preparerEnvoi } from '../lib/cloudinary.js';
import { emailFacultatif } from '../lib/email.js';
import { noter } from '../lib/journal.js';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { agentDe, estAgentCommercial, estChef as estChefPoste, exigerDroit, exigerPoste, exigerTerrain, journee } from '../lib/acces.js';
import { arrondir, corpsPosition, PRECISION_MAX_M } from '../lib/position.js';
import { prochaineReference } from '../lib/references.js';
import { equipePourAdresse } from '../lib/secteurs.js';
import { publicationsPour } from './gestion/publications.js';
import { ErreurMetier, lire } from '../lib/erreurs.js';
import { affectationPubliee, POINTS_DE_CONTROLE, prevenirChefs } from '../lib/journee.js';
import { bandeauIncarnation } from './gestion/incarner.js';
import { prisma } from '../prisma.js';

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (AAAA-MM-JJ)');

/** Aujourd'hui a Kinshasa (UTC+1, pas d'heure d'ete), au format AAAA-MM-JJ. */
const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);

const minuit = (d: string) => new Date(`${d}T00:00:00.000Z`);
const demain = () => new Date(Date.now() + 25 * 3600 * 1000).toISOString().slice(0, 10);

/**
 * L'equipe d'une personne pour un jour : celle de son affectation publiee, a defaut son equipe habituelle.
 * Une personne envoyee en renfort dans une autre equipe voit donc la tournee de cette equipe.
 */
async function equipeDuJour(agent: { id: string; equipeId: string | null }, jour: string): Promise<string | null> {
  const m = await prisma.affectationMembre.findFirst({
    where: { date: minuit(jour), personnelId: agent.id, affectation: { publieLe: { not: null } } },
    select: { affectation: { select: { equipeId: true } } },
  });
  return m?.affectation.equipeId ?? agent.equipeId;
}

const RESULTATS = ['COLLECTE', 'PERSONNE_SUR_PLACE', 'ACCES_IMPOSSIBLE', 'DECHETS_REFUSES', 'RIEN_A_PRENDRE'] as const;

const corpsMarquage = corpsEvacuation;

/**
 * Application de terrain. Les chauffeurs et eboueurs notent leurs passages, les
 * agents de recouvrement encaissent. Le superviseur voit tout et peut faire les deux.
 */
export async function terrainRoutes(app: FastifyInstance) {
  app.addHook('preHandler', exigerTerrain());

  const collecte = { preHandler: exigerPoste('SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR') };
  const caisse = { preHandler: exigerDroit('paiements.encaisser') };
  const inscription = { preHandler: exigerDroit('abonnes.inscrire') };

  /** Sa propre adresse e-mail professionnelle. */
  app.put('/moi/email', async (request, reply) => {
    const { email } = lire(z.object({ email: emailFacultatif }), request.body);
    await prisma.personnel.update({ where: { id: agentDe(request).id }, data: { email: email ?? null } });
    return reply.send({ data: { email: email ?? null } });
  });

  app.get('/moi', async (request, reply) => {
    const agent = agentDe(request);
    const equipe = agent.equipeId
      ? await prisma.equipe.findUnique({
          where: { id: agent.equipeId },
          select: { id: true, nom: true, vehicule: true },
        })
      : null;
    return reply.send({
      data: {
        id: agent.id,
        nom: agent.nom,
        telephone: agent.telephone,
        poste: agent.poste,
        photo: agent.photo,
        email: agent.email,
        role: agent.roleId ? (await prisma.role.findUnique({ where: { id: agent.roleId }, select: { nom: true } }))?.nom ?? null : null,
        equipe,
        commercial: estAgentCommercial(agent.poste, request.droits),
        peutInscrire: (request.droits ?? []).includes('abonnes.inscrire'),
        motDePasseDefini: (await prisma.identifiant.count({ where: { telephone: agent.telephone } })) > 0,
        peutCollecter: ['ADMIN', 'SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR'].includes(agent.poste),
        peutEncaisser: (request.droits ?? []).includes('paiements.encaisser'),
        aujourdhui: aujourdhui(),
        incarnation: await bandeauIncarnation(request.incarnation),
      },
    });
  });

  // --- ma journee --------------------------------------------------------------

  /** Aujourd'hui et demain : l'equipe, le vehicule et les collegues, des que le superviseur a publie le planning. */
  app.get('/ma-journee', async (request, reply) => {
    const agent = agentDe(request);
    const jours = [
      { date: aujourdhui(), etiquette: 'aujourdhui' as const },
      { date: demain(), etiquette: 'demain' as const },
    ];
    const lignes = await Promise.all(
      jours.map(async ({ date, etiquette }) => {
        const m = await affectationPubliee(agent.id, date);
        if (!m) return { date, etiquette, affectation: null };
        const a = m.affectation;
        const sortie = a.sortie;
        return {
          date,
          etiquette,
          affectation: {
            equipe: { id: a.equipe.id, nom: a.equipe.nom, commune: a.equipe.commune?.nom ?? null },
            role: m.role,
            vehicule: a.vehicule
              ? { nom: a.vehicule.nom, type: a.vehicule.type, plaque: a.vehicule.plaque, kilometrage: a.vehicule.kilometrage }
              : null,
            // Le chauffeur (et le superviseur d'equipe) pointent le depart et le retour du vehicule, le jour meme.
            peutPointer: etiquette === 'aujourdhui' && a.vehicule !== null && (m.role === 'CHAUFFEUR' || m.role === 'SUPERVISEUR'),
            sortie: sortie
              ? {
                  departLe: sortie.departLe,
                  retourLe: sortie.retourLe,
                  kmDepart: sortie.kmDepart,
                  kmRetour: sortie.kmRetour,
                  carburantDepart: sortie.carburantDepart,
                  carburantRetour: sortie.carburantRetour,
                }
              : null,
            collegues: a.membres
              .filter((x) => x.personnelId !== agent.id)
              .map((x) => ({ id: x.personnel.id, nom: x.personnel.nom, telephone: x.personnel.telephone, role: x.role })),
          },
        };
      }),
    );
    return reply.send({ data: { jours: lignes, controles: POINTS_DE_CONTROLE } });
  });

  const NIVEAUX = ['VIDE', 'QUART', 'MOITIE', 'TROIS_QUARTS', 'PLEIN'] as const;
  const MAX_KM = 2_000_000;

  /** Le vehicule d'aujourd'hui de cet agent, s'il est chauffeur ou superviseur de l'equipe. */
  async function sortieDuJour(agentId: string) {
    const m = await affectationPubliee(agentId, aujourdhui());
    if (!m || !m.affectation.vehicule || (m.role !== 'CHAUFFEUR' && m.role !== 'SUPERVISEUR')) {
      throw new ErreurMetier(403, "Vous n'avez pas de véhicule à pointer aujourd'hui.");
    }
    return m.affectation as typeof m.affectation & { vehicule: NonNullable<typeof m.affectation.vehicule> };
  }

  /** Depart : compteur, carburant, controles. Rejouer l'envoi (mauvais reseau) ne change rien. */
  // --- position d'un abonné, relevée sur place ---------------------------------

  /** L'agent devant l'entrée enregistre la position GPS de l'abonné (son équipe, ou un chef). */
  app.put<{ Params: { id: string } }>('/menages/:id/position', async (request, reply) => {
    const agent = agentDe(request);
    const pos = lire(corpsPosition, request.body);
    if (pos.precision !== undefined && pos.precision > PRECISION_MAX_M) {
      throw new ErreurMetier(400, `Position trop imprécise (± ${Math.round(pos.precision)} m). Sortez à découvert et réessayez.`);
    }
    const menage = await prisma.menage.findUnique({ where: { id: request.params.id }, select: { id: true, equipeId: true } });
    if (!menage) throw new ErreurMetier(404, 'Abonné introuvable.');
    if (!estChefPoste(agent.poste)) {
      const equipe = await equipeDuJour(agent, aujourdhui());
      if (!equipe || equipe !== menage.equipeId) throw new ErreurMetier(403, 'Cet abonné n’est pas suivi par votre équipe.');
    }
    const m = await prisma.menage.update({
      where: { id: menage.id },
      data: { latitude: arrondir(pos.latitude), longitude: arrondir(pos.longitude), positionLe: new Date(), positionSource: 'AGENT' },
      select: { id: true, latitude: true, longitude: true, positionLe: true },
    });
    return reply.send({ data: m });
  });

  // --- inscriptions par l'agent commercial ---------------------------------------

  /** Mes inscriptions récentes (30 jours) et ce qu'il faut pour en faire une nouvelle. */
  app.get('/inscriptions', inscription, async (request, reply) => {
    const agent = agentDe(request);
    const depuis = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const [mes, communes, tarifs, equipe] = await Promise.all([
      prisma.menage.findMany({
        where: { inscritParId: agent.id, creeLe: { gte: depuis } },
        orderBy: { creeLe: 'desc' },
        take: 50,
        select: { id: true, code: true, nom: true, telephone: true, avenue: true, parcelle: true, quartier: true, statut: true, creeLe: true, commune: { select: { nom: true } } },
      }),
      prisma.commune.findMany({ where: { statut: 'OUVERTE' }, orderBy: { nom: 'asc' }, select: { slug: true, nom: true } }),
      prisma.tarif.findMany({ where: { actif: true }, orderBy: { ordre: 'asc' }, select: { id: true, nomFr: true } }),
      agent.equipeId ? prisma.equipe.findUnique({ where: { id: agent.equipeId }, select: { commune: { select: { slug: true } } } }) : null,
    ]);
    return reply.send({ data: { elements: mes, communes, tarifs, communeEquipe: equipe?.commune?.slug ?? null } });
  });

  app.post('/inscriptions', inscription, async (request, reply) => {
    const agent = agentDe(request);
    const c = lire(
      z.object({
        nom: z.string().trim().min(2, 'Indiquez le nom de l’abonné.').max(120),
        telephone: z.string().trim().regex(/^\+243\d{9}$/, 'Numéro au format +243 et 9 chiffres.'),
        communeSlug: z.string().min(1),
        quartier: z.string().trim().max(80).optional(),
        avenue: z.string().trim().min(2, 'Indiquez l’avenue.').max(120),
        parcelle: z.string().trim().min(1, 'Indiquez le numéro de parcelle.').max(20),
        repere: z.string().trim().max(200).optional(),
        tarifId: z.string().min(1).optional(),
        position: corpsPosition.optional(),
      }),
      request.body,
    );
    const commune = await prisma.commune.findUnique({ where: { slug: c.communeSlug } });
    if (!commune) throw new ErreurMetier(404, 'Commune inconnue.');
    const tarif = c.tarifId ? await prisma.tarif.findUnique({ where: { id: c.tarifId } }) : null;
    if (c.tarifId && !tarif) throw new ErreurMetier(404, 'Type d’abonné inconnu.');
    // L'équipe dont le secteur couvre l'adresse ; à défaut, celle de l'agent si elle sert cette commune.
    const parSecteur = await equipePourAdresse(commune.id, c.quartier, c.avenue);
    const equipeAgent = agent.equipeId ? await prisma.equipe.findUnique({ where: { id: agent.equipeId }, select: { id: true, communeId: true } }) : null;
    const equipeId = parSecteur ?? (equipeAgent?.communeId === commune.id ? equipeAgent.id : null);
    try {
      const menage = await prisma.$transaction(async (tx) =>
        tx.menage.create({
          data: {
            code: await prochaineReference(tx, 'MN'),
            nom: c.nom,
            telephone: c.telephone,
            communeId: commune.id,
            quartier: c.quartier || null,
            avenue: c.avenue,
            parcelle: c.parcelle,
            repere: c.repere || null,
            tarifId: tarif?.id ?? null,
            typeAbonne: tarif?.nomFr ?? null,
            statut: 'A_VALIDER',
            equipeId,
            inscritParId: agent.id,
            attendOuverture: commune.statut !== 'OUVERTE',
            ...(c.position
              ? { latitude: arrondir(c.position.latitude), longitude: arrondir(c.position.longitude), positionLe: new Date(), positionSource: 'AGENT' as const }
              : {}),
          },
          select: { id: true, code: true, nom: true, statut: true },
        }),
      );
      request.log.info({ agent: agent.id, menage: menage.id }, 'inscription terrain');
      if (agent.poste !== 'ADMIN') void noter({ id: agent.id, nom: agent.nom }, 'abonnes', 'Abonné inscrit sur le terrain', `${menage.nom} (${menage.code})`);
      return reply.status(201).send({ data: menage });
    } catch (erreur) {
      if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === 'P2002') {
        throw new ErreurMetier(409, 'Ce numéro de téléphone a déjà un compte d’abonné.');
      }
      throw erreur;
    }
  });

  // --- annonces pour les équipes -----------------------------------------------------

  app.get('/actualites', async (_request, reply) => reply.send({ data: await publicationsPour('equipes', 10) }));

  app.post('/sortie/depart', async (request, reply) => {
    const agent = agentDe(request);
    const corps = lire(
      z.object({
        kmDepart: z.number().int().min(0).max(MAX_KM),
        carburant: z.enum(NIVEAUX),
        controles: z.record(z.string(), z.boolean()),
        remarque: z.string().trim().max(300).optional(),
      }),
      request.body,
    );
    for (const k of Object.keys(corps.controles)) {
      if (!(POINTS_DE_CONTROLE as readonly string[]).includes(k)) throw new ErreurMetier(400, `Point de contrôle inconnu : ${k}`);
    }
    const a = await sortieDuJour(agent.id);
    if (a.sortie?.departLe) return reply.send({ data: { departLe: a.sortie.departLe } });
    const dernier = a.vehicule.kilometrage;
    if (dernier !== null && corps.kmDepart < dernier) {
      throw new ErreurMetier(400, `Le compteur indique moins que le dernier relevé (${dernier} km). Vérifiez le chiffre.`);
    }
    const departLe = new Date();
    const donnees = {
      kmDepart: corps.kmDepart,
      carburantDepart: corps.carburant,
      checklist: corps.controles,
      departLe,
      departParId: agent.id,
      remarque: corps.remarque || null,
    };
    await prisma.sortie.upsert({ where: { affectationId: a.id }, update: donnees, create: { affectationId: a.id, ...donnees } });
    return reply.send({ data: { departLe } });
  });

  /** Retour : compteur (qui met a jour le vehicule), carburant, litres ajoutes. */
  app.post('/sortie/retour', async (request, reply) => {
    const agent = agentDe(request);
    const corps = lire(
      z.object({
        kmRetour: z.number().int().min(0).max(MAX_KM),
        carburant: z.enum(NIVEAUX),
        litresAjoutes: z.number().min(0).max(1000).optional(),
        remarque: z.string().trim().max(300).optional(),
      }),
      request.body,
    );
    const a = await sortieDuJour(agent.id);
    if (!a.sortie?.departLe) throw new ErreurMetier(409, "Enregistrez d'abord le départ.");
    if (a.sortie.retourLe) return reply.send({ data: { retourLe: a.sortie.retourLe } });
    if (a.sortie.kmDepart !== null && corps.kmRetour < a.sortie.kmDepart) {
      throw new ErreurMetier(400, `Le compteur de retour (${corps.kmRetour}) est plus bas que celui du départ (${a.sortie.kmDepart}).`);
    }
    const retourLe = new Date();
    await prisma.$transaction([
      prisma.sortie.update({
        where: { affectationId: a.id },
        data: {
          kmRetour: corps.kmRetour,
          carburantRetour: corps.carburant,
          litresAjoutes: corps.litresAjoutes ?? null,
          retourLe,
          retourParId: agent.id,
          remarque: [a.sortie.remarque, corps.remarque].filter(Boolean).join(' | ') || null,
        },
      }),
      prisma.vehiculeParc.update({ where: { id: a.vehicule.id }, data: { kilometrage: corps.kmRetour } }),
    ]);
    return reply.send({ data: { retourLe } });
  });

  // --- fonds de l'equipe ------------------------------------------------------

  /** Mes demandes de fonds (carburant, réparation, avance…) et leur suite. */
  app.get('/fonds', async (request, reply) => {
    const agent = agentDe(request);
    const elements = await presenterDemandes({ where: { personnelId: agent.id }, orderBy: { creeLe: 'desc' }, take: 30 });
    return reply.send({ data: { elements, categories: CATEGORIES_FONDS } });
  });

  app.post('/fonds', async (request, reply) => {
    const corps = lire(
      z.object({
        categorie: z.enum(['CARBURANT', 'REPARATION', 'MATERIEL', 'AVANCE_SALAIRE', 'PRIME', 'TRANSPORT', 'AUTRE']),
        montant: z.number().positive().max(100_000_000),
        devise: z.enum(['CDF', 'USD']),
        motif: z.string().trim().min(3, 'Expliquez la demande en quelques mots.').max(300),
      }),
      request.body,
    );
    const d = await demanderFonds(agentDe(request), corps);
    return reply.status(201).send({ data: { id: d.id, reference: d.reference, statut: d.statut } });
  });

  app.post('/fonds/:id/annuler', async (request, reply) => {
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    await annulerDemande(agentDe(request).id, id);
    return reply.send({ data: { id, statut: 'ANNULEE' } });
  });

  // --- incidents ---------------------------------------------------------------

  /**
   * Signale un probleme. Le vehicule et l'equipe du jour sont rattaches automatiquement ; une panne
   * qui empeche de rouler met le vehicule « en panne » (il disparait du planning) et previent les superviseurs.
   */
  app.post('/incidents', async (request, reply) => {
    const agent = agentDe(request);
    const corps = lire(
      z.object({
        type: z.enum(['PANNE', 'ACCIDENT', 'EQUIPEMENT', 'AUTRE']),
        description: z.string().trim().min(3, 'Décrivez le problème en quelques mots.').max(500),
        vehiculeBloque: z.boolean().default(false),
      }),
      request.body,
    );
    const m = await affectationPubliee(agent.id, aujourdhui());
    const vehicule = m?.affectation.vehicule ?? null;
    const bloque = corps.vehiculeBloque && vehicule !== null && (corps.type === 'PANNE' || corps.type === 'ACCIDENT');

    const incident = await prisma.$transaction(async (tx) => {
      if (bloque && vehicule) {
        await tx.vehiculeParc.updateMany({ where: { id: vehicule.id, statut: 'DISPONIBLE' }, data: { statut: 'EN_PANNE' } });
      }
      return tx.incident.create({
        data: {
          type: corps.type,
          description: corps.description,
          vehiculeId: vehicule?.id ?? null,
          equipeId: m?.affectation.equipe.id ?? null,
          signaleParId: agent.id,
          vehiculeBloque: bloque,
        },
      });
    });

    const quoi = { PANNE: 'Panne', ACCIDENT: 'Accident', EQUIPEMENT: 'Probleme d equipement', AUTRE: 'Probleme' }[corps.type];
    void prevenirChefs(`BENIME : ${quoi}${vehicule ? ` sur ${vehicule.nom}` : ''} signale par ${agent.nom}. ${corps.description.slice(0, 80)}`);
    return reply.status(201).send({ data: { id: incident.id, vehiculeBloque: bloque } });
  });

  // --- mes equipements ---------------------------------------------------------

  app.get('/mes-equipements', async (request, reply) => {
    const agent = agentDe(request);
    const lignes = await prisma.dotation.findMany({
      where: { personnelId: agent.id, renduLe: null },
      orderBy: { remisLe: 'desc' },
      include: { type: { select: { nom: true, categorie: true } } },
    });
    return reply.send({
      data: lignes.map((d) => ({ id: d.id, nom: d.type.nom, categorie: d.type.categorie, quantite: d.quantite, remisLe: d.remisLe, confirmeLe: d.confirmeLe })),
    });
  });

  /** « Je l'ai bien recu » : la personne confirme depuis son telephone. */
  app.post<{ Params: { id: string } }>('/mes-equipements/:id/confirmer', async (request, reply) => {
    const agent = agentDe(request);
    const r = await prisma.dotation.updateMany({
      where: { id: request.params.id, personnelId: agent.id, renduLe: null, confirmeLe: null },
      data: { confirmeLe: new Date() },
    });
    if (r.count === 0) {
      const existe = await prisma.dotation.findFirst({ where: { id: request.params.id, personnelId: agent.id } });
      if (!existe) throw new ErreurMetier(404, 'Équipement introuvable.');
    }
    return reply.send({ data: { id: request.params.id } });
  });

  // --- tournee -----------------------------------------------------------------

  /**
   * Les passages d'un jour. Un chauffeur ou un eboueur ne voit que ceux de son
   * equipe ; le superviseur et l'administrateur voient toutes les equipes et peut en choisir une.
   */
  app.get('/tournee', collecte, async (request, reply) => {
    const agent = agentDe(request);
    const { date, equipeId } = lire(
      z.object({ date: dateSchema.optional(), equipeId: z.string().min(1).optional() }),
      request.query,
    );
    const jour = date ?? aujourdhui();
    const { debut, fin } = journee(jour);
    const estChef = estChefPoste(agent.poste);
    const equipeAgent = estChef ? null : await equipeDuJour(agent, jour);

    if (!estChef && !equipeAgent) {
      return reply.send({
        data: { date: jour, aujourdhui: aujourdhui(), equipe: null, equipes: [], passages: [], natures: await naturesActives(), bilan: bilan([]) },
      });
    }

    const filtreEquipe = estChef ? (equipeId ? { equipeId } : {}) : { equipeId: equipeAgent as string };

    const [passages, demandes, equipes] = await Promise.all([
      prisma.passage.findMany({
        where: { date: { gte: debut, lt: fin }, ...filtreEquipe },
        orderBy: [{ menage: { avenue: 'asc' } }, { menage: { parcelle: 'asc' } }],
        include: {
          menage: {
            select: {
              id: true,
              code: true,
              nom: true,
              photo: true,
              telephone: true,
              avenue: true,
              parcelle: true,
              repere: true,
              latitude: true,
              longitude: true,
              commune: { select: { nom: true } },
            },
          },
          equipe: { select: { id: true, nom: true } },
        },
      }),
      prisma.demandeCollecte.findMany({
        where: { statut: 'PLANIFIEE', datePlanifiee: { gte: debut, lt: fin } },
        select: { menageId: true, reference: true, natures: true },
      }),
      estChef
        ? prisma.equipe.findMany({ where: { archiveeLe: null }, orderBy: { nom: 'asc' }, select: { id: true, nom: true } })
        : Promise.resolve([] as Array<{ id: string; nom: string }>),
    ]);
    // Le passage du jour qui reste à payer (payé après, ou paiement à l'avance pas abouti) : l'équipe peut le faire payer.
    const aRegler = await prisma.demandeCollecte.findMany({
      where: {
        menageId: { in: passages.map((p) => p.menageId) },
        datePlanifiee: { gte: debut, lt: fin },
        statut: { in: ['PLANIFIEE', 'TERMINEE'] },
        // « Fin du mois » se paie avec l'abonnement : l'équipe ne le réclame pas sur place.
        reglement: { in: ['APRES_PASSAGE', 'EN_LIGNE'] },
        regleeLe: null,
      },
      select: { id: true, menageId: true, reference: true, cout: true, reglement: true },
    });
    const aPayerParMenage = new Map(aRegler.map((d) => [d.menageId, { demandeId: d.id, reference: d.reference, cout: d.cout, reglement: d.reglement }]));

    const parMenage = new Map(demandes.map((d) => [d.menageId, d.reference]));
    // Ce que l'abonné a dit avoir à évacuer, quand le passage répond à sa demande.
    const naturesDemandees = new Map(demandes.map((d) => [d.menageId, d.natures]));
    const lignes = passages.map((p) => ({
      id: p.id,
      statut: p.statut,
      resultat: p.resultat,
      nbSacs: p.nbSacs,
      natures: p.natures,
      poidsKg: p.poidsKg,
      tri: p.tri,
      photoAvant: p.photoAvant,
      photoApres: p.photoApres,
      demande: parMenage.get(p.menageId) ?? null,
      naturesDemandees: naturesDemandees.get(p.menageId) ?? [],
      aPayer: aPayerParMenage.get(p.menageId) ?? null,
      menage: p.menage,
      equipe: p.equipe,
    }));

    return reply.send({
      data: {
        date: jour,
        aujourdhui: aujourdhui(),
        equipe: estChef ? null : { id: equipeAgent },
        equipes,
        passages: lignes,
        // La liste à cocher pour une collecte (gardée sur le téléphone avec la tournée).
        natures: await naturesActives(),
        bilan: bilan(lignes),
      },
    });
  });

  /**
   * Note le resultat d'un passage. On peut corriger tant que le superviseur n'a
   * pas valide, et refaire un passage qu'il a refuse. Rejouer la meme requete
   * (mauvais reseau, envoi en double) donne le meme resultat.
   */
  /** Photos avant / après d'une évacuation : l'API signe, le téléphone envoie directement à Cloudinary. */
  app.post('/photos/signature', collecte, async (_request, reply) => {
    const envoi = preparerEnvoi('passages');
    if (!envoi) throw new ErreurMetier(503, "L'envoi de photos n'est pas encore disponible.");
    return reply.send({ data: envoi });
  });

  app.post('/passages/:id/marquer', collecte, async (request, reply) => {
    const agent = agentDe(request);
    const { id } = lire(z.object({ id: z.string().min(1) }), request.params);
    const corps = lire(corpsMarquage, request.body);

    const donnees = await donneesEvacuation(corps, { sacsObligatoires: true });
    const passage = await prisma.passage.findUnique({ where: { id }, select: { equipeId: true, date: true, statut: true } });
    if (!passage) throw new ErreurMetier(404, 'Passage introuvable.');
    if (!estChefPoste(agent.poste) && passage.equipeId !== (await equipeDuJour(agent, passage.date.toISOString().slice(0, 10)))) {
      throw new ErreurMetier(403, "Ce passage n'est pas dans la tournée de votre équipe.");
    }
    if (passage.date.toISOString().slice(0, 10) > aujourdhui()) {
      throw new ErreurMetier(409, "Ce passage est prévu un autre jour : vous ne pouvez pas l'enregistrer maintenant.");
    }
    if (passage.statut === 'VALIDE') {
      throw new ErreurMetier(409, 'Ce passage est déjà validé par le superviseur.');
    }

    const change = await prisma.passage.updateMany({
      where: { id, statut: { in: ['A_FAIRE', 'FAIT', 'REFUSE'] } },
      data: {
        statut: 'FAIT',
        ...donnees,
        agentId: agent.id,
      },
    });
    if (change.count === 0) throw new ErreurMetier(409, 'Ce passage est déjà validé par le superviseur.');
    return reply.send({ data: { id, statut: 'FAIT' } });
  });

  // --- encaissements ---------------------------------------------------------

  /** Cherche un abonne par numero (MN-0001), nom ou telephone. */
  app.get('/abonnes', caisse, async (request, reply) => {
    const { q } = lire(z.object({ q: z.string().trim().min(2).max(60) }), request.query);
    // Les numeros sont enregistres en +243...; on tape souvent 0812... ou 243812... : on retire le prefixe.
    const chiffres = q.replace(/\D/g, '').replace(/^(243|0)/, '');
    const menages = await prisma.menage.findMany({
      where: {
        statut: { not: 'RESILIE' },
        OR: [
          { code: { contains: q, mode: 'insensitive' } },
          { nom: { contains: q, mode: 'insensitive' } },
          ...(chiffres.length >= 4 ? [{ telephone: { contains: chiffres } }] : []),
        ],
      },
      orderBy: { nom: 'asc' },
      take: 12,
      select: {
        code: true,
        nom: true,
        telephone: true,
        avenue: true,
        parcelle: true,
        formule: true,
        credit: true,
        photo: true,
        statut: true,
        commune: { select: { nom: true } },
        id: true,
      },
    });
    // Passages en plus faits et pas encore payés : l'agent sait ce qu'il peut encaisser.
    const dus = await prisma.demandeCollecte.groupBy({
      by: ['menageId'],
      where: { menageId: { in: menages.map((m) => m.id) }, reglement: { not: 'CREDIT' }, regleeLe: null, statut: 'TERMINEE' },
      _sum: { cout: true },
    });
    return reply.send({ data: menages.map(({ id, ...m }) => ({ ...m, aPayer: dus.find((d) => d.menageId === id)?._sum.cout ?? 0 })) });
  });

  // --- faire payer un abonne par Mobile Money ----------------------------------

  /**
   * L'agent lance, devant l'abonné, une demande Mobile Money sur son téléphone (ou celui d'un proche) :
   * un passage précis, ou un montant (qui règle d'abord les passages faits à payer). L'abonné confirme
   * avec son code secret ; l'argent va à BENIME, rien ne passe par les mains de l'agent.
   * Équipes de collecte et agents qui encaissent.
   */
  const faitPayer = async (request: FastifyRequest) => {
    const agent = agentDe(request);
    const ok = ['ADMIN', 'SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR'].includes(agent.poste) || (request.droits ?? []).includes('paiements.encaisser');
    if (!ok) throw new ErreurMetier(403, "Votre rôle ne permet pas de faire payer un abonné.");
  };

  app.post('/paiements-mobile', { preHandler: faitPayer }, async (request, reply) => {
    const c = lire(
      z.object({
        menageCode: z.string().trim().min(3),
        mode: z.enum(MODES_MOBILE),
        telephone: telephoneSchema.optional(),
        demandeId: z.string().min(1).optional(),
        montant: z.number().int().positive().max(500_000).optional(),
      }),
      request.body,
    );
    const menage = await prisma.menage.findUnique({ where: { code: c.menageCode.toUpperCase() } });
    if (!menage) throw new ErreurMetier(404, 'Abonné introuvable. Vérifiez le numéro.');
    if (!c.demandeId && !c.montant) throw new ErreurMetier(400, 'Indiquez le montant.');
    const r = await lancerPaiementEnLigne(menage, {
      mode: c.mode,
      telephone: c.telephone,
      objet: 'PASSAGE',
      demandeId: c.demandeId,
      montant: c.demandeId ? undefined : c.montant,
      devise: 'CDF',
      agentId: agentDe(request).id,
    });
    return reply.status(201).send({ data: { reference: r.paiement.reference, montant: r.paiement.montant, statut: r.paiement.statut } });
  });

  /** L'agent suit la demande qu'il a lancée jusqu'à la réponse de l'abonné. */
  app.get('/paiements-mobile/:reference', { preHandler: faitPayer }, async (request, reply) => {
    const { reference } = lire(z.object({ reference: z.string().min(1) }), request.params);
    const p = await prisma.paiement.findUnique({ where: { reference } });
    if (!p || p.agentId !== agentDe(request).id) throw new ErreurMetier(404, 'Paiement introuvable.');
    const statut = p.statut === 'EN_ATTENTE' ? ((await suivrePaiement(p.id)) ?? p.statut) : p.statut;
    return reply.send({ data: { reference, montant: p.montant, statut } });
  });

  /** Ce que l'agent a encaisse un jour : la somme a remettre en caisse. */
  /** Les devises dans lesquelles on peut encaisser (la liste du back-office, actives seulement). */
  app.get('/devises', caisse, async (_request, reply) => {
    const devises = await prisma.devise.findMany({
      where: { active: true },
      orderBy: [{ parDefaut: 'desc' }, { code: 'asc' }],
      select: { code: true, nom: true, symbole: true, taux: true, decimales: true, parDefaut: true },
    });
    return reply.send({ data: devises });
  });

  app.get('/encaissements', caisse, async (request, reply) => {
    const agent = agentDe(request);
    const { date } = lire(z.object({ date: dateSchema.optional() }), request.query);
    const jour = date ?? aujourdhui();
    // Le jour de Kinshasa commence a 23h UTC la veille.
    const { debut: minuit } = journee(jour);
    const debut = new Date(minuit.getTime() - 3600 * 1000);
    const fin = new Date(debut.getTime() + 24 * 3600 * 1000);

    const lignes = await prisma.paiement.findMany({
      where: { agentId: agent.id, creeLe: { gte: debut, lt: fin }, statut: { not: 'ECHEC' } },
      orderBy: { creeLe: 'desc' },
      include: { menage: { select: { code: true, nom: true } } },
    });

    const somme = (mode: 'CASH' | 'VIREMENT') =>
      lignes.filter((l) => l.mode === mode).reduce((total, l) => total + l.montant, 0);

    return reply.send({
      data: {
        date: jour,
        especes: somme('CASH'),
        virements: somme('VIREMENT'),
        elements: lignes.map((l) => ({
          id: l.id,
          reference: l.reference,
          montant: l.montant,
          mode: l.mode,
          objet: l.objet,
          moisCouvert: l.moisCouvert,
          statut: l.statut,
          creeLe: l.creeLe,
          menage: l.menage,
        })),
      },
    });
  });
}

function bilan(lignes: Array<{ statut: string; nbSacs: number | null }>) {
  const compte = (s: string) => lignes.filter((l) => l.statut === s).length;
  return {
    total: lignes.length,
    aFaire: compte('A_FAIRE') + compte('REFUSE'),
    faits: compte('FAIT') + compte('VALIDE'),
    sacs: lignes.reduce((total, l) => total + (l.nbSacs ?? 0), 0),
  };
}
