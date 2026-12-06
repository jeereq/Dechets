import { env } from '../env.js';

/**
 * Envoi des alertes aux menages.
 *
 * Deux canaux, une seule interface. Tant qu'un fournisseur n'est pas branche,
 * le mode « mock » journalise le message au lieu de l'envoyer : le reste du
 * code ne change pas le jour ou les identifiants arrivent.
 */

export interface MessageSortant {
  telephone: string; // format international, +243...
  texte: string;
}

export interface ResultatEnvoi {
  envoye: boolean;
  fournisseur: string;
  reference?: string;
  erreur?: string;
}

const DELAI_SMS_MS = 10_000;

/**
 * Dream Digital (papi.dream-digital.info) : un simple GET avec le compte, le mot de passe,
 * l'expediteur, le numero (sans « + ») et le texte. Les identifiants restent dans l'environnement
 * (SMS_API_ID, SMS_API_KEY) et ne sont jamais ecrits dans les journaux.
 */
async function envoyerSmsDreamDigital(message: MessageSortant): Promise<ResultatEnvoi> {
  const fournisseur = 'dream-digital';
  try {
    const url = new URL(env.SMS_API_URL as string);
    url.search = new URLSearchParams({
      api_id: env.SMS_API_ID ?? '',
      api_password: env.SMS_API_KEY ?? '',
      sms_type: 'T',
      encoding: '',
      sender_id: env.SMS_SENDER_ID,
      phonenumber: message.telephone.replace(/^\+/, ''),
      textmessage: message.texte,
    }).toString();

    const reponse = await fetch(url, { signal: AbortSignal.timeout(DELAI_SMS_MS) });
    const brut = (await reponse.text().catch(() => '')).slice(0, 300);

    // Le fournisseur repond du JSON ; on ne connait pas tous ses codes d'echec, donc on lit
    // le statut s'il y en a un et on garde la reponse brute dans le journal pour comprendre.
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(brut) as Record<string, unknown>;
    } catch {
      /* reponse non JSON */
    }
    const statut = String(json.status ?? json.Status ?? json.state ?? '').toLowerCase();
    const echec =
      !reponse.ok ||
      ['f', 'e', 'fail', 'failed', 'failure', 'error', 'rejected'].includes(statut) ||
      /\b(invalid|error|failed|unauthori[sz]ed|insufficient)\b/i.test(brut);

    if (echec) {
      console.error('[sms:%s] echec vers %s : HTTP %d %s', fournisseur, message.telephone, reponse.status, brut);
      return { envoye: false, fournisseur, erreur: `HTTP ${reponse.status} ${brut}`.trim() };
    }

    const reference = json.message_id ?? json.messageId ?? json.MessageId ?? json.id;
    return { envoye: true, fournisseur, reference: reference === undefined ? undefined : String(reference) };
  } catch (erreur) {
    const texte = erreur instanceof Error ? erreur.message : 'Erreur inconnue';
    console.error('[sms:%s] echec vers %s : %s', fournisseur, message.telephone, texte);
    return { envoye: false, fournisseur, erreur: texte };
  }
}

export async function envoyerSms(message: MessageSortant): Promise<ResultatEnvoi> {
  if (env.SMS_PROVIDER === 'mock' || !env.SMS_API_URL || !env.SMS_API_KEY) {
    console.info('[sms:mock] %s -> %s', message.telephone, message.texte);
    return { envoye: true, fournisseur: 'mock' };
  }

  if (env.SMS_PROVIDER === 'dream-digital') {
    if (!env.SMS_API_ID) {
      console.error('[sms] SMS_PROVIDER=dream-digital mais SMS_API_ID est vide.');
      return { envoye: false, fournisseur: 'dream-digital', erreur: 'SMS_API_ID manquant' };
    }
    return envoyerSmsDreamDigital(message);
  }

  try {
    const reponse = await fetch(env.SMS_API_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${env.SMS_API_KEY}`,
      },
      body: JSON.stringify({
        to: message.telephone,
        from: env.SMS_SENDER_ID,
        text: message.texte,
      }),
      signal: AbortSignal.timeout(DELAI_SMS_MS),
    });

    if (!reponse.ok) {
      return {
        envoye: false,
        fournisseur: env.SMS_PROVIDER,
        erreur: `HTTP ${reponse.status}`,
      };
    }

    const corps = (await reponse.json().catch(() => ({}))) as { id?: string };
    return { envoye: true, fournisseur: env.SMS_PROVIDER, reference: corps.id };
  } catch (erreur) {
    return {
      envoye: false,
      fournisseur: env.SMS_PROVIDER,
      erreur: erreur instanceof Error ? erreur.message : 'Erreur inconnue',
    };
  }
}

export async function envoyerWhatsapp(message: MessageSortant): Promise<ResultatEnvoi> {
  if (
    env.WHATSAPP_PROVIDER === 'mock' ||
    !env.WHATSAPP_PHONE_NUMBER_ID ||
    !env.WHATSAPP_TOKEN
  ) {
    console.info('[whatsapp:mock] %s -> %s', message.telephone, message.texte);
    return { envoye: true, fournisseur: 'mock' };
  }

  try {
    const url = `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
    const reponse = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${env.WHATSAPP_TOKEN}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: message.telephone,
        type: 'text',
        text: { body: message.texte },
      }),
    });

    if (!reponse.ok) {
      return {
        envoye: false,
        fournisseur: 'meta-cloud',
        erreur: `HTTP ${reponse.status}`,
      };
    }

    return { envoye: true, fournisseur: 'meta-cloud' };
  } catch (erreur) {
    return {
      envoye: false,
      fournisseur: 'meta-cloud',
      erreur: erreur instanceof Error ? erreur.message : 'Erreur inconnue',
    };
  }
}
