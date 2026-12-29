import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exigerDroit } from '../../lib/acces.js';
import { ErreurMetier, lire } from '../../lib/erreurs.js';
import { prisma } from '../../prisma.js';
import { CANAUX, CLE_CHOIX, estTypeMessage, lireConfigCanaux, TYPES_MESSAGES, type CanalEnvoi } from '../../lib/canaux.js';
import { pushConfigure } from '../../services/push.js';
import { env } from '../../env.js';

/** Reglages que le back-office peut modifier, et la forme de chacun. */
// Les prix (prix_par_passage, prix_mensuel et leurs devises) ne se modifient plus ici : ils viennent des
// tarifs de référence de la grille tarifaire (routes /tarifs), qui les recopient.
const REGLES: Record<string, 'nombre' | 'texte' | 'booleen' | 'statistique'> = {
  passages_par_semaine: 'nombre',
  // Chiffres affiches sur la page « Ou vont vos dechets » ; vides tant que BENIME ne les a pas renseignes.
  stat_plastique_tonnes: 'statistique',
  stat_part_valorisee: 'statistique',
  alerte_veille_passage: 'booleen',
  canal_sms: 'booleen',
  canal_whatsapp: 'booleen',
  canal_push: 'booleen',
  demande_en_ligne: 'booleen',
  demande_apres_passage: 'booleen',
  demande_fin_de_mois: 'booleen',
  // Rappels des passages en plus non payés : tous les N jours (0 = aucun), et jour du mois pour la fin de mois (0 = aucun).
  rappel_passages_jours: 'nombre',
  rappel_fin_de_mois_jour: 'nombre',
  canal_repli_sms: 'booleen',
};

export async function reglagesGestion(app: FastifyInstance) {
  const chef = { preHandler: exigerDroit('reglages.gerer', 'tournees.gerer', 'planning.gerer') };

  const lireTous = async () => {
    const lignes = await prisma.reglage.findMany({ where: { cle: { in: Object.keys(REGLES) } } });
    return Object.fromEntries(lignes.map((l) => [l.cle, l.valeur]));
  };

  app.get('/reglages', chef, async (_request, reply) => reply.send({ data: await lireTous() }));

  // Tarifs et canaux : seule la direction les modifie.
  app.put('/reglages', { preHandler: exigerDroit('reglages.gerer') }, async (request, reply) => {
    const corps = lire(z.record(z.string(), z.string().trim().max(40)), request.body);
    for (const [cle, valeur] of Object.entries(corps)) {
      const regle = REGLES[cle];
      if (!regle) throw new ErreurMetier(400, `Réglage inconnu : ${cle}`);
      if (regle === 'nombre' && !/^\d{1,9}$/.test(valeur)) throw new ErreurMetier(400, `${cle} doit être un nombre entier`);
      if (regle === 'statistique' && valeur !== '' && !/^\d{1,7}([.,]\d{1,2})?$/.test(valeur)) throw new ErreurMetier(400, `${cle} doit être un nombre (ex. 12 ou 12,5), ou vide`);
      if (regle === 'booleen' && !['true', 'false'].includes(valeur)) throw new ErreurMetier(400, `${cle} : oui ou non`);
      if (regle === 'texte' && valeur.length < 2) throw new ErreurMetier(400, `${cle} ne peut pas être vide`);
    }
    await prisma.$transaction(
      Object.entries(corps).map(([cle, valeur]) =>
        prisma.reglage.upsert({ where: { cle }, update: { valeur }, create: { cle, valeur } }),
      ),
    );
    return reply.send({ data: await lireTous() });
  });

  /** Canaux de communication : ouverts pour tous, et choisis par type de message. */
  const etatCanaux = async () => ({
    ...(await lireConfigCanaux()),
    types: TYPES_MESSAGES,
    // Ce qui est vraiment branché : sans fournisseur, les messages sont seulement journalisés.
    branches: {
      SMS: env.SMS_PROVIDER !== 'mock' && Boolean(env.SMS_API_URL && env.SMS_API_KEY),
      WHATSAPP: env.WHATSAPP_PROVIDER !== 'mock' && Boolean(env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_TOKEN),
      PUSH: pushConfigure(),
    },
    appareils: {
      abonnes: await prisma.abonnementPush.count({ where: { menageId: { not: null } } }),
      equipes: await prisma.abonnementPush.count({ where: { personnelId: { not: null } } }),
    },
  });

  app.get('/reglages/canaux', chef, async (_request, reply) => reply.send({ data: await etatCanaux() }));

  app.put('/reglages/canaux', { preHandler: exigerDroit('reglages.gerer') }, async (request, reply) => {
    const corps = lire(
      z.object({
        globaux: z.object({ SMS: z.boolean(), WHATSAPP: z.boolean(), PUSH: z.boolean() }).partial().optional(),
        choix: z.record(z.string(), z.array(z.enum(['SMS', 'WHATSAPP', 'PUSH'])).max(3)).optional(),
        repliSms: z.boolean().optional(),
      }),
      request.body,
    );
    const actuel = await lireConfigCanaux();
    const choix: Record<string, CanalEnvoi[]> = { ...actuel.choix };
    for (const [type, canaux] of Object.entries(corps.choix ?? {})) {
      if (!estTypeMessage(type)) throw new ErreurMetier(400, `Type de message inconnu : ${type}`);
      const def = TYPES_MESSAGES.find((t) => t.id === type)!;
      const refuse = canaux.find((c) => !def.permis.includes(c));
      if (refuse) throw new ErreurMetier(400, `« ${def.libelle} » ne peut pas partir par ${refuse === 'PUSH' ? 'notification push' : refuse === 'SMS' ? 'SMS' : 'WhatsApp'}.`);
      choix[type] = CANAUX.filter((c) => canaux.includes(c));
    }
    if (choix.codes && choix.codes.length === 0) throw new ErreurMetier(400, 'Les codes de connexion ont besoin d’au moins un canal (SMS ou WhatsApp).');
    const globaux = { ...actuel.globaux, ...(corps.globaux ?? {}) };
    if (!globaux.SMS && !globaux.WHATSAPP && !globaux.PUSH) throw new ErreurMetier(400, 'Gardez au moins un canal ouvert.');
    const ecrire = (cle: string, valeur: string) => prisma.reglage.upsert({ where: { cle }, update: { valeur }, create: { cle, valeur } });
    await prisma.$transaction([
      ecrire(CLE_CHOIX, JSON.stringify(choix)),
      ecrire('canal_sms', String(globaux.SMS)),
      ecrire('canal_whatsapp', String(globaux.WHATSAPP)),
      ecrire('canal_push', String(globaux.PUSH)),
      ...(corps.repliSms !== undefined ? [ecrire('canal_repli_sms', String(corps.repliSms))] : []),
    ]);
    return reply.send({ data: await etatCanaux() });
  });
}
