'use client';

import { useEffect, useState } from 'react';

/** Fine barre en haut de l'écran : où en est la lecture de l'article. */
export function ProgressionLecture({ cible, libelle }: { cible: string; libelle: string }) {
  const [part, setPart] = useState(0);
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(cible);
    if (!el) return;
    let image = 0;
    const calculer = () => {
      image = 0;
      const r = el.getBoundingClientRect();
      const parcours = r.height - window.innerHeight * 0.6;
      setPart(Math.min(1, Math.max(0, parcours > 0 ? -r.top / parcours : 1)));
    };
    const surDefilement = () => {
      if (!image) image = requestAnimationFrame(calculer);
    };
    calculer();
    window.addEventListener('scroll', surDefilement, { passive: true });
    window.addEventListener('resize', surDefilement);
    return () => {
      window.removeEventListener('scroll', surDefilement);
      window.removeEventListener('resize', surDefilement);
      cancelAnimationFrame(image);
    };
  }, [cible]);
  return (
    <div className="lecture" role="progressbar" aria-label={libelle} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}>
      <span style={{ transform: `scaleX(${part})` }} />
    </div>
  );
}
