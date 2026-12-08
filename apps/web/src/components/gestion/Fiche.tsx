'use client';

import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { trad } from '@/lib/i18n-gestion';

/**
 * Le détail d'un élément d'une liste (demande, paiement, véhicule…), dans le même tiroir que la
 * fiche abonné : titre, état, les informations ligne par ligne, puis les sections et les actions.
 */
export function Tiroir({
  titre,
  sousTitre,
  etat,
  etiquette,
  onFermer,
  actions,
  children,
}: {
  titre: ReactNode;
  sousTitre?: ReactNode;
  etat?: ReactNode;
  /** Nom de la fenêtre pour les lecteurs d'écran (« Détail du paiement »). */
  etiquette: string;
  onFermer: () => void;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const corps = useRef<HTMLElement>(null);
  const fermer = useRef(onFermer);
  fermer.current = onFermer;

  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    corps.current?.focus();
    const echap = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') fermer.current();
    };
    window.addEventListener('keydown', echap);
    document.documentElement.classList.add('gs-sans-defilement');
    return () => {
      window.removeEventListener('keydown', echap);
      document.documentElement.classList.remove('gs-sans-defilement');
      avant?.focus?.();
    };
  }, []);

  return (
    <div className="gs-tiroir" role="dialog" aria-modal="true" aria-label={etiquette}>
      <button type="button" className="gs-tiroir__fond" onClick={onFermer} aria-label={trad('Fermer')} tabIndex={-1} />
      <aside className="gs-tiroir__corps gs-detail" ref={corps} tabIndex={-1}>
        <div className="gs-tiroir__tete">
          <div className="gs-detail__titre">
            <h2>{titre}</h2>
            {sousTitre ? <span className="gs-discret">{sousTitre}</span> : null}
          </div>
          <button type="button" className="gs-bouton" onClick={onFermer}>
            {trad('Fermer')}
          </button>
        </div>
        {etat ? <div className="gs-detail__etat">{etat}</div> : null}
        {children}
        {actions ? <div className="gs-detail__actions">{actions}</div> : null}
      </aside>
    </div>
  );
}

/** Les informations d'un élément, une par ligne ; les lignes vides (null, false, '') sont sautées. */
export function Lignes({ lignes }: { lignes: Array<readonly [string, ReactNode] | null | false | undefined> }) {
  const pleines = lignes.filter((l): l is readonly [string, ReactNode] => !!l && l[1] !== null && l[1] !== undefined && l[1] !== '');
  return (
    <dl className="gs-fiche">
      {pleines.map(([libelle, valeur]) => (
        <div key={libelle}>
          <dt>{libelle}</dt>
          <dd>{valeur}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Rend une ligne de tableau ou une carte cliquable pour ouvrir son détail (clic, Entrée ou Espace).
 * Les boutons, liens et champs qu'elle contient gardent leur propre action. Ajouter la classe `gs-cliquable`.
 */
export function cliquable(ouvrir: () => void, libelle: string) {
  const interne = (cible: EventTarget | null) =>
    cible instanceof HTMLElement && cible.closest('button, a, input, select, textarea, label, summary') !== null;
  return {
    tabIndex: 0,
    title: libelle,
    onClick: (e: MouseEvent<HTMLElement>) => {
      if (!interne(e.target)) ouvrir();
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
        e.preventDefault();
        ouvrir();
      }
    },
  };
}

/** Petit bouton « Détail » visible sur les cartes (en plus du clic sur la carte). */
export function BoutonDetail({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="gs-bouton gs-bouton--detail" onClick={onClick}>
      {trad('Voir le détail')}
    </button>
  );
}

/** Une section du détail : un titre et une courte liste (« Dernières sorties », « Entretiens »…). */
export function SectionDetail({ titre, vide, elements }: { titre: string; vide: string; elements: ReactNode[] }) {
  return (
    <section className="gs-detail__section">
      <h3>{titre}</h3>
      {elements.length === 0 ? (
        <p className="gs-discret">{vide}</p>
      ) : (
        <ul className="gs-detail__liste">
          {elements.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
