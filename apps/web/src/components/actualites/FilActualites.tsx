'use client';

import { useState } from 'react';
import { afficheVideo, imageOptimisee, videoOptimisee } from '@/lib/images';

export interface Actualite {
  id: string;
  titre: string;
  texte: string;
  titreEn: string | null;
  texteEn: string | null;
  photo: string | null;
  video?: string | null;
  publieLe: string | null;
}

const TEXTES = {
  fr: { suite: 'Lire la suite', moins: 'Réduire' },
  en: { suite: 'Read more', moins: 'Show less' },
} as const;

/** Le titre et le texte dans la langue voulue (le français si la version anglaise manque). */
export const enLangue = (a: Actualite, langue: 'fr' | 'en') => ({
  titre: langue === 'en' && a.titreEn ? a.titreEn : a.titre,
  texte: langue === 'en' && a.texteEn ? a.texteEn : a.texte,
});

export const dateActualite = (iso: string | null, langue: 'fr' | 'en') =>
  iso ? new Date(iso).toLocaleDateString(langue === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

/** Fil d'actualités des applications (abonnés, terrain) : carte par publication, texte dépliable. */
export function FilActualites({ elements, langue = 'fr' }: { elements: Actualite[]; langue?: 'fr' | 'en' }) {
  return (
    <ul className="fil-actu">
      {elements.map((a) => (
        <CarteActualite key={a.id} a={a} langue={langue} />
      ))}
    </ul>
  );
}

function CarteActualite({ a, langue }: { a: Actualite; langue: 'fr' | 'en' }) {
  const [ouvert, setOuvert] = useState(false);
  const { titre, texte } = enLangue(a, langue);
  const long = texte.length > 220;
  return (
    <li className="fil-actu__carte">
      {a.video ? (
        <video className="fil-actu__photo" src={videoOptimisee(a.video)} poster={afficheVideo(a.video) ?? imageOptimisee(a.photo, 720, 400)} controls playsInline preload="none" />
      ) : a.photo ? (
        <img className="fil-actu__photo" src={imageOptimisee(a.photo, 720, 400)} alt="" loading="lazy" />
      ) : null}
      <div className="fil-actu__corps">
        <span className="fil-actu__date">{dateActualite(a.publieLe, langue)}</span>
        <h3>{titre}</h3>
        <p className={ouvert || !long ? 'fil-actu__texte' : 'fil-actu__texte fil-actu__texte--court'}>{texte}</p>
        {long ? (
          <button type="button" className="app-lien" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
            {ouvert ? TEXTES[langue].moins : TEXTES[langue].suite}
          </button>
        ) : null}
      </div>
    </li>
  );
}
