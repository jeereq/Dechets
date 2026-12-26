import { getDictionnaireCommunes } from '@/lib/communes';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { BandeauContact } from '@/components/BandeauContact';
import { Entete } from '@/components/Entete';
import { GalerieTravaux } from '@/components/GalerieTravaux';
import { PiedDePage } from '@/components/PiedDePage';
import { TitrePage } from '@/components/TitrePage';
import { getRealisations } from '@/lib/api';
import { afficheVideo, imageOptimisee, videoOptimisee } from '@/lib/images';
import { estLocale, getDictionnaire } from '@/lib/i18n';
import { metaPage } from '@/lib/seo';
import type { Metadata } from 'next';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!estLocale(locale)) return {};
  const t = getDictionnaire(locale).travaux;
  return metaPage({ locale, chemin: 'nos-travaux', titre: t.titre, description: t.chapeau });
}

const NB_PHOTOS = { rencontre: 10, tricycle: 4, reunion: 8 } as const;
const GROUPES = ['rencontre', 'tricycle', 'reunion'] as const;

/** Photos de la section « Sur le terrain », dans l'ordre des textes du dictionnaire. */
const PHOTOS_TERRAIN = [
  'collecte.jpg',
  'tri-cote.jpg',
  'tri-arriere.jpg',
  'camion.jpg',
  'tri-face.jpg',
  'equipe-epi.jpg',
] as const;

export default async function Travaux({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!estLocale(locale)) notFound();

  const [t, realisations] = await Promise.all([getDictionnaireCommunes(locale), getRealisations()]);

  return (
    <>
      <Entete locale={locale} page="travaux" />

      <main>
        <TitrePage
          titre={t.travaux.titre}
          chapeau={t.travaux.chapeau}
          photo="/photos/tri-profil.jpg"
          alt="Le tricycle de collecte BENIME à Kinshasa"
        />

        <section className="section">
          <div className="conteneur pile" style={{ gap: 24 }}>
            <h2>{t.travaux.terrainTitre}</h2>
            <div className="grille">
              {t.travaux.terrain.map(({ titre, texte }, index) => (
                <figure key={titre}>
                  <Image
                    src={`/photos/${PHOTOS_TERRAIN[index]}`}
                    alt={titre}
                    width={560}
                    height={210}
                    sizes="(max-width: 860px) 100vw, 33vw"
                  />
                  <figcaption>
                    <strong style={{ display: 'block', fontSize: 19 }}>{titre}</strong>
                    <span className="discret">{texte}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section className="section section--pale">
          <div className="conteneur pile" style={{ gap: 36 }}>
            <div className="pile" style={{ gap: 10, maxWidth: 760 }}>
              <h2>{t.travaux.galeriesTitre}</h2>
              <p className="chapeau">{t.travaux.galeriesChapeau}</p>
            </div>
            {GROUPES.map((groupe, g) => {
              const texte = t.travaux.galeries[g]!;
              const photos = Array.from({ length: NB_PHOTOS[groupe] }, (_, i) => ({
                src: `/photos/travaux/${groupe}-${String(i + 1).padStart(2, '0')}.jpg`,
                alt: texte.alt,
              }));
              return (
                <div key={groupe} className="pile" style={{ gap: 14 }}>
                  <div>
                    <h3>{texte.titre}</h3>
                    <p className="discret">{texte.texte}</p>
                  </div>
                  <GalerieTravaux photos={photos} textes={t.travaux.lightbox} />
                </div>
              );
            })}
          </div>
        </section>

        {realisations.length > 0 ? (
          <section className="section">
            <div className="conteneur pile" style={{ gap: 24 }}>
              <h2>{t.travaux.avantApresTitre}</h2>
              <div
                className="grille"
                style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(380px, 100%), 1fr))' }}
              >
                {realisations.map((r) => (
                  <PaireAvantApres
                    key={r.id}
                    lieu={r.lieu}
                    date={new Date(r.date).toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-GB', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                    legende={r.legende}
                    avant={r.photoAvant}
                    apres={r.photoApres}
                    video={r.video ?? null}
                    etiquettes={{ avant: t.travaux.avant, apres: t.travaux.apres }}
                  />
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>

      <BandeauContact
        locale={locale}
        titre={t.travaux.contactTitre}
        texte={t.travaux.contactTexte}
      />
      <PiedDePage locale={locale} />
    </>
  );
}

function PaireAvantApres({
  lieu,
  date,
  legende,
  avant,
  apres,
  video,
  etiquettes,
}: {
  lieu: string;
  date: string;
  legende: string | null;
  avant: string;
  apres: string;
  video: string | null;
  etiquettes: { avant: string; apres: string };
}) {
  const photo = (src: string, etiquette: string) => (
    <div style={{ position: 'relative', borderRadius: 'var(--r)', overflow: 'hidden' }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- images Cloudinary déjà recadrées */}
      <img
        src={imageOptimisee(src, 480, 380)}
        alt={`${etiquette} · ${lieu}`}
        loading="lazy"
        style={{ width: '100%', height: 190, objectFit: 'cover', display: 'block' }}
      />
      <span
        style={{
          position: 'absolute',
          left: 8,
          bottom: 8,
          padding: '2px 10px',
          borderRadius: 999,
          background: 'var(--vert-fonce)',
          color: 'var(--blanc)',
          fontSize: 14,
          fontWeight: 700,
        }}
      >
        {etiquette}
      </span>
    </div>
  );

  return (
    <div className="carte" style={{ gap: 10, padding: 16, borderRadius: 'var(--r-lg)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
        {photo(avant, etiquettes.avant)}
        {photo(apres, etiquettes.apres)}
      </div>
      {video ? (
        <video
          src={videoOptimisee(video)}
          poster={afficheVideo(video)}
          controls
          playsInline
          preload="none"
          aria-label={lieu}
          style={{ width: '100%', borderRadius: 'var(--r)', background: '#0b2a18', maxHeight: 360 }}
        />
      ) : null}
      <strong style={{ fontSize: 19 }}>{lieu}</strong>
      <span className="discret">{date}</span>
      {legende ? <span>{legende}</span> : null}
    </div>
  );
}
