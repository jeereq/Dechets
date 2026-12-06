'use client';

import { useId, useState } from 'react';
import type { TextesAuth } from './textes';

/** Champ mot de passe avec bouton « Afficher / Masquer » (utile sur téléphone, où l'on se trompe vite). */
export function ChampMotDePasse({
  libelle,
  valeur,
  onChange,
  textes,
  nouveau = false,
  autoFocus = false,
}: {
  libelle: string;
  valeur: string;
  onChange: (v: string) => void;
  textes: Pick<TextesAuth, 'afficher' | 'masquer'>;
  nouveau?: boolean;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="champ">
      <label htmlFor={id}>{libelle}</label>
      <div className="champ__mdp">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={nouveau ? 'new-password' : 'current-password'}
          value={valeur}
          onChange={(e) => onChange(e.target.value)}
          required
          minLength={nouveau ? 8 : 1}
          maxLength={128}
          autoFocus={autoFocus}
          autoCapitalize="none"
          spellCheck={false}
        />
        <button type="button" className="champ__oeil" aria-pressed={visible} onClick={() => setVisible(!visible)}>
          {visible ? textes.masquer : textes.afficher}
        </button>
      </div>
    </div>
  );
}

export const motDePasseValide = (v: string) => v.length >= 8 && v.length <= 128 && /[A-Za-z]/.test(v) && /\d/.test(v);

/** Ce qu'il manque encore, en direct : un symbole ET un mot, jamais la couleur seule. */
export function ReglesMotDePasse({
  valeur,
  confirmation,
  textes,
}: {
  valeur: string;
  confirmation: string;
  textes: Pick<TextesAuth, 'regles'>;
}) {
  const regles = [
    { ok: valeur.length >= 8, texte: textes.regles.longueur },
    { ok: /[A-Za-z]/.test(valeur), texte: textes.regles.lettre },
    { ok: /\d/.test(valeur), texte: textes.regles.chiffre },
    { ok: valeur.length > 0 && valeur === confirmation, texte: textes.regles.identiques },
  ];
  return (
    <div className="auth__regles">
      <p>{textes.regles.titre}</p>
      <ul>
        {regles.map((r) => (
          <li key={r.texte} data-ok={r.ok}>
            <span aria-hidden="true">{r.ok ? '✓' : '○'}</span>
            {r.texte}
            <span className="sr-only">{r.ok ? ' : ok' : ''}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
