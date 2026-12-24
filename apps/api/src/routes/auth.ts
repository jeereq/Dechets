import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../env.js';
import { ErreurMetier, lire } from '../lib/erreurs.js';
import { signerJeton } from '../lib/jeton.js';
import { bandeauIncarnation } from './gestion/incarner.js';
import { hacherMotDePasse, motDePasseSchema, verifierMotDePasse } from '../lib/motdepasse.js';
import { exiger, sessionDe } from '../lib/session.js';
import { telephoneSchema } from '../lib/telephone.js';
import { prisma } from '../prisma.js';
import { envoyerCodeConnexion } from '../services/alertes.js';

const VALIDITE_CODE_MS = 10 * 60 * 1000;
const ATTENTE_ENTRE_CODES_MS = 30 * 1000;
const CODES_PAR_HEURE = 5;
const ESSAIS_MAX = 5;
const ESSAIS_MOT_DE_PASSE_MAX = 5;
const VERROU_MS = 15 * 60 * 1000;

type Objet = 'CONNEXION' | 'REINITIALISATION';

// Les codes de connexion gardent leur ancien format d'empreinte ; les autres usages y ajoutent leur objet.
const empreinte = (telephone: string, code: string, objet: Objet = 'CONNEXION') =>
  createHmac('sha256', env.JWT_SECRET)
    .update(objet === 'CONNEXION' ? `${telephone}:${code}` : `${objet}:${telephone}:${code}`)
    .digest('hex');

