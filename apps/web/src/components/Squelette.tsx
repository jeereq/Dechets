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

/** Un tableau : l'en-tête, puis des lignes (abonnés, paiements...). */
export function SqueletteTableau({ lignes = 6, colonnes = 5 }: { lignes?: number; colonnes?: number }) {
  return (
    <div className="squelette-tableau" aria-hidden="true">
      <div className="squelette-tableau__ligne squelette-tableau__ligne--tete" style={{ gridTemplateColumns: `repeat(${colonnes}, 1fr)` }}>
        {Array.from({ length: colonnes }, (_, c) => (
          <Squelette key={c} hauteur={12} largeur={`${40 + ((c * 19) % 35)}%`} />
        ))}
      </div>
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="squelette-tableau__ligne" style={{ gridTemplateColumns: `repeat(${colonnes}, 1fr)` }}>
          {Array.from({ length: colonnes }, (_, c) => (
            <Squelette key={c} hauteur={14} largeur={`${45 + ((i * 7 + c * 23) % 45)}%`} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** La forme du tableau de bord : bandeau, tuiles, graphique et liste. */
export function SqueletteTableauDeBord() {
  return (
    <div className="squelette-bord" aria-hidden="true">
      <Squelette hauteur={150} rayon={28} />
      <div className="squelette-bord__tuiles">
        {Array.from({ length: 4 }, (_, i) => (
          <Squelette key={i} hauteur={112} rayon={16} />
        ))}
      </div>
      <div className="squelette-bord__deux">
        <Squelette hauteur={290} rayon={24} />
        <Squelette hauteur={290} rayon={24} />
      </div>
    </div>
  );
}

/**
 * Le back-office qui s'ouvre : la barre latérale et le contenu en squelette, à la place d'un
 * « Chargement… ». Même grille que le vrai écran, donc rien ne saute quand il arrive.
 */
export function SqueletteGestion({ libelle = 'Chargement…' }: { libelle?: string }) {
  return (
    <div className="gs" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{libelle}</span>
      <aside className="gs-menu squelette-menu" aria-hidden="true">
        <div className="squelette-menu__logo">
          <Squelette largeur={44} hauteur={44} rond />
          <div style={{ display: 'grid', gap: 6, flex: 1 }}>
            <Squelette hauteur={16} largeur="70%" />
            <Squelette hauteur={11} largeur="45%" />
          </div>
        </div>
        {Array.from({ length: 9 }, (_, i) => (
          <Squelette key={i} hauteur={44} rayon={14} />
        ))}
      </aside>
      <main className="gs-corps" aria-hidden="true">
        <Squelette hauteur={34} largeur={240} />
        <SqueletteTableauDeBord />
      </main>
    </div>
  );
}
