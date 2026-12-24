import { noter } from '../lib/journal.js';
import type { FastifyInstance } from 'fastify';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { preparerEnvoi } from '../lib/cloudinary.js';
import { ErreurMetier, lire } from '../lib/erreurs.js';
import { imageFacultative } from '../lib/medias.js';
import { signerJeton } from '../lib/jeton.js';
import { arrondir, corpsPosition } from '../lib/position.js';
import { prochaineReference } from '../lib/references.js';
import { equipePourAdresse } from '../lib/secteurs.js';
import { publicationsPour } from './gestion/publications.js';
import { exiger, sessionDe } from '../lib/session.js';
import { env } from '../env.js';
import { prisma } from '../prisma.js';
import { alerterMenage } from '../services/alertes.js';
import { profilMenage } from './auth.js';

const corpsInscription = z.object({
  nom: z.string().trim().min(2, 'Votre nom, svp').max(120),
  communeSlug: z.string().trim().min(1),
  avenue: z.string().trim().min(2, "Le nom de l'avenue").max(120),
  parcelle: z.string().trim().min(1, 'Le numéro de parcelle').max(40),
  repere: z.string().trim().max(200).optional(),
  formule: z.enum(['PAR_PASSAGE', 'MENSUELLE']),
  langue: z.enum(['FR', 'EN']).default('FR'),
  /** Position GPS du téléphone, si l'abonné l'a partagée en s'inscrivant de chez lui. */
  position: corpsPosition.optional(),
});

const corpsProfil = z
  .object({
    nom: z.string().trim().min(2).max(120),
    repere: z.string().trim().max(200).nullable(),
    langue: z.enum(['FR', 'EN']),
    alerteSms: z.boolean(),
    alerteWa: z.boolean(),
    formule: z.enum(['PAR_PASSAGE', 'MENSUELLE']),
    photo: imageFacultative,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Rien à modifier');

export async function menagesRoutes(app: FastifyInstance) {
  /**
   * Inscription, dans n'importe quelle commune (desservie ou non). Le compte attend la validation de
   * l'equipe (statut A_VALIDER). Le telephone vient du jeton (verifie par SMS) : on ne peut
   * donc inscrire que son propre numero.
   */
  app.post('/menages', { preHandler: exiger('VISITEUR') }, async (request, reply) => {
    const session = sessionDe(request);
    const corps = lire(corpsInscription, request.body);

    const commune = await prisma.commune.findUnique({ where: { slug: corps.communeSlug } });
    if (!commune) throw new ErreurMetier(404, 'Commune inconnue');

    let menage;
    try {
      menage = await prisma.$transaction(async (tx) => {
        const code = await prochaineReference(tx, 'MN');
        return tx.menage.create({
          data: {
            code,
            nom: corps.nom,
            telephone: session.tel,
            communeId: commune.id,
            avenue: corps.avenue,
            parcelle: corps.parcelle,
            repere: corps.repere || null,
            formule: corps.formule,
            langue: corps.langue,
            // L'équipe dont le secteur couvre l'adresse (sinon le bureau choisira).
            equipeId: await equipePourAdresse(commune.id, null, corps.avenue, tx),
            ...(corps.position
              ? { latitude: arrondir(corps.position.latitude), longitude: arrondir(corps.position.longitude), positionLe: new Date(), positionSource: 'ABONNE' as const }
              : {}),
            // Le compte existe tout de suite, mais l'equipe verifie l'adresse avant de l'activer.
            statut: 'A_VALIDER',
            attendOuverture: commune.statut !== 'OUVERTE',
          },
        });
      });
    } catch (erreur) {
      if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === 'P2002') {
        throw new ErreurMetier(409, 'Ce numéro a déjà un compte. Connectez-vous.');
      }
      throw erreur;
    }

    // Une commune qui recoit des inscriptions monte de FERMEE a DEMANDES_RECUES, comme avec les « prevenez-moi ».
    if (commune.statut === 'FERMEE') {
      await prisma.commune.update({ where: { id: commune.id }, data: { statut: 'DEMANDES_RECUES' } });
    }

    void alerterMenage(menage, 'inscription_recue', { nom: menage.nom, code: menage.code });
    void noter({ nom: menage.nom }, 'abonnes', 'Inscription en ligne (à valider)', `${menage.nom} (${menage.code})`);

    // La session de visiteur devient une session de menage.
    const jeton = signerJeton({ tel: session.tel, typ: 'MENAGE', id: menage.id }, env.SESSION_JOURS * 24 * 3600);
    return reply.status(201).send({ data: { jeton, menage: await profilMenage(menage.id) } });
  });

  /** L'abonné enregistre lui-même la position de son entrée, avec le GPS de son téléphone. */
  app.put('/moi/position', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const pos = lire(corpsPosition, request.body);
    await prisma.menage.update({
      where: { id: session.id as string },
      data: { latitude: arrondir(pos.latitude), longitude: arrondir(pos.longitude), positionLe: new Date(), positionSource: 'ABONNE' },
    });
    return reply.send({ data: await profilMenage(session.id as string) });
  });

  /** Les actualités publiées pour les abonnés. */
  app.get('/moi/actualites', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const { page } = lire(z.object({ page: z.coerce.number().int().min(1).default(1) }), request.query);
    return reply.send({ data: await publicationsPour('abonnes', 10, page) });
  });

  /** Photo de profil : l'API signe l'envoi, le navigateur envoie l'image directement à Cloudinary. */
  app.post('/moi/photo/signature', { preHandler: exiger('MENAGE') }, async (_request, reply) => {
    const envoi = preparerEnvoi('abonnes');
    if (!envoi) throw new ErreurMetier(503, "L'envoi de photos n'est pas encore disponible.");
    return reply.send({ data: envoi });
  });

  app.patch('/moi', { preHandler: exiger('MENAGE') }, async (request, reply) => {
    const session = sessionDe(request);
    const corps = lire(corpsProfil, request.body);
    await prisma.menage.update({ where: { id: session.id as string }, data: corps });
    return reply.send({ data: await profilMenage(session.id as string) });
  });
}
