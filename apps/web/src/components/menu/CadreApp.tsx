'use client';

import Image from 'next/image';
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { IconeApp, type NomIconeApp } from '@/components/espace/IconesApp';

/**
 * Barre latérale des applications (espace abonné, application terrain), sur le modèle de celle du
 * back-office : logo, entrées, compte, langue et déconnexion. Ordinateur : réductible à ses icônes
 * (choix retenu sur l'appareil). Tablette : rail d'icônes. Téléphone : tiroir ouvert par le bouton
 * « Menu » de la barre du haut ; les onglets du bas restent pour aller vite.
 */

export interface EntreeApp {
  id: string;
  libelle: string;
  icone: NomIconeApp;
  /** Cible de la visite guidée. */
  visite?: string;
  pastille?: number;
}

export interface TextesCadre {
  principale: string;
  menu: string;
  fermer: string;
  reduire: string;
  etendre: string;
  sortie: string;
  retourSite: string;
  langue?: string;
}

const CtxMenu = createContext<(() => void) | null>(null);

/** Bouton « Menu » de la barre du haut (téléphone seulement). */
export function BoutonMenuApp({ libelle }: { libelle: string }) {
  const ouvrir = useContext(CtxMenu);
  if (!ouvrir) return null;
  return (
    <button type="button" className="app-menu" aria-controls="gs-menu" onClick={ouvrir}>
      <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
        <path d="M4 6h16" />
        <path d="M4 12h16" />
        <path d="M4 18h16" />
      </svg>
      <span>{libelle}</span>
    </button>
  );
}

const Fleche = ({ vers }: { vers: 'gauche' | 'droite' }) => (
  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {vers === 'gauche' ? <path d="m15 18-6-6 6-6" /> : <path d="m9 18 6-6-6-6" />}
  </svg>
);

