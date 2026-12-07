'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface EtapeVisite {
  /** Valeur de l'attribut data-visite de l'élément à montrer ; sans cible, la bulle est au centre. */
  cible?: string;
  titre: string;
  texte: string;
}

type Langue = 'fr' | 'en';

const TEXTES = {
  fr: { etape: (i: number, n: number) => `Étape ${i} sur ${n}`, precedent: 'Précédent', suivant: 'Suivant', terminer: 'Terminer', passer: 'Passer la visite' },
  en: { etape: (i: number, n: number) => `Step ${i} of ${n}`, precedent: 'Back', suivant: 'Next', terminer: 'Finish', passer: 'Skip the tour' },
} as const;

const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};
const trouver = (cible?: string) =>
  cible ? [...document.querySelectorAll(`[data-visite="${cible}"]`)].find(visible) ?? null : null;

/** Se souvenir qu'une visite a été vue sur cet appareil (rien si le navigateur l'interdit). */
const vue = {
  lire: (cle: string) => {
    try {
      return window.localStorage.getItem(cle) === 'vue';
    } catch {
      return true;
    }
  },
  noter: (cle: string) => {
    try {
      window.localStorage.setItem(cle, 'vue');
    } catch {
      /* mode privé */
    }
  },
};

/**
 * Ouvre la visite d'elle-même à la première visite sur cet appareil (`cle` dans le stockage local),
 * après un court délai pour laisser l'écran se dessiner ; `lancer` la rouvre à la demande.
 */
export function useVisite(cle: string, auto = true) {
  const [ouverte, setOuverte] = useState(false);
  useEffect(() => {
    if (!auto || vue.lire(cle)) return;
    const minuterie = window.setTimeout(() => setOuverte(true), 900);
    return () => window.clearTimeout(minuterie);
  }, [cle, auto]);
  const lancer = useCallback(() => setOuverte(true), []);
  const fermer = useCallback(() => {
    vue.noter(cle);
    setOuverte(false);
  }, [cle]);
  return { ouverte, lancer, fermer };
}

/**
 * Visite guidée : un projecteur sur l'élément décrit et une bulle d'explication, étape par étape.
 * Les étapes dont l'élément n'est pas à l'écran (page réservée à un autre poste, menu masqué) sont
 * sautées. Clavier : flèches pour avancer et reculer, Échap pour quitter.
 */
export function VisiteGuidee({ etapes, ouverte, onFermer, langue = 'fr' }: { etapes: EtapeVisite[]; ouverte: boolean; onFermer: () => void; langue?: Langue }) {
  const t = TEXTES[langue];
  const id = useId();
  const [liste, setListe] = useState<EtapeVisite[]>([]);
  const [i, setI] = useState(0);
  const [cadre, setCadre] = useState<DOMRect | null>(null);
  const bulle = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);

  // À l'ouverture : seulement les étapes visibles.
  useEffect(() => {
    if (!ouverte) return;
    setListe(etapes.filter((e) => !e.cible || trouver(e.cible)));
    setI(0);
  }, [ouverte, etapes]);

  const etape = liste[i];

  // Amène l'élément à l'écran puis suit sa position (défilement, redimensionnement).
  useEffect(() => {
    if (!ouverte || !etape) return;
    const el = trouver(etape.cible);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    let rafale = 0;
    const mesurer = () => {
      cancelAnimationFrame(rafale);
      rafale = requestAnimationFrame(() => setCadre(el ? el.getBoundingClientRect() : null));
    };
    mesurer();
    const suite = window.setTimeout(mesurer, 400);
    window.addEventListener('resize', mesurer);
    window.addEventListener('scroll', mesurer, true);
    return () => {
      cancelAnimationFrame(rafale);
      window.clearTimeout(suite);
      window.removeEventListener('resize', mesurer);
      window.removeEventListener('scroll', mesurer, true);
    };
  }, [ouverte, etape]);

  // La bulle sous l'élément s'il y a la place, sinon au-dessus, sinon à côté ; toujours dans l'écran.
  useLayoutEffect(() => {
    const b = bulle.current;
    if (!b || !ouverte) return;
    const l = b.offsetWidth;
    const h = b.offsetHeight;
    const marge = 14;
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (!cadre) {
      setPlace({ top: Math.max(marge, (H - h) / 2), left: Math.max(marge, (W - l) / 2) });
      return;
    }
    let top: number;
    let left: number;
    if (cadre.bottom + marge + h <= H) {
      top = cadre.bottom + marge;
      left = cadre.left + cadre.width / 2 - l / 2;
    } else if (cadre.top - marge - h >= 0) {
      top = cadre.top - marge - h;
      left = cadre.left + cadre.width / 2 - l / 2;
    } else if (cadre.right + marge + l <= W) {
      top = cadre.top + cadre.height / 2 - h / 2;
      left = cadre.right + marge;
    } else {
      top = cadre.top + cadre.height / 2 - h / 2;
      left = cadre.left - marge - l;
    }
    setPlace({ top: Math.min(Math.max(marge, top), H - h - marge), left: Math.min(Math.max(marge, left), W - l - marge) });
  }, [cadre, ouverte, i, liste]);

  useEffect(() => {
    if (ouverte) bulle.current?.focus();
  }, [ouverte, i]);

  if (!ouverte || !etape || typeof document === 'undefined') return null;
  const dernier = i === liste.length - 1;
  const suivant = () => (dernier ? onFermer() : setI(i + 1));
  const pad = 6;

  return createPortal(
    <div
      className="vg"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onFermer();
        if (e.key === 'ArrowRight') suivant();
        if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
      }}
    >
      <div className="vg-voile" onClick={onFermer} aria-hidden="true" />
      {cadre ? (
        <div
          className="vg-projecteur"
          aria-hidden="true"
          style={{ top: cadre.top - pad, left: cadre.left - pad, width: cadre.width + pad * 2, height: cadre.height + pad * 2 }}
        />
      ) : (
        <div className="vg-projecteur vg-projecteur--aucun" aria-hidden="true" />
      )}
      <div
        ref={bulle}
        className="vg-bulle"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-titre`}
        aria-describedby={`${id}-texte`}
        tabIndex={-1}
        style={place ? { top: place.top, left: place.left } : { visibility: 'hidden' }}
      >
        <p className="vg-etape">{t.etape(i + 1, liste.length)}</p>
        <h2 id={`${id}-titre`}>{etape.titre}</h2>
        <p id={`${id}-texte`}>{etape.texte}</p>
        <div className="vg-points" aria-hidden="true">
          {liste.map((_, n) => (
            <span key={n} className={n === i ? 'vg-point vg-point--actif' : 'vg-point'} />
          ))}
        </div>
        <footer>
          <button type="button" className="vg-passer" onClick={onFermer}>
            {t.passer}
          </button>
          <span className="vg-nav">
            {i > 0 ? (
              <button type="button" className="vg-bouton" onClick={() => setI(i - 1)}>
                {t.precedent}
              </button>
            ) : null}
            <button type="button" className="vg-bouton vg-bouton--plein" onClick={suivant}>
              {dernier ? t.terminer : t.suivant}
            </button>
          </span>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
