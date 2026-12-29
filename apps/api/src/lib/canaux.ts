import { prisma } from '../prisma.js';

/**
 * Canaux de communication : SMS, WhatsApp et notification push (sur le téléphone, dans l'application).
 * La direction choisit, dans Réglages › Messages :
 * - les canaux utilisés par la plateforme (un, deux ou les trois) ;
 * - pour chaque type de message, par quel(s) canal(aux) il part.
 */

export type CanalEnvoi = 'SMS' | 'WHATSAPP' | 'PUSH';
export const CANAUX: CanalEnvoi[] = ['SMS', 'WHATSAPP', 'PUSH'];

/** Interrupteur général de chaque canal (réglage « false » : coupé pour tous). */
export const CLE_CANAL: Record<CanalEnvoi, string> = { SMS: 'canal_sms', WHATSAPP: 'canal_whatsapp', PUSH: 'canal_push' };

export type TypeMessage =
  | 'codes'
  | 'compte'
  | 'commune'
  | 'demandes'
  | 'paiements'
  | 'passages_a_payer'
  | 'actualites_abonnes'
  | 'prospects'
  | 'planning'
  | 'alertes_chefs'
  | 'fonds_equipe'
  | 'actualites_equipes';

export interface DefinitionType {
  id: TypeMessage;
  public: 'abonnes' | 'equipes' | 'prospects';
  libelle: string;
  detail: string;
  /** Les canaux possibles : un code de connexion ne peut pas partir en push (la personne n'est pas connectée). */
  permis: CanalEnvoi[];
  /** Le choix de départ, tant que la direction n'a rien changé (ce qui se faisait avant). */
  defaut: CanalEnvoi[];
}

export const TYPES_MESSAGES: DefinitionType[] = [
  { id: 'codes', public: 'abonnes', libelle: 'Codes de connexion', detail: 'Code à six chiffres pour se connecter ou changer son mot de passe (abonnés et personnel).', permis: ['SMS', 'WHATSAPP'], defaut: ['SMS'] },
  { id: 'compte', public: 'abonnes', libelle: 'Compte', detail: 'Bienvenue, inscription reçue, compte validé ou refusé.', permis: CANAUX, defaut: ['SMS', 'WHATSAPP'] },
  { id: 'commune', public: 'abonnes', libelle: 'Ouverture d’une commune', detail: 'Les abonnés inscrits avant l’ouverture de leur commune.', permis: CANAUX, defaut: ['SMS', 'WHATSAPP'] },
  { id: 'demandes', public: 'abonnes', libelle: 'Demandes de passage', detail: 'Demande reçue, planifiée ou annulée.', permis: CANAUX, defaut: ['SMS', 'WHATSAPP'] },
  { id: 'paiements', public: 'abonnes', libelle: 'Paiements', detail: 'Reçu de chaque paiement.', permis: CANAUX, defaut: ['SMS', 'WHATSAPP'] },
  { id: 'passages_a_payer', public: 'abonnes', libelle: 'Passages à payer', detail: 'Passage en plus fait et pas encore payé, puis rappels tant qu’il reste à payer.', permis: CANAUX, defaut: ['SMS', 'PUSH'] },
  { id: 'actualites_abonnes', public: 'abonnes', libelle: 'Actualités', detail: 'Une nouvelle publication pour les abonnés (envoyée à tous les abonnés actifs).', permis: CANAUX, defaut: ['PUSH'] },
  { id: 'prospects', public: 'prospects', libelle: 'Personnes en attente', detail: 'Ceux qui ont laissé leur numéro pour une commune pas encore desservie (pas de compte, donc pas de push).', permis: ['SMS', 'WHATSAPP'], defaut: ['SMS'] },
  { id: 'planning', public: 'equipes', libelle: 'Planning publié', detail: 'Chaque personne de l’équipe du jour : son rôle et son véhicule.', permis: CANAUX, defaut: ['SMS'] },
  { id: 'alertes_chefs', public: 'equipes', libelle: 'Alertes aux responsables', detail: 'Panne ou problème signalé sur le terrain, aux superviseurs et à la direction.', permis: CANAUX, defaut: ['SMS'] },
  { id: 'fonds_equipe', public: 'equipes', libelle: 'Demandes de fonds', detail: 'Demande reçue (aux personnes qui décident), puis accordée, payée ou refusée (à la personne qui l’a faite).', permis: CANAUX, defaut: ['PUSH', 'SMS'] },
  { id: 'actualites_equipes', public: 'equipes', libelle: 'Actualités pour les équipes', detail: 'Une nouvelle publication pour les équipes de terrain.', permis: CANAUX, defaut: ['PUSH'] },
];

