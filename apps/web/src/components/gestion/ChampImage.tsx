'use client';

import { useId, useState } from 'react';
import { g, texteErreurGestion } from '@/lib/gestion-api';
import { imageOptimisee } from '@/lib/images';
import { trad, tradf } from '@/lib/i18n-gestion';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const TAILLE_MAX = 8 * 1024 * 1024;

interface Signature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
}

/** Envoie le fichier directement à Cloudinary, avec une signature demandée à l'API (le secret reste sur le serveur). */
async function envoyerVersCloudinary(fichier: File, dossier: 'equipe' | 'realisations' | 'personnel' | 'actualites'): Promise<string> {
  const s = await g<Signature>('/medias/signature', { corps: { dossier } });
  const form = new FormData();
  form.append('file', fichier);
  form.append('api_key', s.apiKey);
  form.append('timestamp', String(s.timestamp));
  form.append('folder', s.folder);
  form.append('signature', s.signature);

  let reponse: Response;
  try {
    reponse = await fetch(`https://api.cloudinary.com/v1_1/${s.cloudName}/image/upload`, { method: 'POST', body: form });
  } catch {
    throw new Error(trad('Pas de connexion. Vérifiez le réseau et réessayez.'));
  }
  const corps = (await reponse.json().catch(() => ({}))) as { secure_url?: string; error?: { message?: string } };
  if (!reponse.ok || !corps.secure_url) {
    throw new Error(corps.error?.message ? tradf('Cloudinary : {0}', corps.error.message) : trad('L’envoi de l’image a échoué.'));
  }
  return corps.secure_url;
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
  dossier: 'equipe' | 'realisations' | 'personnel' | 'actualites';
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
