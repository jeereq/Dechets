/** Regroupe des communes et compte leurs occurrences : la plus fournie d'abord. */
export function compterParCommune(communes: Array<{ slug: string; nom: string }>) {
  const parSlug = new Map<string, { slug: string; nom: string; nombre: number }>();
  for (const c of communes) {
    const z = parSlug.get(c.slug) ?? { slug: c.slug, nom: c.nom, nombre: 0 };
    z.nombre += 1;
    parSlug.set(c.slug, z);
  }
  return [...parSlug.values()].sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom));
}
