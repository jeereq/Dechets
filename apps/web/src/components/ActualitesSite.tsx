import Link from 'next/link';
import type { ActualitePublique } from '@/lib/api';
import { afficheVideo, imageOptimisee, videoOptimisee } from '@/lib/images';
import { getDictionnaire, lien, type Locale } from '@/lib/i18n';

const dateLisible = (iso: string | null, locale: Locale) =>
  iso ? new Date(iso).toLocaleDateString(locale === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kinshasa' }) : '';

/** Une publication sur le site : photo, date, titre et texte (version anglaise si elle existe). */
export function CarteActualitePublique({ a, locale }: { a: ActualitePublique; locale: Locale }) {
  const titre = locale === 'en' && a.titreEn ? a.titreEn : a.titre;
  const texte = locale === 'en' && a.texteEn ? a.texteEn : a.texte;
  return (
    <li className="actu" id={`actu-${a.id}`}>
      {a.video ? (
        <video className="actu__photo" src={videoOptimisee(a.video)} poster={afficheVideo(a.video) ?? imageOptimisee(a.photo, 720, 405)} controls playsInline preload="none" />
      ) : a.photo ? (
        <img className="actu__photo" src={imageOptimisee(a.photo, 720, 405)} alt="" loading="lazy" />
      ) : null}
      <div className="actu__corps">
        <time className="actu__date" dateTime={a.publieLe ?? undefined}>
          {dateLisible(a.publieLe, locale)}
        </time>
        <h2 className="actu__titre">{titre}</h2>
        <p className="actu__texte">{texte}</p>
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
