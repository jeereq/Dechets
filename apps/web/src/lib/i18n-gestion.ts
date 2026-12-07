import { EN } from './i18n-gestion-en';
import { EN_API, ERREURS_EN } from './i18n-gestion-erreurs';

/**
 * Langue du back-office. Les textes y sont écrits en français ; trad('…') renvoie leur traduction
 * anglaise quand le back-office est ouvert sous /en/. Changer de langue recharge la page (voir
 * Barre), si bien que les libellés calculés au chargement suivent aussi.
 */
export type LangueGestion = 'fr' | 'en';

let langueFixee: LangueGestion | null = null;

/** Fixée par le back-office d'après l'adresse (/fr/gestion ou /en/gestion). */
export function definirLangueGestion(l: LangueGestion) {
  langueFixee = l;
}

export function langueGestion(): LangueGestion {
  if (langueFixee) return langueFixee;
  if (typeof window !== 'undefined') return /^\/en(\/|$)/.test(window.location.pathname) ? 'en' : 'fr';
  return 'fr';
}

const manquants = new Set<string>();

/** Le texte dans la langue du back-office (le français sert de clé). */
export function trad(fr: string): string {
  if (langueGestion() === 'fr') return fr;
  const en = EN[fr];
  if (en === undefined) {
    if (process.env.NODE_ENV !== 'production' && !manquants.has(fr)) {
      manquants.add(fr);
      console.warn('[i18n gestion] traduction manquante :', fr);
    }
    return fr;
  }
  return en;
}

/** Texte à trous : tradf('{0} équipe{1}', n, n > 1 ? 's' : ''). */
export function tradf(gabarit: string, ...valeurs: unknown[]): string {
  return trad(gabarit).replace(/\{(\d+)\}/g, (_, i: string) => String(valeurs[Number(i)] ?? ''));
}

/** Locale des dates et nombres affichés. */
export const localeDates = () => (langueGestion() === 'en' ? 'en-GB' : 'fr-FR');

/** Les messages de l'API sont en français : traduits s'ils sont connus (texte exact ou gabarit). */
export function traduireErreur(message: string): string {
  if (langueGestion() === 'fr') return message;
  const fixe = EN_API[message] ?? EN[message];
  if (fixe) return fixe;
  for (const [motif, en] of ERREURS_EN) {
    const m = message.match(motif);
    if (m) return en.replace(/\$(\d)/g, (_, i: string) => m[Number(i)] ?? '');
  }
  return message;
}
