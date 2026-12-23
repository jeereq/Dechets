import Link from 'next/link';
import { cheminActualite, type ActualitePublique } from '@/lib/api';
import { afficheVideo, imageOptimisee } from '@/lib/images';
import { getDictionnaire, lien, type Locale } from '@/lib/i18n';

export const dateLisible = (iso: string | null, locale: Locale) =>
  iso ? new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kinshasa' }) : '';

/** Le texte dans la langue de la page (anglais s'il existe). */
export const enLangue = (a: ActualitePublique, locale: Locale) => ({
  titre: locale === 'en' && a.titreEn ? a.titreEn : a.titre,
  texte: locale === 'en' && a.texteEn ? a.texteEn : a.texte,
});

export const lienActualite = (a: ActualitePublique, locale: Locale) => `${lien(locale, 'actualites')}/${cheminActualite(a)}`;

/** Une publication en carte compacte : image, date, titre, début du texte ; toute la carte mène au détail. */
export function CarteActualitePublique({ a, locale }: { a: ActualitePublique; locale: Locale }) {
  const { titre, texte } = enLangue(a, locale);
  const t = getDictionnaire(locale).actualites;
  const image = a.video ? (afficheVideo(a.video) ?? imageOptimisee(a.photo, 560, 350)) : a.photo ? imageOptimisee(a.photo, 560, 350) : null;
  return (
    <li className="actu" id={`actu-${a.id}`}>
      {image ? (
        <div className="actu__media">
          <img className="actu__photo" src={image} alt="" loading="lazy" />
          {a.video ? (
            <span className="actu__lecture" aria-label={t.video}>
              <svg width={18} height={18} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" />
              </svg>
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="actu__corps">
        <time className="actu__date" dateTime={a.publieLe ?? undefined}>
          {dateLisible(a.publieLe, locale)}
        </time>
        <h2 className="actu__titre">
          <Link href={lienActualite(a, locale)} className="actu__lien">
            {titre}
          </Link>
        </h2>
        <p className="actu__texte">{texte}</p>
        <span className="actu__suite" aria-hidden="true">
          {t.lire} →
        </span>
      </div>
    </li>
  );
}

/** Sur l'accueil : les trois dernières actualités, s'il y en a. */
export function DernieresActualites({ elements, locale }: { elements: ActualitePublique[]; locale: Locale }) {
  if (!elements.length) return null;
  const t = getDictionnaire(locale).actualites;
  return (
    <section className="section" aria-labelledby="titre-actus">
      <div className="conteneur pile" style={{ gap: 24 }}>
        <div className="actus-tete">
          <h2 id="titre-actus">{t.dernieres}</h2>
          <Link className="bouton bouton--secondaire" href={lien(locale, 'actualites')}>
            {t.toutes}
          </Link>
        </div>
        <ul className="actus-grille">
          {elements.slice(0, 3).map((a) => (
            <CarteActualitePublique key={a.id} a={a} locale={locale} />
          ))}
        </ul>
      </div>
    </section>
  );
}
