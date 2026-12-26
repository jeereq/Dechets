'use client';

import { useId, useState } from 'react';
import { g, texteErreurGestion } from '@/lib/gestion-api';
import { ErreurEnvoi, IMAGE_MAX, TYPES_IMAGE, envoyerVersCloudinary as envoyer, type SignatureEnvoi } from '@/lib/envoi-image';
import { afficheVideo, imageOptimisee, videoOptimisee } from '@/lib/images';
import { trad, tradf } from '@/lib/i18n-gestion';

const TYPES = TYPES_IMAGE;
const TAILLE_MAX = IMAGE_MAX;

/** Envoie le fichier directement à Cloudinary, avec une signature demandée à l'API (le secret reste sur le serveur). */
export type DossierImage = 'equipe' | 'realisations' | 'personnel' | 'actualites' | 'passages';

async function envoyerVersCloudinary(fichier: File, dossier: DossierImage, genre: 'image' | 'video' = 'image'): Promise<string> {
  // Les photos d'évacuation ont leur propre signature (droit des tournées, pas du site).
  const s = dossier === 'passages' ? await g<SignatureEnvoi>('/passages/photos/signature', { corps: {} }) : await g<SignatureEnvoi>('/medias/signature', { corps: { dossier } });
  try {
    return await envoyer(fichier, s, genre);
  } catch (e) {
    if (e instanceof ErreurEnvoi && e.cause === 'reseau') throw new Error(trad('Pas de connexion. Vérifiez le réseau et réessayez.'));
    if (e instanceof ErreurEnvoi && e.detail) throw new Error(tradf('Cloudinary : {0}', e.detail));
    throw new Error(genre === 'video' ? trad('L’envoi de la vidéo a échoué.') : trad('L’envoi de l’image a échoué.'));
  }
}

/**
 * Choisir, remplacer ou retirer une image. `valeur` est l'adresse enregistrée (Cloudinary, ou un fichier
 * /photos/ du site) ; `onChange` reçoit la nouvelle adresse, ou « » quand on retire l'image.
 */
export function ChampImage({
  libelle,
  valeur,
  onChange,
  dossier,
  desactive = false,
}: {
  libelle: string;
  valeur: string | null;
  onChange: (adresse: string) => void | Promise<void>;
  dossier: DossierImage;
  desactive?: boolean;
}) {
  const id = useId();
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function choisir(event: React.ChangeEvent<HTMLInputElement>) {
    const fichier = event.target.files?.[0];
    event.target.value = ''; // permet de rechoisir le même fichier
    if (!fichier) return;
    if (!TYPES.includes(fichier.type)) return setErreur(trad('Choisissez une image JPEG, PNG ou WebP.'));
    if (fichier.size > TAILLE_MAX) return setErreur(trad('Image trop lourde (8 Mo au maximum).'));

    setEnvoi(true);
    setErreur(null);
    try {
      await onChange(await envoyerVersCloudinary(fichier, dossier));
    } catch (e) {
      setErreur(e instanceof Error && !('statut' in e) ? e.message : texteErreurGestion(e));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="gs-image">
      <span className="gs-image__libelle">{libelle}</span>
      <div className="gs-image__corps">
        <div className="gs-image__apercu" aria-busy={envoi}>
          {valeur ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageOptimisee(valeur, 240, 180)} alt="" width={120} height={90} />
          ) : (
            <span>{envoi ? trad('Envoi…') : trad('Aucune image')}</span>
          )}
        </div>
        <div className="gs-image__actions">
          <label className={`gs-bouton${envoi || desactive ? ' gs-bouton--inactif' : ''}`} htmlFor={id}>
            {envoi ? trad('Envoi en cours…') : valeur ? trad('Remplacer') : trad('Choisir une image')}
          </label>
          <input id={id} className="sr-only" type="file" accept={TYPES.join(',')} onChange={choisir} disabled={envoi || desactive} />
          {valeur ? (
            <button type="button" className="gs-bouton" disabled={envoi || desactive} onClick={() => void onChange('')}>
              {trad('Retirer')}
            </button>
          ) : null}
        </div>
      </div>
      {erreur ? <p className="app-erreur" role="alert">{erreur}</p> : null}
    </div>
  );
}

const TYPES_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime'];
const VIDEO_MAX = 40 * 1024 * 1024;
const DUREE_MAX = 60;

/** Durée d'une vidéo choisie, lue par le navigateur avant l'envoi (en secondes). */
function dureeVideo(fichier: File): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    const adresse = URL.createObjectURL(fichier);
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(adresse);
      resolve(v.duration);
    };
    v.onerror = () => {
      URL.revokeObjectURL(adresse);
      resolve(Number.NaN);
    };
    v.src = adresse;
  });
}

/** Une vidéo courte (60 s, 40 Mo au plus), envoyée à Cloudinary comme les images. */
export function ChampVideo({
  libelle,
  valeur,
  onChange,
  desactive = false,
  dossier = 'actualites',
}: {
  libelle: string;
  valeur: string | null;
  onChange: (adresse: string) => void | Promise<void>;
  desactive?: boolean;
  dossier?: 'actualites' | 'realisations';
}) {
  const id = useId();
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function choisir(event: React.ChangeEvent<HTMLInputElement>) {
    const fichier = event.target.files?.[0];
    event.target.value = '';
    if (!fichier) return;
    if (!TYPES_VIDEO.includes(fichier.type)) return setErreur(trad('Choisissez une vidéo MP4, WebM ou MOV.'));
    if (fichier.size > VIDEO_MAX) return setErreur(trad('Vidéo trop lourde (40 Mo au maximum).'));
    const duree = await dureeVideo(fichier);
    if (Number.isFinite(duree) && duree > DUREE_MAX + 0.5) {
      return setErreur(tradf('Vidéo trop longue : {0} s pour 60 s au maximum.', String(Math.round(duree))));
    }
    setEnvoi(true);
    setErreur(null);
    try {
      await onChange(await envoyerVersCloudinary(fichier, dossier, 'video'));
    } catch (e) {
      setErreur(e instanceof Error && !('statut' in e) ? e.message : texteErreurGestion(e));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="gs-image">
      <span className="gs-image__libelle">{libelle}</span>
      <div className="gs-image__corps">
        <div className="gs-image__apercu gs-image__apercu--video" aria-busy={envoi}>
          {valeur ? (
            <video src={videoOptimisee(valeur)} poster={afficheVideo(valeur)} muted playsInline preload="none" width={120} height={90} />
          ) : (
            <span>{envoi ? trad('Envoi…') : trad('Aucune vidéo')}</span>
          )}
        </div>
        <div className="gs-image__actions">
          <label className={`gs-bouton${envoi || desactive ? ' gs-bouton--inactif' : ''}`} htmlFor={id}>
            {envoi ? trad('Envoi en cours…') : valeur ? trad('Remplacer') : trad('Choisir une vidéo')}
          </label>
          <input id={id} className="sr-only" type="file" accept={TYPES_VIDEO.join(',')} onChange={choisir} disabled={envoi || desactive} />
          {valeur ? (
            <button type="button" className="gs-bouton" disabled={envoi || desactive} onClick={() => void onChange('')}>
              {trad('Retirer')}
            </button>
          ) : null}
        </div>
      </div>
      <p className="gs-discret">{trad('60 secondes et 40 Mo au maximum.')}</p>
      {erreur ? <p className="app-erreur" role="alert">{erreur}</p> : null}
    </div>
  );
}
