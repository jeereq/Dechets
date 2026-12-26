import { COMMUNES_KINSHASA, type CommunePublique, type Rubrique } from '@benime/shared';
import { suivre } from './chargement';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/**
 * Le site doit s'afficher meme si l'API est arretee : chaque lecture a une
 * valeur de repli. Un site public qui tombe parce qu'une API tousse n'est pas
 * acceptable ici.
 */
/** Étiquette de toutes les lectures publiques : le back-office la fait rafraîchir dès qu'il change le site. */
export const ETIQUETTE_SITE = 'site';

async function lire<T>(chemin: string, repli: T, revalidate = 300): Promise<T> {
  try {
    const reponse = await fetch(`${BASE}${chemin}`, { next: { revalidate, tags: [ETIQUETTE_SITE] } });
    if (!reponse.ok) return repli;
    const corps = (await reponse.json()) as { data: T };
    return corps.data ?? repli;
  } catch {
    return repli;
  }
}

const COMMUNES_REPLI: CommunePublique[] = COMMUNES_KINSHASA.map((c) => ({
  slug: c.slug,
  nom: c.nom,
  statut: c.statut,
  menages: null,
  ouverteLe: null,
}));

export function getCommunes(): Promise<CommunePublique[]> {
  return lire<CommunePublique[]>('/communes', COMMUNES_REPLI, 60);
}

export interface MembreSite {
  id: string;
  nom: string;
  fonction: { fr: string; en: string };
  presentation: { fr: string; en: string } | null;
  photo: string | null;
}

/** Equipe publiee depuis le back-office. Vide si l'API est arretee : la section disparait. */
export function getEquipeSite(): Promise<MembreSite[]> {
  return lire<MembreSite[]>('/equipe', [], 60);
}

export interface RealisationPublique {
  id: string;
  lieu: string;
  date: string;
  legende: string | null;
  photoAvant: string;
  photoApres: string;
  /** Courte vidéo du chantier, facultative. */
  video?: string | null;
}

/** Avant/après publiés depuis le back-office. Vide si l'API est arrêtée : la section disparaît. */
export interface ActualitePublique {
  id: string;
  titre: string;
  texte: string;
  titreEn: string | null;
  texteEn: string | null;
  photo: string | null;
  video?: string | null;
  rubrique?: Rubrique;
  publieLe: string | null;
}

export interface FiltresActualites {
  q?: string;
  rubrique?: Rubrique;
  annee?: number;
  ordre?: 'recentes' | 'anciennes';
}

export interface FilActualites {
  total: number;
  page: number;
  taille: number;
  elements: ActualitePublique[];
  /** Combien par rubrique (avec la recherche et l'année), années qui ont des publications, total sans filtre. */
  filtres?: { rubriques: Partial<Record<Rubrique, number>>; annees: number[]; tout: number };
}

/** Les publications du fil d'actualités affichées sur le site (page Actualités et accueil). */
export function getActualites(page = 1, taille = 9, f: FiltresActualites = {}) {
  const p = new URLSearchParams({ page: String(page), taille: String(taille) });
  if (f.q) p.set('q', f.q);
  if (f.rubrique) p.set('rubrique', f.rubrique);
  if (f.annee) p.set('annee', String(f.annee));
  if (f.ordre && f.ordre !== 'recentes') p.set('ordre', f.ordre);
  return lire<FilActualites>(`/actualites?${p}`, { total: 0, page, taille, elements: [] }, 60);
}

/** Adresse d'une actualité : son titre lisible, puis son identifiant (seul l'identifiant compte). */
export function cheminActualite(a: { id: string; titre: string }): string {
  const lisible = a.titre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
    .replace(/-+$/g, '');
  return lisible ? `${lisible}-${a.id}` : a.id;
}

/** Identifiant d'une actualité depuis son adresse (après le dernier tiret). */
export const idDepuisChemin = (chemin: string) => decodeURIComponent(chemin).split('-').pop() ?? '';

/** Une actualité en entier, avec trois autres à lire ensuite ; null si elle n'est pas (ou plus) en ligne. */
export function getActualite(id: string) {
  type Voisine = Pick<ActualitePublique, 'id' | 'titre' | 'titreEn' | 'publieLe'> | null;
  return lire<(ActualitePublique & { autres: ActualitePublique[]; precedente?: Voisine; suivante?: Voisine }) | null>(`/actualites/${encodeURIComponent(id)}`, null, 60);
}

export function getRealisations(): Promise<RealisationPublique[]> {
  return lire<RealisationPublique[]>('/realisations', [], 60);
}

export interface ReglagesPublics {
  prix_par_passage?: string;
  prix_mensuel?: string;
  passages_par_semaine?: string;
  devise?: string;
  devise_mensuel?: string;
  stat_plastique_tonnes?: string;
  stat_part_valorisee?: string;
}

const REGLAGES_REPLI: ReglagesPublics = {
  prix_par_passage: '6000',
  prix_mensuel: '15',
  passages_par_semaine: '1',
  devise: 'CDF',
  devise_mensuel: 'USD',
};

export function getReglages(): Promise<ReglagesPublics> {
  return lire<ReglagesPublics>('/reglages/publics', REGLAGES_REPLI);
}

export async function envoyerLead(payload: {
  telephone: string;
  communeSlug: string;
}): Promise<{ ok: boolean; message?: string }> {
  try {
    const reponse = await suivre(
      fetch(`${BASE}/leads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    );

    if (reponse.ok) return { ok: true };

    const corps = (await reponse.json().catch(() => ({}))) as { erreur?: string };
    return { ok: false, message: corps.erreur };
  } catch {
    return { ok: false };
  }
}

export async function envoyerContact(payload: {
  nom: string;
  telephone: string;
  email: string;
  message: string;
}): Promise<{ ok: boolean; message?: string }> {
  try {
    const reponse = await suivre(
      fetch(`${BASE}/contact`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }),
    );

    if (reponse.ok) return { ok: true };

    const corps = (await reponse.json().catch(() => ({}))) as { erreur?: string };
    return { ok: false, message: corps.erreur };
  } catch {
    return { ok: false };
  }
}

export const API_BASE = BASE;

/** Une ligne de la grille tarifaire, gérée dans le back-office. */
export interface TarifPublic {
  id: string;
  formule: 'PAR_PASSAGE' | 'MENSUELLE';
  nomFr: string;
  nomEn: string | null;
  montant: number;
  devise: string;
  symbole: string;
  reference: boolean;
}

/** Vide si l'API est arrêtée : le site retombe alors sur la grille du dictionnaire. */
export function getTarifs(): Promise<TarifPublic[]> {
  return lire<TarifPublic[]>('/tarifs', [], 60);
}
