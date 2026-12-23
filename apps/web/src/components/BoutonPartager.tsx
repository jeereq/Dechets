'use client';

import { useState } from 'react';

/** Partager une actualité : la feuille de partage du téléphone, sinon le lien copié. */
export function BoutonPartager({ titre, libelle, copie }: { titre: string; libelle: string; copie: string }) {
  const [fait, setFait] = useState(false);
  return (
    <button
      type="button"
      className="bouton bouton--secondaire actu-detail__partager"
      onClick={async () => {
        const url = window.location.href;
        try {
          if (navigator.share) return await navigator.share({ title: titre, url });
          await navigator.clipboard.writeText(url);
          setFait(true);
          setTimeout(() => setFait(false), 2500);
        } catch {
          /* partage annulé */
        }
      }}
    >
      <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
      </svg>
      <span aria-live="polite">{fait ? copie : libelle}</span>
    </button>
  );
}