export function CadreApp({
  produit,
  sousTitre,
  accueilSite,
  groupe,
  entrees,
  courante,
  aller,
  moi,
  langues,
  onSortie,
  textes,
  cleMemoire,
  children,
}: {
  produit: string;
  sousTitre: string;
  accueilSite: string;
  groupe: string;
  entrees: EntreeApp[];
  courante: string;
  aller: (id: string) => void;
  moi: { nom: string; detail: string; photo?: ReactNode; initiale: string; actif: boolean; onClick: () => void; visite?: string };
  langues?: { actuelle: 'fr' | 'en'; changer: (l: 'fr' | 'en') => void };
  onSortie: () => void;
  textes: TextesCadre;
  cleMemoire: string;
  children: ReactNode;
}) {
  const [reduite, setReduite] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(cleMemoire) === 'reduit';
    } catch {
      return false;
    }
  });
  const [tiroir, setTiroir] = useState(false);

  useEffect(() => {
    if (!tiroir) return;
    const echap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTiroir(false);
    };
    window.addEventListener('keydown', echap);
    document.documentElement.classList.add('gs-sans-defilement');
    document.querySelector<HTMLElement>('#gs-menu .gs-menu__lien--actif, #gs-menu .gs-menu__lien')?.focus();
    return () => {
      window.removeEventListener('keydown', echap);
      document.documentElement.classList.remove('gs-sans-defilement');
    };
  }, [tiroir]);

  const basculer = useCallback(() => {
    if (window.matchMedia('(max-width: 1100px)').matches) {
      setTiroir((t) => !t);
      return;
    }
    setReduite((r) => {
      try {
        window.localStorage.setItem(cleMemoire, r ? 'etendu' : 'reduit');
      } catch {
        /* mode privé : on ne retient rien */
      }
      return !r;
    });
  }, [cleMemoire]);

  const choisir = (action: () => void) => () => {
    setTiroir(false);
    action();
  };

  const lienMenu = (cle: string, libelle: string, contenu: ReactNode, actif: boolean, action: () => void, variante = '', visite?: string) => (
    <button
      key={cle}
      type="button"
      className={`gs-menu__lien${actif ? ' gs-menu__lien--actif' : ''}${variante ? ` ${variante}` : ''}`}
      aria-current={actif ? 'page' : undefined}
      aria-label={libelle}
      title={reduite ? libelle : undefined}
      data-visite={visite}
      onClick={choisir(action)}
    >
      {contenu}
      <span className="gs-menu__texte">{libelle}</span>
    </button>
  );

  return (
    <CtxMenu.Provider value={() => setTiroir(true)}>
      <div className={`gs gs--app${reduite ? ' gs--reduit' : ''}${tiroir ? ' gs--tiroir' : ''}`}>
        <aside className="gs-menu" id="gs-menu" data-reduite={reduite}>
          <button
            type="button"
            className="gs-menu__bascule"
            onClick={basculer}
            aria-expanded={tiroir || !reduite}
            aria-controls="gs-menu"
            aria-label={tiroir ? textes.fermer : reduite ? textes.etendre : textes.reduire}
          >
            <span className="gs-menu__bascule-ordi">
              <Fleche vers={reduite ? 'droite' : 'gauche'} />
            </span>
            <span className="gs-menu__bascule-tablette">
              <Fleche vers={tiroir ? 'gauche' : 'droite'} />
            </span>
          </button>

          <Link href={accueilSite} className="gs-menu__logo" aria-label={textes.retourSite}>
            <Image src="/logo-benime-mark.png" alt="" width={40} height={40} />
            <span className="gs-menu__texte">
              {produit}
              <small>{sousTitre}</small>
            </span>
          </Link>

          <nav aria-label={textes.principale} className="gs-menu__liens">
            <div className="gs-menu__groupe" role="group" aria-label={groupe}>
              <p className="gs-menu__titre" aria-hidden="true">
                <span>{groupe}</span>
              </p>
              {entrees.map((e) =>
                lienMenu(
                  e.id,
                  e.libelle,
                  <>
                    <IconeApp nom={e.icone} taille={22} />
                    {e.pastille ? <span className="gs-menu__pastille">{e.pastille > 99 ? '99+' : e.pastille}</span> : null}
                  </>,
                  courante === e.id,
                  () => aller(e.id),
                  '',
                  e.visite ? `menu-${e.visite}` : undefined,
                ),
              )}
            </div>
          </nav>

          <div className="gs-menu__pied">
            <button
              type="button"
              className={`gs-menu__moi${moi.actif ? ' gs-menu__moi--actif' : ''}`}
              aria-current={moi.actif ? 'page' : undefined}
              aria-label={moi.nom}
              title={reduite ? moi.nom : undefined}
              onClick={choisir(moi.onClick)}
            >
              <span className="gs-menu__avatar" aria-hidden="true">
                {moi.photo ?? moi.initiale}
              </span>
              <span className="gs-menu__texte">
                <strong>{moi.nom}</strong>
                <small>{moi.detail}</small>
              </span>
            </button>
            <div className="gs-menu__actions">
              {langues ? (
                <div className="gs-langues" role="group" aria-label={textes.langue}>
                  {(['fr', 'en'] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      lang={l}
                      className={`gs-langue${langues.actuelle === l ? ' gs-langue--active' : ''}`}
                      aria-pressed={langues.actuelle === l}
                      title={l === 'fr' ? 'Français' : 'English'}
                      onClick={() => langues.actuelle !== l && langues.changer(l)}
                    >
                      {l.toUpperCase()}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="gs-menu__espace" />
              )}
              {lienMenu(
                'sortie',
                textes.sortie,
                <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <path d="m16 17 5-5-5-5" />
                  <path d="M21 12H9" />
                </svg>,
                false,
                onSortie,
                'gs-menu__lien--sortie',
              )}
            </div>
          </div>
        </aside>
        <button type="button" className="gs-voile" tabIndex={-1} aria-label={textes.fermer} onClick={() => setTiroir(false)} />
        <div className="gs-app">{children}</div>
      </div>
    </CtxMenu.Provider>
  );
}
