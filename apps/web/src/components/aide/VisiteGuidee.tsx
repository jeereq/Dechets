'use client';

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface EtapeVisite {
  /** Valeur de l'attribut data-visite de l'élément à montrer ; sans cible ni sélecteur, la bulle est au centre. */
  cible?: string;
  /** Sélecteur CSS de l'élément à montrer (le premier visible), à la place de `cible`. */
  selecteur?: string;
  titre: string;
  texte: string;
  /** Page à ouvrir avant l'étape (back-office) : l'élément est attendu le temps qu'elle se charge. */
  page?: string;
  /** Libellé de l'onglet à ouvrir avant l'étape (« Entretien », « Devises »…). */
  onglet?: string;
  /** Nom de la partie de la visite (souvent la page), affiché au-dessus du titre. */
  chapitre?: string;
}

type Langue = 'fr' | 'en';

const TEXTES = {
  fr: { etape: (i: number, n: number) => `Étape ${i} sur ${n}`, precedent: 'Précédent', suivant: 'Suivant', terminer: 'Terminer', passer: 'Quitter', partieSuivante: 'Page suivante' },
  en: { etape: (i: number, n: number) => `Step ${i} of ${n}`, precedent: 'Back', suivant: 'Next', terminer: 'Finish', passer: 'Skip the tour', partieSuivante: 'Next page' },
} as const;

const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};
const selecteurDe = (e: EtapeVisite) => e.selecteur ?? (e.cible ? `[data-visite="${e.cible}"]` : null);
const trouver = (e: EtapeVisite) => {
  const sel = selecteurDe(e);
  if (!sel) return null;
  try {
    const el = [...document.querySelectorAll(sel)].find(visible);
    if (el) return el;
    // Téléphone : le menu est rangé dans un tiroir ; on montre alors le bouton « Menu ».
    const cache = document.querySelector(sel);
    const menu = document.querySelector('.gs-haut__menu');
    return cache?.closest('#gs-menu') && menu && visible(menu) ? menu : null;
  } catch {
    return null;
  }
};
const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/** Attend qu'un élément apparaisse (page qui se charge) ; null après `delai`. */
async function attendre<T>(chercher: () => T | null, delai = 2500): Promise<T | null> {
  const fin = Date.now() + delai;
  for (;;) {
    const x = chercher();
    if (x || Date.now() > fin) return x;
    await pause(100);
  }
}

