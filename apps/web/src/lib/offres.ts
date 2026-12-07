import { getTarifs } from '@/lib/api';
import { formaterPrix } from '@/lib/format';
import { getDictionnaire, lien, type Locale } from '@/lib/i18n';

/**
 * Les offres de la grille tarifaire, gérées dans le back-office (API /tarifs) et identifiées par leur id.
 * Si l'API ne répond pas, la grille du dictionnaire (`formules.grille`) sert de repli, avec des ids de
 * position (« g1-2 »). Le menu « Tarification » et la grille renvoient vers la page Contact, dont le
 * message est alors prérempli.
 */
export type Offre = { id: string; nom: string; prix: string; etiquette: string };
export type GroupeOffres = { titre: string; offres: Offre[] };

export async function getGroupesOffres(locale: Locale): Promise<GroupeOffres[]> {
  const tarifs = await getTarifs();
  if (tarifs.length === 0) return groupesOffres(locale);
  const titres = getDictionnaire(locale).formules.grille.map((g) => g.titre);
  return (['PAR_PASSAGE', 'MENSUELLE'] as const)
    .map((formule, g) => {
      const titre = titres[g] ?? formule;
      return {
        titre,
        offres: tarifs
          .filter((t) => t.formule === formule)
          .map((t) => {
            const nom = locale === 'en' && t.nomEn ? t.nomEn : t.nomFr;
            const prix = formaterPrix(t.montant, t.devise);
            return { id: t.id, nom, prix, etiquette: `${titre} · ${nom} (${prix})` };
          }),
      };
    })
    .filter((g) => g.offres.length > 0);
}

/** Grille du dictionnaire : repli quand l'API ne répond pas. */
export function groupesOffres(locale: Locale): GroupeOffres[] {
  return getDictionnaire(locale).formules.grille.map((groupe, g) => ({
    titre: groupe.titre,
    offres: groupe.lignes.map((ligne, l) => ({
      id: `g${g}-${l}`,
      nom: ligne.nom,
      prix: ligne.prix,
      etiquette: `${groupe.titre} · ${ligne.nom} (${ligne.prix})`,
    })),
  }));
}

/** id -> libellé complet, pour préremplir le message du formulaire de contact. */
export function etiquettesOffres(locale: Locale): Record<string, string> {
  return Object.fromEntries(groupesOffres(locale).flatMap((g) => g.offres.map((o) => [o.id, o.etiquette])));
}

/** Adresse de la page Contact avec l'offre choisie, ouverte sur le formulaire. */
export function lienOffre(locale: Locale, id: string): string {
  return `${lien(locale, 'questions')}?offre=${id}#ecrire`;
}
