import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import { BandeauContact } from '@/components/BandeauContact';
import { BoutonPartager } from '@/components/BoutonPartager';
import { AsideArticle } from '@/components/AsideActualites';
import { ProgressionLecture } from '@/components/ProgressionLecture';
import { dateLisible, enLangue, IconeRubrique, lienRubrique, nomRubrique } from '@/components/ActualitesSite';
import { minutesDeLecture } from '@benime/shared';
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
  const ta = t.actualites;
  const rubrique = a.rubrique ?? 'ANNONCE';
  const paragraphes = texte.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  return (
    <>
      <Entete locale={locale} page="actualites" />
      <ProgressionLecture cible=".actu-detail" libelle={ta.progression} />
      <main>
        <article className="actu-detail">
          <header className={`actu-detail__bandeau actu-detail__bandeau--${rubrique.toLowerCase()}`}>
            <div className="conteneur actu-detail__entete">
              <nav className="actu-detail__fil" aria-label={ta.titre}>
                <Link href={lien(locale, 'actualites')}>{ta.titre}</Link>
                <span aria-hidden="true">/</span>
                <Link href={lienRubrique(rubrique, locale)}>{nomRubrique(rubrique, locale)}</Link>
              </nav>
              <Link href={lienRubrique(rubrique, locale)} className={`actu__rubrique actu__rubrique--${rubrique.toLowerCase()} actu-detail__rubrique`}>
                <IconeRubrique r={rubrique} taille={16} />
                {nomRubrique(rubrique, locale)}
              </Link>
              <h1 className="actu-detail__titre">{titre}</h1>
              <p className="actu-detail__meta">
                <span>{ta.par}</span>
                <span aria-hidden="true">·</span>
                <time dateTime={a.publieLe ?? undefined}>{dateLisible(a.publieLe, locale)}</time>
                <span aria-hidden="true">·</span>
                <span>{ta.minutes.replace('{n}', String(minutesDeLecture(texte)))}</span>
              </p>
            </div>
          </header>

          <div className="conteneur actu-detail__mise">
          <div className="actu-detail__corps">
            {a.video ? (
              <video className="actu-detail__media" src={videoOptimisee(a.video)} poster={afficheVideo(a.video) ?? imageOptimisee(a.photo, 1200, 675)} controls playsInline preload="metadata" />
            ) : a.photo ? (
              <img className="actu-detail__media" src={imageOptimisee(a.photo, 1200, 675)} alt="" />
            ) : null}
            <div className="actu-detail__texte">
              {paragraphes.map((p, i) => (
                <p key={i} className={i === 0 && paragraphes.length > 1 ? 'actu-detail__chapeau' : undefined}>
                  {p}
                </p>
              ))}
            </div>
            <footer className="actu-detail__pied">
              <BoutonPartager titre={titre} libelle={ta.partager} copie={ta.lienCopie} copier={ta.copier} />
              <div className="actu-detail__retours">
                <Link className="bouton bouton--secondaire" href={lien(locale, 'actualites')}>
                  ← {ta.retour}
                </Link>
                <Link className="actu-detail__lien-rubrique" href={lienRubrique(rubrique, locale)}>
                  {ta.memeRubrique.replace('{r}', nomRubrique(rubrique, locale))} →
                </Link>
              </div>
            </footer>
            {a.precedente || a.suivante ? (
              <nav className="actu-voisines" aria-label={ta.titre}>
                {a.precedente ? (
                  <Link className="actu-voisines__lien" href={`${lien(locale, 'actualites')}/${cheminActualite(a.precedente)}`}>
                    <small>← {ta.precedente}</small>
                    <strong>{locale === 'en' && a.precedente.titreEn ? a.precedente.titreEn : a.precedente.titre}</strong>
                  </Link>
                ) : (
                  <span />
                )}
                {a.suivante ? (
                  <Link className="actu-voisines__lien actu-voisines__lien--suivante" href={`${lien(locale, 'actualites')}/${cheminActualite(a.suivante)}`}>
                    <small>{ta.suivante} →</small>
                    <strong>{locale === 'en' && a.suivante.titreEn ? a.suivante.titreEn : a.suivante.titre}</strong>
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </div>
          <AsideArticle locale={locale} autres={a.autres} />
          </div>
        </article>
        <BandeauContact locale={locale} />
      </main>
      <PiedDePage locale={locale} />
    </>
  );
}
