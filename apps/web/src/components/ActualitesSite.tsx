import Link from 'next/link';
import { LIBELLES_RUBRIQUE, minutesDeLecture, type Rubrique } from '@benime/shared';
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
export const lienRubrique = (r: Rubrique, locale: Locale) => `${lien(locale, 'actualites')}?rubrique=${r}`;
export const nomRubrique = (r: Rubrique | undefined, locale: Locale) => LIBELLES_RUBRIQUE[r ?? 'ANNONCE'][locale === 'en' ? 'en' : 'fr'];

/** Pictogramme de chaque rubrique (image de remplacement d'une actualité sans photo). */
export function IconeRubrique({ r, taille = 40 }: { r: Rubrique; taille?: number }) {
  const traits: Record<Rubrique, React.ReactNode> = {
    ANNONCE: (<><path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1Z" /><path d="M16 8.5a5 5 0 0 1 0 7" /><path d="M19 6a9 9 0 0 1 0 12" /></>),
    COLLECTE: (<><path d="M3 7h11v9H3z" /><path d="M14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>),
    ENERGIE: (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>),
    ENTREPRISE: (<><path d="M3 21h18" /><path d="M5 21V7l7-4 7 4v14" /><path d="M9 21v-5h6v5" /><path d="M9 10h.01M15 10h.01" /></>),
    EVENEMENT: (<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /><path d="m10 15 1.5 1.5L15 13" /></>),
    CONSEIL: (<><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3Z" /></>),
  };
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {traits[r]}
    </svg>
  );
}

/** Image de l'actualité, la première image de sa vidéo, ou un visuel de sa rubrique. */
function Visuel({ a, l, h, locale }: { a: ActualitePublique; l: number; h: number; locale: Locale }) {
  const t = getDictionnaire(locale).actualites;
  const image = a.video ? (afficheVideo(a.video) ?? imageOptimisee(a.photo, l, h)) : a.photo ? imageOptimisee(a.photo, l, h) : null;
  const r = a.rubrique ?? 'ANNONCE';
  return (
    <div className={`actu__media${image ? '' : ` actu__media--vide actu__media--${r.toLowerCase()}`}`}>
      {image ? <img className="actu__photo" src={image} alt="" loading="lazy" /> : <IconeRubrique r={r} taille={44} />}
      {a.video ? (
        <span className="actu__lecture" aria-label={t.video}>
          <svg width={18} height={18} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" />
          </svg>
        </span>
      ) : null}
    </div>
  );
}

function Meta({ a, locale, duree = false }: { a: ActualitePublique; locale: Locale; duree?: boolean }) {
  const t = getDictionnaire(locale).actualites;
  return (
    <p className="actu__meta">
      <span className={`actu__rubrique actu__rubrique--${(a.rubrique ?? 'ANNONCE').toLowerCase()}`}>{nomRubrique(a.rubrique, locale)}</span>
      <time dateTime={a.publieLe ?? undefined}>{dateLisible(a.publieLe, locale)}</time>
      {duree ? (
        <>
          <span aria-hidden="true">·</span>
          <span>{t.minutes.replace('{n}', String(minutesDeLecture(enLangue(a, locale).texte)))}</span>
        </>
      ) : null}
    </p>
  );
}

/** Une publication en carte compacte ; toute la carte mène au détail. */
export function CarteActualitePublique({ a, locale }: { a: ActualitePublique; locale: Locale }) {
  const { titre, texte } = enLangue(a, locale);
  const t = getDictionnaire(locale).actualites;
  return (
    <li className="actu" id={`actu-${a.id}`}>
      <Visuel a={a} l={560} h={350} locale={locale} />
      <div className="actu__corps">
        <Meta a={a} locale={locale} />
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

/** La plus récente, en grand, en tête de la première page. */
export function UneActualite({ a, locale }: { a: ActualitePublique; locale: Locale }) {
  const { titre, texte } = enLangue(a, locale);
  const t = getDictionnaire(locale).actualites;
  return (
    <article className="actu actu--une">
      <Visuel a={a} l={960} h={600} locale={locale} />
      <div className="actu__corps">
        <span className="actu__une">{t.une}</span>
        <Meta a={a} locale={locale} duree />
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
    </article>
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