export const CLE_CHOIX = 'canaux_messages';
export const CLE_REPLI = 'canal_repli_sms';

export const estTypeMessage = (x: string): x is TypeMessage => TYPES_MESSAGES.some((t) => t.id === x);

export interface ConfigCanaux {
  /** Canaux ouverts pour toute la plateforme. */
  globaux: Record<CanalEnvoi, boolean>;
  /** Pour chaque type, les canaux choisis (avant l'interrupteur général). */
  choix: Record<TypeMessage, CanalEnvoi[]>;
  /** Personne n'est joignable par les canaux choisis (pas de push activé…) : envoyer quand même par SMS. */
  repliSms: boolean;
}

export async function lireConfigCanaux(): Promise<ConfigCanaux> {
  const lignes = await prisma.reglage.findMany({ where: { cle: { in: [...Object.values(CLE_CANAL), CLE_CHOIX, CLE_REPLI] } } });
  const val = (cle: string) => lignes.find((l) => l.cle === cle)?.valeur;
  let enregistre: Record<string, unknown> = {};
  try {
    enregistre = JSON.parse(val(CLE_CHOIX) ?? '{}') as Record<string, unknown>;
  } catch {
    enregistre = {};
  }
  const choix = Object.fromEntries(
    TYPES_MESSAGES.map((t) => {
      const brut = enregistre[t.id];
      const liste = Array.isArray(brut) ? (brut.filter((c) => t.permis.includes(c as CanalEnvoi)) as CanalEnvoi[]) : t.defaut;
      return [t.id, liste];
    }),
  ) as Record<TypeMessage, CanalEnvoi[]>;
  return {
    globaux: { SMS: val(CLE_CANAL.SMS) !== 'false', WHATSAPP: val(CLE_CANAL.WHATSAPP) !== 'false', PUSH: val(CLE_CANAL.PUSH) !== 'false' },
    choix,
    repliSms: val(CLE_REPLI) !== 'false',
  };
}

/**
 * Les canaux réellement utilisés pour chaque public : ouverts pour tous par la direction ET choisis
 * pour au moins un de ses types de messages (hors codes de connexion, qui partent toujours).
 * Les écrans ne proposent que ceux-là (cases SMS / WhatsApp, activation des notifications).
 */
export async function canauxActifs(config?: ConfigCanaux): Promise<Record<'abonnes' | 'equipes', CanalEnvoi[]>> {
  const c = config ?? (await lireConfigCanaux());
  const pour = (cible: 'abonnes' | 'equipes') =>
    CANAUX.filter((canal) => c.globaux[canal] && TYPES_MESSAGES.some((t) => t.public === cible && t.id !== 'codes' && c.choix[t.id].includes(canal)));
  return { abonnes: pour('abonnes'), equipes: pour('equipes') };
}

/** Les canaux par lesquels un type de message part : son choix, moins les canaux coupés pour tous. */
export async function canauxPour(type: TypeMessage, config?: ConfigCanaux): Promise<CanalEnvoi[]> {
  const c = config ?? (await lireConfigCanaux());
  return c.choix[type].filter((canal) => c.globaux[canal]);
}
