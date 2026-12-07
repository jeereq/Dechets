/**
 * Assistant de la plateforme : il répond aux questions sur les fonctionnalités à partir d'une base de
 * fiches écrite à la main (aucun service externe : gratuit, rapide, et utilisable hors réseau).
 * La recherche ignore accents, majuscules et mots vides, et rapproche les mots de même famille
 * (« encaisser » trouve « encaissement »).
 */

export interface Fiche {
  id: string;
  /** La question telle qu'on la propose en suggestion. */
  titre: string;
  /** Mots et expressions qui mènent à cette fiche. */
  mots: string[];
  /** Paragraphes ; une ligne qui commence par « • » devient un élément de liste. */
  reponse: string[];
  /** Bouton sous la réponse ; `cible` est interprétée par l'écran qui héberge l'assistant. */
  action?: { libelle: string; cible: string };
  /** Postes qui voient cette fiche (toutes si absent). */
  pour?: string[];
}

export interface Resultat {
  fiche: Fiche | null;
  /** Autres fiches proches, à proposer. */
  proches: Fiche[];
}

const VIDES = new Set(
  (
    'a au aux avec ce ces comment combien dans de des du elle en est et il je j la le les leur ma me mes mon ne ou où par pas pour qu que quel quelle quels quelles qui sa se ses son sur ta te tes ton tu un une vos votre vous y est-ce faire fait faut peut peux puis-je dois doit-on on c d l m n s t ' +
    'the a an and are can do does how i in is it my of on or the to what where which who why with you your me at be by for from have'
  ).split(' '),
);

/** minuscules, sans accents ni ponctuation. */
export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function mots(texte: string): string[] {
  return normaliser(texte)
    .split(' ')
    .filter((m) => m.length > 1 && !VIDES.has(m));
}

/** Racine grossière : terminaisons courantes retirées, puis 5 lettres au plus (« encaisser » = « encaissement »). */
const racine = (m: string) => {
  const r = m.length > 4 ? m.replace(/(ements|ement|ations|ation|ent|ez|er|es|e|s|x)$/, '') : m.replace(/(s|x)$/, '');
  return r.slice(0, 5);
};

/** Dans combien de fiches apparaît chaque racine : un mot rare pèse plus qu'un mot partout. */
const frequences = new WeakMap<Fiche[], Map<string, number>>();
function frequence(fiches: Fiche[]) {
  let f = frequences.get(fiches);
  if (!f) {
    f = new Map();
    for (const fiche of fiches) {
      for (const r of new Set(fiche.mots.flatMap(mots).map(racine))) f.set(r, (f.get(r) ?? 0) + 1);
    }
    frequences.set(fiches, f);
  }
  return f;
}

function score(question: string[], fiche: Fiche, freq: Map<string, number>): number {
  const cles = fiche.mots.flatMap(mots);
  const titre = mots(fiche.titre);
  const texte = new Set(mots(fiche.reponse.join(' ')).map(racine));
  let total = 0;
  for (const q of question) {
    const rq = racine(q);
    let meilleur = 0;
    for (const c of cles) {
      if (c === q) meilleur = Math.max(meilleur, 3);
      else if (racine(c) === rq && q.length >= 4) meilleur = Math.max(meilleur, 2);
    }
    if (meilleur === 0 && titre.some((t) => t === q || (q.length >= 4 && racine(t) === rq))) meilleur = 1;
    // Mot rare : poids plein ; mot présent dans beaucoup de fiches : poids réduit.
    if (meilleur > 0) meilleur *= 2 / (1 + Math.min(freq.get(rq) ?? 1, 4) / 2);
    // Le mot apparaît dans la réponse : petit bonus qui départage.
    if (texte.has(rq)) meilleur += 0.5;
    total += meilleur;
  }
  // Une expression entière de la fiche retrouvée telle quelle dans la question compte double.
  const phrase = normaliser(question.join(' '));
  for (const expression of fiche.mots) {
    const e = normaliser(expression);
    if (e.includes(' ') && phrase.includes(e)) total += 3;
  }
  return total;
}

export function chercher(question: string, fiches: Fiche[]): Resultat {
  const q = mots(question);
  if (q.length === 0) return { fiche: null, proches: [] };
  const freq = frequence(fiches);
  const classees = fiches
    .map((f) => ({ f, s: score(q, f, freq) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  const premier = classees[0];
  if (!premier || premier.s < 3) return { fiche: null, proches: classees.slice(0, 3).map((x) => x.f) };
  return { fiche: premier.f, proches: classees.slice(1, 4).filter((x) => x.s >= 3).map((x) => x.f) };
}

/** Les fiches visibles : `pour` liste des postes (terrain) ou des droits (back-office) ; il en faut un. */
export const pourPoste = (fiches: Fiche[], poste?: string, droits: readonly string[] = []) =>
  fiches.filter((f) => !f.pour || f.pour.some((x) => x === poste || droits.includes(x)));

const SALUTS = /^(bonjour|bonsoir|salut|hello|hi|hey|coucou|mbote)\b/;
const MERCIS = /^(merci|thanks|thank you|super|parfait|ok|d accord)\b/;

/** Petites phrases de politesse, reconnues avant la recherche. */
export function politesse(question: string, langue: 'fr' | 'en'): string | null {
  const q = normaliser(question);
  if (SALUTS.test(q) && mots(question).length <= 2) return langue === 'en' ? 'Hello! What would you like to know?' : 'Bonjour ! Que voulez-vous savoir ?';
  if (MERCIS.test(q) && mots(question).length <= 3) return langue === 'en' ? 'You’re welcome. Anything else?' : 'Avec plaisir. Autre chose ?';
  return null;
}
