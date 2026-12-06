import type { CommunePublique } from '@benime/shared';
import { getCommunes } from './api';
import { getDictionnaire, type Dictionnaire, type Locale } from './i18n';

/** « Lingwala », « Lingwala et Gombe », « Lingwala, Gombe et Limete » ; « Kinshasa » si aucune n'est ouverte. */
export function nomsDesservis(communes: CommunePublique[], locale: Locale): string {
  const noms = communes.filter((c) => c.statut === 'OUVERTE').map((c) => c.nom);
  return lister(noms, locale) || 'Kinshasa';
}

export function lister(noms: string[], locale: Locale): string {
  if (noms.length <= 1) return noms[0] ?? '';
  const et = locale === 'fr' ? ' et ' : ' and ';
  return `${noms.slice(0, -1).join(', ')}${et}${noms[noms.length - 1]}`;
}

/** Nombre de menages abonnes dans les communes ouvertes, ou null si la base ne le dit pas. */
export function menagesDesservis(communes: CommunePublique[]): number | null {
  const ouvertes = communes.filter((c) => c.statut === 'OUVERTE');
  if (ouvertes.length === 0 || ouvertes.some((c) => typeof c.menages !== 'number')) return null;
  return ouvertes.reduce((somme, c) => somme + (c.menages ?? 0), 0);
}

function remplacer<T>(valeur: T, regles: Array<[string, string]>): T {
  if (typeof valeur === 'string') {
    return regles.reduce((texte, [cle, remplacement]) => texte.split(cle).join(remplacement), valeur as string) as T;
  }
  if (Array.isArray(valeur)) return valeur.map((v) => remplacer(v, regles)) as T;
  if (valeur && typeof valeur === 'object') {
    return Object.fromEntries(Object.entries(valeur).map(([k, v]) => [k, remplacer(v, regles)])) as T;
  }
  return valeur;
}

/**
 * Le dictionnaire dont les marques {communes} et {zone} sont remplacees par les communes
 * reellement ouvertes dans la base : changer le statut d'une commune dans le back-office
 * change les textes du site, sans nouvelle version.
 */
export async function getDictionnaireCommunes(locale: Locale): Promise<Dictionnaire> {
  const communes = await getCommunes();
  const noms = nomsDesservis(communes, locale);
  const ouvertes = communes.some((c) => c.statut === 'OUVERTE');
  return remplacer(getDictionnaire(locale), [
    ['{zone}', ouvertes ? `${noms}, Kinshasa` : 'Kinshasa'],
    ['{communes}', noms],
  ]);
}

/** Retire d'une liste « A, B et C » les communes deja ouvertes (elles ne sont plus « a venir »). */
export function sansOuvertes(liste: string, communes: CommunePublique[]): string {
  const ouvertes = new Set(communes.filter((c) => c.statut === 'OUVERTE').map((c) => c.nom));
  const noms = liste.split(/,\s*|\s+et\s+|\s+and\s+/).filter((n) => n && !ouvertes.has(n));
  return noms.join(', ');
}
