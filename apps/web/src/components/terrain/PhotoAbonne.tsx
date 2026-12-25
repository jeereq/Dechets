'use client';

import { useState } from 'react';
import { imageOptimisee } from '@/lib/images';

/** Photo de profil de l'abonné, pour reconnaître la bonne maison ; son initiale s'il n'en a pas (ou hors réseau). */
export function PhotoAbonne({ nom, photo, taille = 44 }: { nom: string; photo?: string | null; taille?: number }) {
  const [echec, setEchec] = useState(false);
  const initiale = nom.trim().charAt(0).toUpperCase() || '·';
  return (
    <span className="tr-photo-abonne" style={{ width: taille, height: taille, fontSize: Math.round(taille * 0.42) }} aria-hidden="true">
      {photo && !echec ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageOptimisee(photo, taille * 2, taille * 2)} alt="" width={taille} height={taille} loading="lazy" onError={() => setEchec(true)} />
      ) : (
        initiale
      )}
    </span>
  );
}
