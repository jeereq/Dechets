'use client';

import { useEffect, useState } from 'react';

/**
 * Partager une actualité : WhatsApp, Facebook, copier le lien ; sur téléphone, la feuille de partage
 * du téléphone en plus.
 */
export function BoutonPartager({ titre, libelle, copie, copier }: { titre: string; libelle: string; copie: string; copier: string }) {
  const [fait, setFait] = useState(false);
  const [url, setUrl] = useState('');
  const [natif, setNatif] = useState(false);
  useEffect(() => {
    setUrl(window.location.href);
    setNatif(typeof navigator.share === 'function');
  }, []);
  const enc = encodeURIComponent;

  return (
    <div className="partage" role="group" aria-label={libelle}>
      <span className="partage__titre">{libelle}</span>
      <a className="partage__bouton partage__bouton--wa" href={`https://wa.me/?text=${enc(`${titre} ${url}`)}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">
        <svg width={18} height={18} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z" />
        </svg>
        <span>WhatsApp</span>
      </a>
      <a className="partage__bouton" href={`https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`} target="_blank" rel="noopener noreferrer" aria-label="Facebook">
        <svg width={18} height={18} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M14 8V6.5c0-.7.5-1 1-1h2V2h-3c-3 0-4 2.2-4 4.2V8H7v3.5h3V22h4V11.5h3l.5-3.5H14Z" />
        </svg>
        <span>Facebook</span>
      </a>
      <button
        type="button"
        className="partage__bouton"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url || window.location.href);
            setFait(true);
            setTimeout(() => setFait(false), 2500);
          } catch {
            /* presse-papiers refusé */
          }
        }}
      >
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
          <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
        </svg>
        <span aria-live="polite">{fait ? copie : copier}</span>
      </button>
      {natif ? (
        <button type="button" className="partage__bouton" onClick={() => void navigator.share({ title: titre, url }).catch(() => undefined)}>
          <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
          </svg>
          <span>{libelle}</span>
        </button>
      ) : null}
    </div>
  );
}