const memeEmpreinte = (a: string, b: string) => {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Le code n'est renvoye que sans fournisseur SMS reel et hors production : pour tester. */
const exposerCode = env.NODE_ENV !== 'production' && env.SMS_PROVIDER === 'mock';

/** Cree un code a six chiffres, le garde sous forme d'empreinte et l'envoie par SMS. */
async function emettreCode(telephone: string, objet: Objet, langue: 'FR' | 'EN' = 'FR') {
  const recents = await prisma.codeConnexion.findMany({
    where: { telephone, objet, creeLe: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
    orderBy: { creeLe: 'desc' },
    select: { creeLe: true },
  });

  if (recents[0] && Date.now() - recents[0].creeLe.getTime() < ATTENTE_ENTRE_CODES_MS) {
    throw new ErreurMetier(429, 'Un code vient de vous être envoyé. Patientez quelques secondes.');
  }
  if (recents.length >= CODES_PAR_HEURE) {
    throw new ErreurMetier(429, 'Trop de demandes. Réessayez dans une heure.');
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await prisma.codeConnexion.create({
    data: { telephone, objet, empreinte: empreinte(telephone, code, objet), expireLe: new Date(Date.now() + VALIDITE_CODE_MS) },
  });

  const envoi = await envoyerCodeConnexion(telephone, code, langue, objet);
  if (!envoi.envoye) {
    throw new ErreurMetier(502, "Le SMS n'a pas pu être envoyé. Réessayez dans un moment.");
  }
  return code;
}

/** Verifie un code et le consomme (usage unique, meme si deux requetes arrivent ensemble). */
async function consommerCode(telephone: string, code: string, objet: Objet) {
  const ligne = await prisma.codeConnexion.findFirst({
    where: { telephone, objet, utiliseLe: null, expireLe: { gt: new Date() } },
    orderBy: { creeLe: 'desc' },
  });

  if (!ligne || ligne.tentatives >= ESSAIS_MAX) {
    throw new ErreurMetier(401, 'Code expiré ou invalide. Demandez un nouveau code.');
  }
  if (!memeEmpreinte(ligne.empreinte, empreinte(telephone, code, objet))) {
    await prisma.codeConnexion.update({ where: { id: ligne.id }, data: { tentatives: { increment: 1 } } });
    throw new ErreurMetier(401, 'Code incorrect.');
  }
  const consomme = await prisma.codeConnexion.updateMany({
    where: { id: ligne.id, utiliseLe: null },
    data: { utiliseLe: new Date() },
  });
  if (consomme.count === 0) {
    throw new ErreurMetier(401, 'Code expiré ou invalide. Demandez un nouveau code.');
  }
}

const espaceSchema = z.enum(['MENAGE', 'PERSONNEL']).optional();

/** Ouvre la session d'un numero verifie (par code SMS ou par mot de passe). */
async function ouvrirSession(telephone: string, espace: 'MENAGE' | 'PERSONNEL' | undefined) {
  const [menage, personnel] = await Promise.all([
    prisma.menage.findUnique({ where: { telephone }, select: { id: true } }),
    prisma.personnel.findFirst({ where: { telephone, actif: true }, select: { id: true } }),
  ]);

  const choisi =
    espace === 'PERSONNEL' ? (personnel ? 'PERSONNEL' : null) :
    espace === 'MENAGE' ? (menage ? 'MENAGE' : null) :
    menage ? 'MENAGE' : personnel ? 'PERSONNEL' : null;

  if (espace && !choisi) {
    throw new ErreurMetier(403, "Ce numéro n'a pas accès à cet espace.");
  }

  const duree = env.SESSION_JOURS * 24 * 3600;
  const type = choisi ?? 'VISITEUR';
  const id = type === 'MENAGE' ? menage?.id : type === 'PERSONNEL' ? personnel?.id : undefined;
  const jeton = signerJeton({ tel: telephone, typ: type, id }, duree);

  return {
    jeton,
    type,
    // Un visiteur n'a pas encore de compte : l'application propose l'inscription.
    nouveau: type === 'VISITEUR',
    espacesDisponibles: [menage ? 'MENAGE' : null, personnel ? 'PERSONNEL' : null].filter(Boolean),
  };
}

export async function profilMenage(id: string) {
  const menage = await prisma.menage.findUnique({
    where: { id },
    include: { commune: { select: { slug: true, nom: true, statut: true } }, equipe: { select: { jours: true } } },
  });
  if (!menage) return null;
  // Jours d'évacuation : ceux de l'abonné, sinon ceux de son équipe.
  const jours = (menage.joursPassage.length ? menage.joursPassage : (menage.equipe?.jours ?? [])).slice().sort((a, b) => a - b);
  return {
    id: menage.id,
    code: menage.code,
    nom: menage.nom,
    telephone: menage.telephone,
    photo: menage.photo,
    commune: { slug: menage.commune.slug, nom: menage.commune.nom },
    communeDesservie: menage.commune.statut === 'OUVERTE',
    avenue: menage.avenue,
    parcelle: menage.parcelle,
    repere: menage.repere,
    formule: menage.formule,
    joursPassage: jours,
    langue: menage.langue,
    alerteSms: menage.alerteSms,
    alerteWa: menage.alerteWa,
    credit: menage.credit,
    statut: menage.statut,
    position: menage.latitude !== null && menage.longitude !== null ? { latitude: menage.latitude, longitude: menage.longitude, le: menage.positionLe } : null,
    motDePasseDefini: (await prisma.identifiant.count({ where: { telephone: menage.telephone } })) > 0,
  };
}

export async function authRoutes(app: FastifyInstance) {
  /** Etape 1 : on envoie un code a six chiffres par SMS. */
  app.post('/auth/code', async (request, reply) => {
    const { telephone } = lire(z.object({ telephone: telephoneSchema }), request.body);
    const menage = await prisma.menage.findUnique({ where: { telephone }, select: { langue: true } });
    const code = await emettreCode(telephone, 'CONNEXION', menage?.langue ?? 'FR');

    return reply.send({
      data: { envoye: true, expireDansSecondes: VALIDITE_CODE_MS / 1000, ...(exposerCode ? { codeDeTest: code } : {}) },
    });
  });

  /** Etape 2 : on verifie le code et on ouvre la session. */
  app.post('/auth/verifier', async (request, reply) => {
    const { telephone, code, espace } = lire(
      z.object({
        telephone: telephoneSchema,
        code: z.string().trim().regex(/^\d{6}$/, 'Le code a six chiffres'),
        // Une personne du personnel qui est aussi abonnee choisit son espace.
        espace: espaceSchema,
      }),
      request.body,
    );
    await consommerCode(telephone, code, 'CONNEXION');
    return reply.send({ data: await ouvrirSession(telephone, espace) });
  });

  /**
   * Connexion par telephone + mot de passe. Meme reponse que la verification du code.
   * Le message d'echec est le meme que le numero existe ou non, et cinq echecs de suite
   * bloquent le numero quinze minutes.
   */
  app.post('/auth/connexion', async (request, reply) => {
    const { telephone, motDePasse, espace } = lire(
      z.object({ telephone: telephoneSchema, motDePasse: z.string().min(1).max(128), espace: espaceSchema }),
      request.body,
    );

    const echec = new ErreurMetier(
      401,
      "Numéro ou mot de passe incorrect. Pas encore de mot de passe ? Utilisez « Mot de passe oublié » ou connectez-vous par code SMS.",
    );

    const identifiant = await prisma.identifiant.findUnique({ where: { telephone } });
    if (identifiant?.verrouJusqua && identifiant.verrouJusqua.getTime() > Date.now()) {
      const minutes = Math.ceil((identifiant.verrouJusqua.getTime() - Date.now()) / 60000);
      throw new ErreurMetier(429, `Trop d'essais. Réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''}, ou utilisez « Mot de passe oublié ».`);
    }

    const bon = await verifierMotDePasse(motDePasse, identifiant?.motDePasse ?? null);
    if (!identifiant || !bon) {
      if (identifiant) {
        const essais = identifiant.essais + 1;
        await prisma.identifiant.update({
          where: { telephone },
          data:
            essais >= ESSAIS_MOT_DE_PASSE_MAX
              ? { essais: 0, verrouJusqua: new Date(Date.now() + VERROU_MS) }
              : { essais },
        });
      }
      throw echec;
    }

    if (identifiant.essais > 0 || identifiant.verrouJusqua) {
      await prisma.identifiant.update({ where: { telephone }, data: { essais: 0, verrouJusqua: null } });
    }

    const session = await ouvrirSession(telephone, espace).catch((e) => {
      // Mot de passe juste mais plus aucun compte pour ce numero (supprime, desactive) : meme message.
      if (e instanceof ErreurMetier && e.statut === 403) throw echec;
      throw e;
    });
    if (session.type === 'VISITEUR') throw echec;
    return reply.send({ data: session });
  });

  /** Definit ou change son mot de passe (session ouverte). Le mot de passe actuel est demande s'il y en a un. */
  app.put('/auth/mot-de-passe', { preHandler: exiger('MENAGE', 'PERSONNEL') }, async (request, reply) => {
    const session = sessionDe(request);
    if (session.ori) throw new ErreurMetier(403, 'Pendant une connexion « en tant que », le mot de passe ne peut pas être changé.');
    const { motDePasse, ancien } = lire(
      z.object({ motDePasse: motDePasseSchema, ancien: z.string().max(128).optional() }),
      request.body,
    );

    const identifiant = await prisma.identifiant.findUnique({ where: { telephone: session.tel } });
    if (identifiant) {
      if (!ancien || !(await verifierMotDePasse(ancien, identifiant.motDePasse))) {
        // 400 et non 401 : un 401 veut dire « session expiree » pour les applications.
        throw new ErreurMetier(400, 'Le mot de passe actuel est incorrect.');
      }
    }

    const empreinteMdp = await hacherMotDePasse(motDePasse);
    await prisma.identifiant.upsert({
      where: { telephone: session.tel },
      update: { motDePasse: empreinteMdp, essais: 0, verrouJusqua: null },
      create: { telephone: session.tel, motDePasse: empreinteMdp },
    });
    return reply.send({ data: { defini: true } });
  });

  /**
   * Mot de passe oublie, etape 1 : un code par SMS. La reponse est la meme que le numero
   * ait un compte ou non, pour ne pas reveler qui est abonne.
   */
  app.post('/auth/mot-de-passe/oublie', async (request, reply) => {
    const { telephone } = lire(z.object({ telephone: telephoneSchema }), request.body);

    const [menage, personnel] = await Promise.all([
      prisma.menage.findUnique({ where: { telephone }, select: { langue: true } }),
      prisma.personnel.findFirst({ where: { telephone, actif: true }, select: { id: true } }),
    ]);

    let code: string | null = null;
    if (menage || personnel) code = await emettreCode(telephone, 'REINITIALISATION', menage?.langue ?? 'FR');

    return reply.send({
      data: { envoye: true, expireDansSecondes: VALIDITE_CODE_MS / 1000, ...(exposerCode && code ? { codeDeTest: code } : {}) },
    });
  });

  /** Etape 2 : le code recu + le nouveau mot de passe. Il faut ensuite se connecter avec. */
  app.post('/auth/mot-de-passe/reinitialiser', async (request, reply) => {
    const { telephone, code, motDePasse } = lire(
      z.object({
        telephone: telephoneSchema,
        code: z.string().trim().regex(/^\d{6}$/, 'Le code a six chiffres'),
        motDePasse: motDePasseSchema,
      }),
      request.body,
    );

    await consommerCode(telephone, code, 'REINITIALISATION');

    const empreinteMdp = await hacherMotDePasse(motDePasse);
    await prisma.identifiant.upsert({
      where: { telephone },
      update: { motDePasse: empreinteMdp, essais: 0, verrouJusqua: null },
      create: { telephone, motDePasse: empreinteMdp },
    });
    return reply.send({ data: { reinitialise: true } });
  });

  /** Qui suis-je ? Sert a l'ouverture de l'application. */
  app.get('/moi', { preHandler: exiger('MENAGE', 'PERSONNEL', 'VISITEUR') }, async (request, reply) => {
    const session = sessionDe(request);

    if (session.typ === 'MENAGE' && session.id) {
      const menage = await profilMenage(session.id);
      if (!menage) throw new ErreurMetier(401, 'Compte introuvable.');
      const defini = (await prisma.identifiant.count({ where: { telephone: session.tel } })) > 0;
      return reply.send({ data: { type: 'MENAGE', menage, motDePasseDefini: defini, incarnation: await bandeauIncarnation(session) } });
    }

    if (session.typ === 'PERSONNEL' && session.id) {
      const personnel = await prisma.personnel.findUnique({
        where: { id: session.id },
        select: { id: true, nom: true, poste: true, telephone: true, photo: true, equipe: { select: { id: true, nom: true } } },
      });
      if (!personnel) throw new ErreurMetier(401, 'Compte introuvable.');
      const defini = (await prisma.identifiant.count({ where: { telephone: session.tel } })) > 0;
      return reply.send({ data: { type: 'PERSONNEL', personnel, motDePasseDefini: defini } });
    }

    return reply.send({ data: { type: 'VISITEUR', telephone: session.tel } });
  });
}
