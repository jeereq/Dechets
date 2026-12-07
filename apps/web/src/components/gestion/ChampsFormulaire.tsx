'use client';

import { useId, type ReactNode } from 'react';
import { tradf } from '@/lib/i18n-gestion';

/** Intertitre d'une partie de formulaire. */
export function Section({ titre, aide, children }: { titre: string; aide?: string; children: ReactNode }) {
  return (
    <section className="gs-form-section">
      <header>
        <h3 className="gs-modale__section">{titre}</h3>
        {aide ? <p className="gs-discret">{aide}</p> : null}
      </header>
      {children}
    </section>
  );
}

/** Un nombre avec son unité affichée dans le champ (km, L, sacs…). */
export function ChampUnite({
  libelle,
  valeur,
  onChange,
  unite,
  decimal,
  aide,
  requis,
  max = 7,
  placeholder,
  autoFocus,
}: {
  libelle: string;
  valeur: string;
  onChange: (v: string) => void;
  unite: string;
  decimal?: boolean;
  aide?: ReactNode;
  requis?: boolean;
  max?: number;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <div className="gs-montant-champ">
      <label htmlFor={id}>{libelle}</label>
      <div className="gs-unite">
        <input
          id={id}
          className="gs-champ"
          inputMode={decimal ? 'decimal' : 'numeric'}
          value={valeur}
          onChange={(e) => onChange(e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, ''))}
          required={requis}
          maxLength={max}
          placeholder={placeholder ?? '0'}
          autoFocus={autoFocus}
        />
        <span className="gs-unite__texte" aria-hidden="true">{unite}</span>
      </div>
      {aide ? <span className="gs-discret">{aide}</span> : null}
    </div>
  );
}

/** Choix exclusif présenté en cartes (avec une ligne d'explication sous chaque option). */
export function ChoixCartes<T extends string>({
  legende,
  valeur,
  options,
  onChange,
  colonnes,
}: {
  legende: string;
  valeur: T;
  options: Array<{ id: T; titre: string; detail?: string; desactive?: boolean }>;
  onChange: (v: T) => void;
  colonnes?: number;
}) {
  const nom = useId();
  return (
    <fieldset className="gs-cartes-choix" style={colonnes ? { gridTemplateColumns: `repeat(${colonnes}, minmax(0, 1fr))` } : undefined}>
      <legend>{legende}</legend>
      {options.map((o) => (
        <label key={o.id} className={`gs-carte-choix${valeur === o.id ? ' gs-carte-choix--actif' : ''}${o.desactive ? ' gs-carte-choix--off' : ''}`}>
          <input type="radio" name={nom} checked={valeur === o.id} disabled={o.desactive} onChange={() => onChange(o.id)} />
          <strong>{o.titre}</strong>
          {o.detail ? <span>{o.detail}</span> : null}
        </label>
      ))}
    </fieldset>
  );
}

/** Raccourcis sous un champ (ex. « +5 000 km », « dans 3 mois »). */
export function Raccourcis({ options }: { options: Array<{ libelle: string; onClick: () => void }> }) {
  return (
    <div className="gs-raccourcis">
      {options.map((o) => (
        <button key={o.libelle} type="button" className="gs-raccourci" onClick={o.onClick}>
          {o.libelle}
        </button>
      ))}
    </div>
  );
}

/** Une ligne de résumé calculé dans le formulaire (prix du litre, distance…). */
export function Apercu({ children }: { children: ReactNode }) {
  return <p className="gs-apercu">{children}</p>;
}

/** Aujourd'hui à Kinshasa (UTC+1), au format AAAA-MM-JJ. */
export const aujourdhuiKinshasa = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);

/** Une date décalée de n mois, au format AAAA-MM-JJ. */
export const dansMois = (n: number, depuis = aujourdhuiKinshasa()) => {
  const d = new Date(`${depuis}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};
