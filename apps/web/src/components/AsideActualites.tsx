import Link from 'next/link';
import { RUBRIQUES, type Rubrique } from '@benime/shared';
import { cheminActualite, type ActualitePublique } from '@/lib/api';
import { getDictionnaire, lien, type Locale } from '@/lib/i18n';
import { dateLisible, enLangue, IconeRubrique, nomRubrique } from './ActualitesSite';

type Valeurs = { q?: string; rubrique?: Rubrique; annee?: number; ordre?: 'recentes' | 'anciennes' };

/** Adresse de la liste avec ces filtres (page 1). */
export function adresseFiltree(locale: Locale, v: Valeurs) {
  const p = new URLSearchParams();
  if (v.q) p.set('q', v.q);
  if (v.rubrique) p.set('rubrique', v.rubrique);
  if (v.annee) p.set('annee', String(v.annee));
  if (v.ordre === 'anciennes') p.set('ordre', 'anciennes');
  const s = p.toString();
  return s ? `${lien(locale, 'actualites')}?${s}` : lien(locale, 'actualites');
}

/** Encart d'inscription, à côté des actualités. */
export function EncartService({ locale }: { locale: Locale }) {
  const t = getDictionnaire(locale).actualites;
  return (
    <section className="actus-encart">
      <h2>{t.encartTitre}</h2>
      <p>{t.encartTexte}</p>
      <Link className="bouton bouton--soleil" href={lien(locale, 'espace')}>
        {t.encartBouton}
      </Link>
      <Link className="actus-encart__lien" href={lien(locale, 'zones')}>
        {t.encartZones} →
      </Link>
    </section>
  );
}

/** Colonne de la liste (ordinateur) : rubriques, années et encart. */
export function AsideListe({
  locale,
  valeurs,
  rubriques,
  annees,
}: {
  locale: Locale;
  valeurs: Valeurs;
  rubriques: Partial<Record<Rubrique, number>>;
  annees: number[];
}) {
  const t = getDictionnaire(locale).actualites;
  const total = Object.values(rubriques).reduce((a, b) => a + (b ?? 0), 0);
  return (
    <aside className="actus-aside">
      <nav className="actus-bloc" aria-label={t.parRubrique}>
        <h2 className="actus-bloc__titre">{t.parRubrique}</h2>
        <ul className="actus-liste">
          <li>
            <Link href={adresseFiltree(locale, { ...valeurs, rubrique: undefined })} className={!valeurs.rubrique ? 'actif' : undefined} aria-current={!valeurs.rubrique ? 'page' : undefined}>
              <span>{t.toutesRubriques}</span>
              <span className="actus-liste__n">{total}</span>
            </Link>
          </li>
          {RUBRIQUES.filter((r) => rubriques[r] || valeurs.rubrique === r).map((r) => (
            <li key={r}>
              <Link
                href={adresseFiltree(locale, { ...valeurs, rubrique: r })}
                className={`actu__rubrique--${r.toLowerCase()}${valeurs.rubrique === r ? ' actif' : ''}`}
                aria-current={valeurs.rubrique === r ? 'page' : undefined}
              >
                <span className="actus-liste__icone">
                  <IconeRubrique r={r} taille={18} />
                </span>
                <span>{nomRubrique(r, locale)}</span>
                <span className="actus-liste__n">{rubriques[r] ?? 0}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {annees.length > 1 ? (
        <nav className="actus-bloc" aria-label={t.parAnnee}>
          <h2 className="actus-bloc__titre">{t.parAnnee}</h2>
          <div className="actus-annees">
            <Link href={adresseFiltree(locale, { ...valeurs, annee: undefined })} className={!valeurs.annee ? 'actif' : undefined}>
              {t.toutesAnnees}
            </Link>
            {annees.map((a) => (
              <Link key={a} href={adresseFiltree(locale, { ...valeurs, annee: a })} className={valeurs.annee === a ? 'actif' : undefined}>
                {a}
              </Link>
            ))}
          </div>
        </nav>
      ) : null}
      <EncartService locale={locale} />
    </aside>
  );
}

/** Colonne d'un article : les dernières actualités et l'encart. */
export function AsideArticle({ locale, autres }: { locale: Locale; autres: ActualitePublique[] }) {
  const t = getDictionnaire(locale).actualites;
  return (
    <aside className="actus-aside actus-aside--article">
      {autres.length ? (
        <section className="actus-bloc">
          <h2 className="actus-bloc__titre">{t.dernieresCourt}</h2>
          <ul className="actus-recents">
            {autres.map((a) => (
              <li key={a.id}>
                <Link href={`${lien(locale, 'actualites')}/${cheminActualite(a)}`}>
                  <span className={`actus-recents__icone actu__media--${(a.rubrique ?? 'ANNONCE').toLowerCase()}`}>
                    <IconeRubrique r={a.rubrique ?? 'ANNONCE'} taille={18} />
                  </span>
                  <span>
                    <strong>{enLangue(a, locale).titre}</strong>
                    <small>{dateLisible(a.publieLe, locale)}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <EncartService locale={locale} />
    </aside>
  );
}
