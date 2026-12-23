import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import { BandeauContact } from '@/components/BandeauContact';
import { BoutonPartager } from '@/components/BoutonPartager';
import { CarteActualitePublique, dateLisible, enLangue } from '@/components/ActualitesSite';
import { Entete } from '@/components/Entete';
import { PiedDePage } from '@/components/PiedDePage';
import { cheminActualite, getActualite, idDepuisChemin } from '@/lib/api';
import { afficheVideo, imageOptimisee, videoOptimisee } from '@/lib/images';
import { estLocale, getDictionnaire, lien } from '@/lib/i18n';
import { metaPage } from '@/lib/seo';

type Parametres = { params: Promise<{ locale: string; chemin: string }> };

export async function generateMetadata({ params }: Parametres): Promise<Metadata> {
  const { locale, chemin } = await params;
  if (!estLocale(locale)) return {};
  const a = await getActualite(idDepuisChemin(chemin));
  if (!a) return { title: getDictionnaire(locale).actualites.titre, robots: { index: false } };
  const { titre, texte } = enLangue(a, locale);
  const meta = metaPage({ locale, chemin: `actualites/${cheminActualite(a)}`, titre, description: texte });
  const image = a.video ? afficheVideo(a.video) : a.photo ? imageOptimisee(a.photo, 1200, 630) : undefined;
  return image ? { ...meta, openGraph: { ...meta.openGraph, type: 'article', images: [{ url: image, width: 1200, height: 630 }] } } : meta;
}

/** Une actualité en entier : image ou vidéo, texte complet, partage, puis trois autres à lire. */
export default async function DetailActualite({ params }: Parametres) {
  const { locale, chemin } = await params;
  if (!estLocale(locale)) notFound();
  const t = getDictionnaire(locale);
  const a = await getActualite(idDepuisChemin(chemin));
  if (!a) notFound();
  // Titre changé depuis : l'ancienne adresse mène à la nouvelle.
  if (decodeURIComponent(chemin) !== cheminActualite(a)) permanentRedirect(`${lien(locale, 'actualites')}/${cheminActualite(a)}`);
  const { titre, texte } = enLangue(a, locale);

  return (
    <>
      <Entete locale={locale} page="actualites" />
      <main>
        <article className="section actu-detail">
          <div className="conteneur actu-detail__conteneur">
            <nav className="actu-detail__fil" aria-label={t.actualites.titre}>
              <Link href={lien(locale, 'actualites')}>← {t.actualites.retour}</Link>
            </nav>
            <header className="actu-detail__tete">
              <time className="actu__date" dateTime={a.publieLe ?? undefined}>
                {dateLisible(a.publieLe, locale)}
              </time>
              <h1 className="actu-detail__titre">{titre}</h1>
            </header>
            {a.video ? (
              <video className="actu-detail__media" src={videoOptimisee(a.video)} poster={afficheVideo(a.video) ?? imageOptimisee(a.photo, 1200, 675)} controls playsInline preload="metadata" />
            ) : a.photo ? (
              <img className="actu-detail__media" src={imageOptimisee(a.photo, 1200, 675)} alt="" />
            ) : null}
            <div className="actu-detail__texte">
              {texte
                .split(/\n{2,}/)
                .filter((p) => p.trim())
                .map((p, i) => (
                  <p key={i}>{p.trim()}</p>
                ))}
            </div>
            <div className="actu-detail__pied">
              <BoutonPartager titre={titre} libelle={t.actualites.partager} copie={t.actualites.lienCopie} />
              <Link className="bouton bouton--secondaire" href={lien(locale, 'actualites')}>
                {t.actualites.retour}
              </Link>
            </div>
          </div>
        </article>
        {a.autres.length ? (
          <section className="section actu-detail__autres" aria-labelledby="titre-autres">
            <div className="conteneur pile" style={{ gap: 24 }}>
              <h2 id="titre-autres">{t.actualites.autres}</h2>
              <ul className="actus-grille">
                {a.autres.map((x) => (
                  <CarteActualitePublique key={x.id} a={x} locale={locale} />
                ))}
              </ul>
            </div>
          </section>
        ) : null}
        <BandeauContact locale={locale} />
      </main>
      <PiedDePage locale={locale} />
    </>
  );
}
