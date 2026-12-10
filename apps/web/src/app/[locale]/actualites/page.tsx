import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { BandeauContact } from '@/components/BandeauContact';
import { Entete } from '@/components/Entete';
import { PiedDePage } from '@/components/PiedDePage';
import { TitrePage } from '@/components/TitrePage';
import { CarteActualitePublique } from '@/components/ActualitesSite';
import { getActualites } from '@/lib/api';
import { estLocale, getDictionnaire, lien } from '@/lib/i18n';
import { metaPage } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!estLocale(locale)) return {};
  const t = getDictionnaire(locale).actualites;
  return metaPage({ locale, chemin: 'actualites', titre: t.titre, description: t.chapeau });
}

const TAILLE = 9;

/** Le fil d'actualités public : les publications « site » du back-office, des plus récentes aux plus anciennes. */
export default async function Actualites({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { locale } = await params;
  if (!estLocale(locale)) notFound();
  const page = Math.max(1, Number.parseInt((await searchParams).page ?? '1', 10) || 1);
  const t = getDictionnaire(locale);
  const fil = await getActualites(page, TAILLE);
  const pages = Math.max(1, Math.ceil(fil.total / TAILLE));
  const lienPage = (n: number) => (n === 1 ? lien(locale, 'actualites') : `${lien(locale, 'actualites')}?page=${n}`);

  return (
    <>
      <Entete locale={locale} page="actualites" />
      <main>
        <TitrePage titre={t.actualites.titre} chapeau={t.actualites.chapeau} photo="/photos/equipe-epi.jpg" alt="" />
        <section className="section">
          <div className="conteneur pile" style={{ gap: 28 }}>
            {fil.elements.length === 0 ? (
              <p className="actus-vide">{t.actualites.vide}</p>
            ) : (
              <ul className="actus-grille">
                {fil.elements.map((a) => (
                  <CarteActualitePublique key={a.id} a={a} locale={locale} />
                ))}
              </ul>
            )}
            {pages > 1 ? (
              <nav className="actus-pages" aria-label={t.actualites.titre}>
                {page > 1 ? (
                  <Link className="bouton bouton--secondaire" href={lienPage(page - 1)}>
                    {t.actualites.precedentes}
                  </Link>
                ) : (
                  <span />
                )}
                <span>{t.actualites.page.replace('{page}', String(page)).replace('{total}', String(pages))}</span>
                {page < pages ? (
                  <Link className="bouton bouton--secondaire" href={lienPage(page + 1)}>
                    {t.actualites.suivantes}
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
