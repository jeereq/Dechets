import type { CSSProperties } from 'react';

/**
 * Squelettes de chargement : la forme de ce qui arrive, qui brille doucement, a la place d'un
 * « Chargement… ». Le texte pour les lecteurs d'ecran est dans `libelle`.
 */
export function Squelette({
  largeur = '100%',
  hauteur = 16,
  rond = false,
  rayon,
  style,
}: {
  largeur?: number | string;
  hauteur?: number | string;
  rond?: boolean;
  rayon?: number | string;
  style?: CSSProperties;
}) {
  return (
    <span
      className="squelette"
      aria-hidden="true"
      style={{ width: largeur, height: hauteur, borderRadius: rond ? '50%' : rayon, ...style }}
    />
  );
}

/** Enveloppe : annonce le chargement une seule fois aux lecteurs d'ecran. */
export function Chargeur({
  libelle = 'Chargement…',
  children,
  className = '',
}: {
  libelle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`squelette-bloc ${className}`} role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{libelle}</span>
      {children}
    </div>
  );
}

/** Quelques lignes de texte. */
export function SqueletteTexte({ lignes = 3, derniere = '60%' }: { lignes?: number; derniere?: string }) {
  return (
    <div className="squelette-texte" aria-hidden="true">
      {Array.from({ length: lignes }, (_, i) => (
        <Squelette key={i} hauteur={14} largeur={i === lignes - 1 ? derniere : '100%'} />
      ))}
    </div>
  );
}

/** Une carte : image, titre, texte. */
export function SqueletteCarte({ image = 140 }: { image?: number }) {
  return (
    <div className="squelette-carte" aria-hidden="true">
      <Squelette hauteur={image} rayon={14} />
      <Squelette hauteur={20} largeur="70%" />
      <SqueletteTexte lignes={2} />
    </div>
  );
}

/** Une grille de cartes. */
export function SqueletteGrille({ n = 3, image }: { n?: number; image?: number }) {
  return (
    <div className="squelette-grille" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <SqueletteCarte key={i} image={image} />
      ))}
    </div>
  );
}

/** Une liste de lignes (abonnes, passages, messages...). */
export function SqueletteListe({ n = 4, avatar = true }: { n?: number; avatar?: boolean }) {
  return (
    <div className="squelette-liste" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div className="squelette-ligne" key={i}>
          {avatar ? <Squelette largeur={40} hauteur={40} rond /> : null}
          <div style={{ flex: 1, display: 'grid', gap: 8 }}>
            <Squelette hauteur={14} largeur={`${55 + ((i * 17) % 35)}%`} />
            <Squelette hauteur={12} largeur={`${30 + ((i * 13) % 30)}%`} />
          </div>
          <Squelette largeur={64} hauteur={26} rayon={999} />
        </div>
      ))}
    </div>
  );
}
