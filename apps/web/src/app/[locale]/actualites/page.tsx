import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { estRubrique, LIBELLES_RUBRIQUE, RUBRIQUES, type Rubrique } from '@benime/shared';
import { BandeauContact } from '@/components/BandeauContact';
import { Entete } from '@/components/Entete';
import { PiedDePage } from '@/components/PiedDePage';
import { TitrePage } from '@/components/TitrePage';
import { CarteActualitePublique, UneActualite } from '@/components/ActualitesSite';
import { FiltresActualites } from '@/components/FiltresActualites';
import { AsideListe } from '@/components/AsideActualites';
import { getActualites, type FiltresActualites as Filtres } from '@/lib/api';
import { estLocale, getDictionnaire, lien } from '@/lib/i18n';
import { metaPage } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!estLocale(locale)) return {};
  const t = getDictionnaire(locale).actualites;
  return metaPage({ locale, chemin: 'actualites', titre: t.titre, description: t.chapeau });
}

const TAILLE = 12;

type Recherche = { page?: string; q?: string; rubrique?: string; annee?: string; ordre?: string };

/** Le fil d'actualités public : filtres (recherche, rubrique, année, ordre), la plus récente à la une, puis les autres. */
export default async function Actualites({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Recherche> }) {
  const { locale } = await params;
  if (!estLocale(locale)) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const filtres: Filtres = {
    q: sp.q?.trim().slice(0, 80) || undefined,
    rubrique: estRubrique(sp.rubrique) ? sp.rubrique : undefined,
    annee: sp.annee && /^\d{4}$/.test(sp.annee) ? Number(sp.annee) : undefined,
    ordre: sp.ordre === 'anciennes' ? 'anciennes' : 'recentes',
  };
  const filtre = Boolean(filtres.q || filtres.rubrique || filtres.annee || filtres.ordre === 'anciennes');
  const t = getDictionnaire(locale);
  const ta = t.actualites;
  const fil = await getActualites(page, TAILLE, filtres);
  const pages = Math.max(1, Math.ceil(fil.total / TAILLE));
  const base = lien(locale, 'actualites');
  const lienPage = (n: number) => {
    const p = new URLSearchParams();
    if (filtres.q) p.set('q', filtres.q);
    if (filtres.rubrique) p.set('rubrique', filtres.rubrique);
    if (filtres.annee) p.set('annee', String(filtres.annee));
    if (filtres.ordre === 'anciennes') p.set('ordre', 'anciennes');
    if (n > 1) p.set('page', String(n));
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const noms = Object.fromEntries(RUBRIQUES.map((r) => [r, LIBELLES_RUBRIQUE[r][locale]])) as Record<Rubrique, string>;
  // À la une : la plus récente, seulement sur la première page sans filtre.
  const une = !filtre && page === 1 ? fil.elements[0] : undefined;
  const reste = une ? fil.elements.slice(1) : fil.elements;
  const rienDuTout = (fil.filtres?.tout ?? fil.total) === 0;

  return (
    <>
      <Entete locale={locale} page="actualites" />
      <main>
        <TitrePage titre={ta.titre} chapeau={ta.chapeau} photo="/photos/equipe-epi.jpg" alt="" />
        <section className="section actus-section">
          <div className="conteneur pile" style={{ gap: 26 }}>
            {rienDuTout ? (
              <p className="actus-vide">{ta.vide}</p>
            ) : (
              <div className="actus-mise">
              <div className="actus-principal">
                <FiltresActualites
                  action={base}
                  valeurs={filtres}
                  rubriques={fil.filtres?.rubriques ?? {}}
                  annees={fil.filtres?.annees ?? []}
                  noms={noms}
                  t={{
                    rechercher: ta.rechercher,
                    rechercherAide: ta.rechercherAide,
                    filtrer: ta.filtrer,
                    rubrique: ta.rubrique,
                    toutesRubriques: ta.toutesRubriques,
                    annee: ta.annee,
                    toutesAnnees: ta.toutesAnnees,
                    ordre: ta.ordre,
                    recentes: ta.recentes,
                    anciennes: ta.anciennes,
                  }}
                />
                {filtre ? (
                  <p className="actus-resume" role="status">
                    <strong>{ta.resultats.replace('{n}', String(fil.total))}</strong>
                    {filtres.rubrique ? ` · ${noms[filtres.rubrique]}` : ''}
                    {filtres.annee ? ` · ${filtres.annee}` : ''}
                    {filtres.q ? ` · ${ta.pour.replace('{q}', filtres.q)}` : ''}
                    <Link href={base} className="actus-resume__effacer">
                      {ta.effacer}
                    </Link>
                  </p>
                ) : null}
                {fil.elements.length === 0 ? (
                  <p className="actus-vide">{ta.aucunResultat}</p>
                ) : (
                  <>
                    {une ? <UneActualite a={une} locale={locale} /> : null}
                    {reste.length ? (
                      <ul className="actus-grille">
                        {reste.map((a) => (
                          <CarteActualitePublique key={a.id} a={a} locale={locale} />
                        ))}
                      </ul>
                    ) : null}
                  </>
                )}
              </div>
              <AsideListe locale={locale} valeurs={filtres} rubriques={fil.filtres?.rubriques ?? {}} annees={fil.filtres?.annees ?? []} />
              </div>
            )}
            {pages > 1 ? (
              <nav className="actus-pages" aria-label={ta.titre}>
                {page > 1 ? (
                  <Link className="bouton bouton--secondaire" href={lienPage(page - 1)}>
                    {filtres.ordre === 'anciennes' ? ta.suivantes : ta.precedentes}
                  </Link>
                ) : (
                  <span />
                )}
                <span>{ta.page.replace('{page}', String(page)).replace('{total}', String(pages))}</span>
                {page < pages ? (
                  <Link className="bouton bouton--secondaire" href={lienPage(page + 1)}>
                    {filtres.ordre === 'anciennes' ? ta.precedentes : ta.suivantes}
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
          </div>
        </section>
        <BandeauContact locale={locale} />
      </main>
      <PiedDePage locale={locale} />
    </>
  );
}
