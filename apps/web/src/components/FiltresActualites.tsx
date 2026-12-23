'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { RUBRIQUES, type Rubrique } from '@benime/shared';

interface Textes {
  rechercher: string;
  rechercherAide: string;
  filtrer: string;
  rubrique: string;
  toutesRubriques: string;
  annee: string;
  toutesAnnees: string;
  ordre: string;
  recentes: string;
  anciennes: string;
}

/**
 * Filtres de la page Actualités : recherche, rubrique, année et ordre. Un simple formulaire GET
 * (il marche sans JavaScript) ; les listes l'envoient dès qu'on change de choix.
 */
export function FiltresActualites({
  action,
  valeurs,
  rubriques,
  annees,
  noms,
  t,
}: {
  action: string;
  valeurs: { q?: string; rubrique?: Rubrique; annee?: number; ordre?: 'recentes' | 'anciennes' };
  rubriques: Partial<Record<Rubrique, number>>;
  annees: number[];
  noms: Record<Rubrique, string>;
  t: Textes;
}) {
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const envoyer = () => form.current?.requestSubmit();
  const totalRubriques = Object.values(rubriques).reduce((a, b) => a + (b ?? 0), 0);
  // Lien d'une rubrique en gardant la recherche, l'année et l'ordre (et en revenant à la page 1).
  const vers = (r?: Rubrique) => {
    const p = new URLSearchParams();
    if (valeurs.q) p.set('q', valeurs.q);
    if (r) p.set('rubrique', r);
    if (valeurs.annee) p.set('annee', String(valeurs.annee));
    if (valeurs.ordre === 'anciennes') p.set('ordre', 'anciennes');
    const s = p.toString();
    return s ? `${action}?${s}` : action;
  };

  return (
    <div className="actus-filtres">
      <form
        ref={form}
        className="actus-filtres__barre"
        method="get"
        action={action}
        role="search"
        onSubmit={(e) => {
          // Une adresse propre : seulement les filtres choisis (pas de « q=&annee= »).
          e.preventDefault();
          const p = new URLSearchParams();
          for (const [cle, valeur] of new FormData(e.currentTarget)) {
            const v = String(valeur).trim();
            if (v && !(cle === 'ordre' && v === 'recentes')) p.set(cle, v);
          }
          const q = p.toString();
          router.push(q ? `${action}?${q}` : action, { scroll: false });
        }}
      >
        {valeurs.rubrique ? <input type="hidden" name="rubrique" value={valeurs.rubrique} /> : null}
        <label className="actus-filtres__recherche">
          <span className="sr-only">{t.rechercher}</span>
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input type="search" name="q" defaultValue={valeurs.q ?? ''} placeholder={t.rechercher} title={t.rechercherAide} maxLength={80} />
        </label>
        <label className="actus-filtres__choix">
          <span className="sr-only">{t.annee}</span>
          <select name="annee" defaultValue={valeurs.annee ? String(valeurs.annee) : ''} onChange={envoyer}>
            <option value="">{t.toutesAnnees}</option>
            {annees.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="actus-filtres__choix">
          <span className="sr-only">{t.ordre}</span>
          <select name="ordre" defaultValue={valeurs.ordre ?? 'recentes'} onChange={envoyer}>
            <option value="recentes">{t.recentes}</option>
            <option value="anciennes">{t.anciennes}</option>
          </select>
        </label>
        <button type="submit" className="bouton bouton--principal actus-filtres__bouton">
          {t.filtrer}
        </button>
      </form>
      <nav className="actus-filtres__rubriques" aria-label={t.rubrique}>
        <Link href={vers()} className={`actus-puce${!valeurs.rubrique ? ' actus-puce--active' : ''}`} aria-current={!valeurs.rubrique ? 'page' : undefined} scroll={false}>
          {t.toutesRubriques} <span>{totalRubriques}</span>
        </Link>
        {RUBRIQUES.filter((r) => rubriques[r] || valeurs.rubrique === r).map((r) => (
          <Link
            key={r}
            href={vers(r)}
            className={`actus-puce${valeurs.rubrique === r ? ' actus-puce--active' : ''}`}
            aria-current={valeurs.rubrique === r ? 'page' : undefined}
            scroll={false}
          >
            {noms[r]} <span>{rubriques[r] ?? 0}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
