'use client';

import { useEffect, useRef } from 'react';
import { revenirAMonCompte, type Incarnation } from '@/lib/incarnation';

const TEXTES = {
  fr: {
    role: 'Aperçu du rôle « {0} »',
    personne: 'Connecté en tant que {0}',
    par: 'ouvert par {0}',
    revenir: 'Revenir à mon compte',
  },
  en: {
    role: 'Preview of the “{0}” role',
    personne: 'Signed in as {0}',
    par: 'opened by {0}',
    revenir: 'Back to my account',
  },
} as const;

/**
 * Bandeau en haut de l'écran pendant une connexion « en tant que » ouverte par un administrateur :
 * rappelle qui l'on voit, et ramène au compte de l'administrateur.
 */
export function BandeauIncarnation({
  incarnation,
  nom,
  langue = 'fr',
  avantRetour,
}: {
  incarnation: Incarnation | null | undefined;
  /** Le nom de la personne ou de l'abonné vu. */
  nom: string;
  langue?: 'fr' | 'en';
  /** Ménage à faire avant de revenir (données locales de la personne vue). */
  avantRetour?: () => void;
}) {
  // Sa hauteur est partagée (--bandeau-h) pour que les barres collées en haut se placent dessous.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const racine = document.documentElement;
    const mesurer = () => racine.style.setProperty('--bandeau-h', `${el.offsetHeight}px`);
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => {
      obs.disconnect();
      racine.style.removeProperty('--bandeau-h');
    };
  }, [incarnation]);
  if (!incarnation) return null;
  const t = TEXTES[langue];
  const qui = incarnation.apercuRole ? t.role.replace('{0}', incarnation.apercuRole) : t.personne.replace('{0}', nom);
  return (
    <div className="incarne" role="status" ref={ref}>
      <span className="incarne__texte" title={qui}>
        <strong>{qui}</strong>
        {incarnation.par ? <span className="incarne__par"> · {t.par.replace('{0}', incarnation.par)}</span> : null}
      </span>
      <button type="button" className="incarne__revenir" onClick={() => {
          avantRetour?.();
          revenirAMonCompte(langue);
        }}>
        {t.revenir}
      </button>
    </div>
  );
}
