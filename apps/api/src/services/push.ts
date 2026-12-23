import webpush from 'web-push';
import { env } from '../env.js';
import { prisma } from '../prisma.js';
import type { ResultatEnvoi } from './notifications.js';

/**
 * Notifications push (Web Push) : le téléphone de l'abonné ou de l'agent reçoit la notification
 * même application fermée, une fois qu'il l'a acceptée. Les clés VAPID restent dans l'environnement ;
 * sans elles, les envois sont journalisés (« mock »), comme les SMS de développement.
 */

export const pushConfigure = () => Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

let pret = false;
function preparer() {
  if (pret || !pushConfigure()) return;
  webpush.setVapidDetails(env.VAPID_CONTACT, env.VAPID_PUBLIC_KEY as string, env.VAPID_PRIVATE_KEY as string);
  pret = true;
}

export interface MessagePush {
  titre: string;
  texte: string;
  /** Page ouverte quand on touche la notification. */
  url: string;
}

export type CiblePush = { menageId: string } | { personnelId: string };

export async function appareilsDe(cible: CiblePush) {
  return prisma.abonnementPush.findMany({ where: 'menageId' in cible ? { menageId: cible.menageId } : { personnelId: cible.personnelId } });
}

/** Envoie à tous les appareils de la personne ; les abonnements expirés sont supprimés. */
export async function envoyerPush(cible: CiblePush, message: MessagePush): Promise<ResultatEnvoi> {
  const appareils = await appareilsDe(cible);
  if (appareils.length === 0) return { envoye: false, fournisseur: 'web-push', erreur: 'Aucun téléphone avec les notifications activées' };
  if (!pushConfigure()) {
    console.info('[push:mock] %s (%d appareil(s)) -> %s : %s', JSON.stringify(cible), appareils.length, message.titre, message.texte);
    return { envoye: true, fournisseur: 'mock' };
  }
  preparer();
  const charge = JSON.stringify({ titre: message.titre, texte: message.texte, url: message.url });
  let reussis = 0;
  let derniere = '';
  await Promise.all(
    appareils.map(async (a) => {
      try {
        await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, charge, { TTL: 24 * 3600 });
        reussis++;
      } catch (e) {
        const statut = (e as { statusCode?: number }).statusCode;
        derniere = statut ? `HTTP ${statut}` : e instanceof Error ? e.message : 'Erreur inconnue';
        // 404 / 410 : le navigateur a retiré l'autorisation ou l'abonnement a expiré.
        if (statut === 404 || statut === 410) await prisma.abonnementPush.delete({ where: { id: a.id } }).catch(() => undefined);
      }
    }),
  );
  return reussis > 0 ? { envoye: true, fournisseur: 'web-push' } : { envoye: false, fournisseur: 'web-push', erreur: derniere || 'Échec de l’envoi' };
}
