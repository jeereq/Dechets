/** Rubriques des actualités : choisies à la rédaction, elles servent de filtres sur le site. */
export const RUBRIQUES = ['ANNONCE', 'COLLECTE', 'ENERGIE', 'ENTREPRISE', 'EVENEMENT', 'CONSEIL'] as const;
export type Rubrique = (typeof RUBRIQUES)[number];

export const LIBELLES_RUBRIQUE: Record<Rubrique, { fr: string; en: string }> = {
  ANNONCE: { fr: 'Annonces', en: 'Announcements' },
  COLLECTE: { fr: 'Collecte et passages', en: 'Collection and pickups' },
  ENERGIE: { fr: 'Énergie', en: 'Energy' },
  ENTREPRISE: { fr: 'Vie de BENIME', en: 'Life at BENIME' },
  EVENEMENT: { fr: 'Événements', en: 'Events' },
  CONSEIL: { fr: 'Conseils', en: 'Tips' },
};

export const estRubrique = (x: unknown): x is Rubrique => typeof x === 'string' && (RUBRIQUES as readonly string[]).includes(x);

/** Durée de lecture estimée (200 mots par minute, au moins une minute). */
export const minutesDeLecture = (texte: string) => Math.max(1, Math.round(texte.trim().split(/\s+/).filter(Boolean).length / 200));
