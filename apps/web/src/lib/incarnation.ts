import { garderJeton, lireJeton } from './espace-api';
import { garderJetonGestion, lireJetonGestion } from './gestion-api';

/**
 * « Se connecter en tant que » côté navigateur : le jeton de l'administrateur est mis de côté
 * le temps de la connexion, puis remis en place par « Revenir à mon compte ».
 */
const CLE_ORIGINE = 'benime_jeton_origine';
const CLE_ABONNE_AVANT = 'benime_jeton_abonne_avant';

export type EspaceIncarne = 'gestion' | 'terrain' | 'abonne';

export interface Incarnation {
  /** L'administrateur qui a ouvert la connexion. */
  par: string;
  /** Aperçu d'un rôle (sans compte réel) : le nom du rôle. */
  apercuRole: string | null;
}

const lire = (cle: string) => {
  try {
    return window.localStorage.getItem(cle);
  } catch {
    return null;
  }
};
const ecrire = (cle: string, valeur: string | null) => {
  try {
    if (valeur === null) window.localStorage.removeItem(cle);
    else window.localStorage.setItem(cle, valeur);
  } catch {
    /* navigation privée */
  }
};

export const estIncarne = () => lire(CLE_ORIGINE) !== null;

/** Ouvre la page en la rechargeant toujours (même adresse ou simple changement d'ancre compris). */
function recharger(chemin: string, ancre = '') {
  if (window.location.pathname === chemin) {
    window.location.hash = ancre;
    window.location.reload();
  } else {
    window.location.assign(chemin + (ancre ? `#${ancre}` : ''));
  }
}

/** Ouvre l'espace avec le jeton reçu, après avoir mis de côté celui de l'administrateur. */
export function ouvrirEnTantQue(jeton: string, espace: EspaceIncarne, locale: string) {
  if (!estIncarne()) {
    ecrire(CLE_ORIGINE, lireJetonGestion() ?? '');
    ecrire(CLE_ABONNE_AVANT, lireJeton() ?? '');
  }
  if (espace === 'abonne') garderJeton(jeton);
  else garderJetonGestion(jeton);
  recharger(`/${locale}/${espace === 'abonne' ? 'espace' : espace}`);
}

/** Termine la connexion « en tant que » et rouvre le back-office avec le compte de l'administrateur. */
export function revenirAMonCompte(locale: string) {
  const origine = lire(CLE_ORIGINE);
  const abonneAvant = lire(CLE_ABONNE_AVANT);
  garderJetonGestion(origine || null);
  garderJeton(abonneAvant || null);
  ecrire(CLE_ORIGINE, null);
  ecrire(CLE_ABONNE_AVANT, null);
  recharger(`/${locale}/gestion`, 'equipe');
}