/** Ouvre l'onglet dont le libellé commence par `libelle`, s'il ne l'est pas déjà. */
async function ouvrirOnglet(libelle: string) {
  const onglet = await attendre(() =>
    [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((o) => visible(o) && (o.textContent ?? '').trim().startsWith(libelle)) ?? null,
  );
  if (onglet && onglet.getAttribute('aria-selected') !== 'true') {
    onglet.click();
    await pause(150);
  }
}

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
export function VisiteGuidee({
  etapes,
  ouverte,
  onFermer,
  langue = 'fr',
  allerA,
}: {
  etapes: EtapeVisite[];
  ouverte: boolean;
  onFermer: () => void;
  langue?: Langue;
  /** Ouvre une page (back-office) : nécessaire pour les étapes qui ont une `page`. */
  allerA?: (page: string) => void;
}) {
  const t = TEXTES[langue];
  const id = useId();
  const [liste, setListe] = useState<EtapeVisite[]>([]);
  const [i, setI] = useState(0);
  const [cadre, setCadre] = useState<DOMRect | null>(null);
  const bulle = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  // L'étape affichée, une fois sa page ouverte et son élément trouvé ; `sens` : d'où l'on vient.
  const [prete, setPrete] = useState<{ i: number; el: Element | null } | null>(null);
  const sens = useRef(1);

  // À l'ouverture : les étapes d'une autre page sont gardées (elles l'ouvriront) ; les autres seulement si l'élément est là.
  useEffect(() => {
    if (!ouverte) return;
    setListe(etapes.filter((e) => e.page || !selecteurDe(e) || trouver(e)));
    setI(0);
    sens.current = 1;
  }, [ouverte, etapes]);

  const etape = liste[i];

  // Prépare l'étape : ouvre sa page et son onglet, attend l'élément ; s'il n'existe pas (liste vide, autre poste), on la saute.
  useEffect(() => {
    if (!ouverte || !etape) return;
    let annule = false;
    setPrete(null);
    void (async () => {
      if (etape.page && allerA && window.location.hash.replace('#', '') !== etape.page) {
        allerA(etape.page);
        await pause(250);
      }
      if (annule) return;
      if (etape.onglet) await ouvrirOnglet(etape.onglet);
      if (annule) return;
      const el = selecteurDe(etape) ? await attendre(() => trouver(etape), etape.page ? 2500 : 300) : null;
      if (annule) return;
      if (selecteurDe(etape) && !el) {
        // Étape sans objet ici : retirée de la liste, pour que le compte des étapes reste juste.
        if (liste.length <= 1) return onFermer();
        if (sens.current > 0 && i >= liste.length - 1) return onFermer();
        setListe((l) => l.filter((_, k) => k !== i));
        if (sens.current < 0) setI(Math.max(0, i - 1));
        return;
      }
      setPrete({ i, el });
    })();
    return () => {
      annule = true;
    };
  }, [ouverte, etape, i, liste.length, allerA, onFermer]);

  // Amène l'élément à l'écran puis suit sa position (défilement, redimensionnement).
  useEffect(() => {
    if (!ouverte || !prete) return;
    const el = prete.el;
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
  }, [ouverte, prete]);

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
  }, [cadre, ouverte, prete, liste]);

  useEffect(() => {
    if (ouverte && prete) bulle.current?.focus();
  }, [ouverte, prete]);

  if (!ouverte || !etape || typeof document === 'undefined') return null;
  const dernier = i === liste.length - 1;
  const aller = (j: number) => {
    sens.current = j < i ? -1 : 1;
    setI(j);
  };
  const suivant = () => (dernier ? onFermer() : aller(i + 1));
  const precedent = () => i > 0 && aller(i - 1);
  const pad = 6;
  const affichee = prete?.i === i;
  // Position dans la partie en cours (« Abonnés · 2 sur 5 ») et début de la partie suivante.
  const chapitre = etape.chapitre;
  let debutPartie = i;
  while (chapitre && debutPartie > 0 && liste[debutPartie - 1]?.chapitre === chapitre) debutPartie--;
  let finPartie = i;
  while (chapitre && finPartie < liste.length - 1 && liste[finPartie + 1]?.chapitre === chapitre) finPartie++;
  const parties = [...new Set(liste.map((e) => e.chapitre).filter(Boolean))];
  const numeroPartie = chapitre ? parties.indexOf(chapitre) + 1 : 0;

  return createPortal(
    <div
      className="vg"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onFermer();
        if (e.key === 'ArrowRight') suivant();
        if (e.key === 'ArrowLeft') precedent();
      }}
    >
      <div className="vg-voile" onClick={onFermer} aria-hidden="true" />
      {cadre && affichee ? (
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
        style={place && affichee ? { top: place.top, left: place.left } : { visibility: 'hidden' }}
      >
        {chapitre && parties.length > 1 ? (
          <>
            <p className="vg-etape">
              <span className="vg-chapitre">{chapitre}</span>
              {finPartie > debutPartie ? ` · ${t.etape(i - debutPartie + 1, finPartie - debutPartie + 1).toLowerCase()}` : ''}
            </p>
            <div className="vg-progression" aria-hidden="true">
              <span style={{ width: `${Math.round(((i + 1) / liste.length) * 100)}%` }} />
            </div>
            <p className="vg-partie">
              {langue === 'en' ? `Part ${numeroPartie} of ${parties.length}` : `Partie ${numeroPartie} sur ${parties.length}`}
            </p>
          </>
        ) : (
          <p className="vg-etape">{chapitre ? `${chapitre} · ` : ''}{t.etape(i + 1, liste.length)}</p>
        )}
        <h2 id={`${id}-titre`}>{etape.titre}</h2>
        <p id={`${id}-texte`}>{etape.texte}</p>
        {liste.length <= 14 ? (
          <div className="vg-points" aria-hidden="true">
            {liste.map((_, n) => (
              <span key={n} className={n === i ? 'vg-point vg-point--actif' : 'vg-point'} />
            ))}
          </div>
        ) : null}
        <footer>
          <span className="vg-liens">
            <button type="button" className="vg-passer" onClick={onFermer}>
              {t.passer}
            </button>
            {chapitre && parties.length > 1 && finPartie < liste.length - 1 ? (
              <button type="button" className="vg-passer" onClick={() => aller(finPartie + 1)}>
                {t.partieSuivante}
              </button>
            ) : null}
          </span>
          <span className="vg-nav">
            {i > 0 ? (
              <button type="button" className="vg-bouton" onClick={precedent}>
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
