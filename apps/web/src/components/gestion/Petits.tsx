import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { formaterPrix } from '@/lib/format';
import { Chargeur, SqueletteListe, SqueletteTableau, SqueletteTableauDeBord } from '@/components/Squelette';
import { ton } from './libelles';

export function Etat({ statut, libelle }: { statut: string; libelle: string }) {
  return <span className={`gs-etat gs-etat--${ton(statut)}`}>{libelle}</span>;
}

export const Fcfa = ({ valeur }: { valeur: number }) => <>{formaterPrix(valeur)}</>;

/** `forme` : la silhouette de ce qui arrive (liste de cartes, tableau, ou tableau de bord). */
export function Chargement({
  erreur,
  onReessayer,
  forme = 'liste',
}: {
  erreur?: string | null;
  onReessayer?: () => void;
  forme?: 'liste' | 'tableau' | 'tableau-de-bord';
}) {
  if (erreur) {
    return (
      <p className="gs-vide gs-vide--erreur" role="alert">
        {erreur}{' '}
        {onReessayer ? (
          <button className="app-lien" onClick={onReessayer}>
            Réessayer
          </button>
        ) : null}
      </p>
    );
  }
  return (
    <Chargeur>
      {forme === 'tableau' ? <SqueletteTableau /> : forme === 'tableau-de-bord' ? <SqueletteTableauDeBord /> : <SqueletteListe n={5} />}
    </Chargeur>
  );
}

export function Vide({ children }: { children: ReactNode }) {
  return <p className="gs-vide">{children}</p>;
}

export function EnTete({ titre, aide, actions }: { titre: string; aide?: string; actions?: ReactNode }) {
  return (
    <div className="gs-entete">
      <div>
        <h1>{titre}</h1>
        {aide ? <p className="gs-entete__aide">{aide}</p> : null}
      </div>
      {actions ? <div className="gs-entete__actions">{actions}</div> : null}
    </div>
  );
}

export function Pagination({
  page,
  taille,
  total,
  onChange,
}: {
  page: number;
  taille: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(Math.ceil(total / taille), 1);
  if (pages <= 1) return <p className="gs-pagination">{total} résultat{total > 1 ? 's' : ''}</p>;
  return (
    <div className="gs-pagination">
      <span>
        {total} résultats · page {page} sur {pages}
      </span>
      <span className="gs-pagination__boutons">
        <button className="gs-bouton" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Précédent
        </button>
        <button className="gs-bouton" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Suivant
        </button>
      </span>
    </div>
  );
}

/** Confirmation en deux temps pour une action qu'on ne peut pas défaire. */
export function Confirmer({
  libelle,
  question,
  onConfirme,
  occupe,
  danger = true,
}: {
  libelle: string;
  question: string;
  onConfirme: () => void;
  occupe?: boolean;
  danger?: boolean;
}) {
  return (
    <details className="gs-confirmer">
      <summary className={`gs-bouton${danger ? ' gs-bouton--danger' : ''}`}>{libelle}</summary>
      <div className="gs-confirmer__corps">
        <p>{question}</p>
        <button className={`gs-bouton ${danger ? 'gs-bouton--danger-plein' : 'gs-bouton--plein'}`} disabled={occupe} onClick={onConfirme}>
          Oui, {libelle.toLowerCase()}
        </button>
      </div>
    </details>
  );
}

export interface Onglet<T extends string> {
  id: T;
  libelle: string;
  /** Petit compteur affiché à côté du libellé (ex. nombre à traiter). */
  compte?: number;
}

/** Onglets accessibles : flèches gauche/droite, Début/Fin, un seul onglet dans l'ordre de tabulation. */
export function Onglets<T extends string>({
  onglets,
  actif,
  onChange,
  etiquette,
}: {
  onglets: Array<Onglet<T>>;
  actif: T;
  onChange: (id: T) => void;
  etiquette: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function clavier(e: KeyboardEvent, index: number) {
    const dernier = onglets.length - 1;
    let cible = -1;
    if (e.key === 'ArrowRight') cible = index === dernier ? 0 : index + 1;
    else if (e.key === 'ArrowLeft') cible = index === 0 ? dernier : index - 1;
    else if (e.key === 'Home') cible = 0;
    else if (e.key === 'End') cible = dernier;
    if (cible < 0) return;
    e.preventDefault();
    onChange(onglets[cible]!.id);
    refs.current[cible]?.focus();
  }

  return (
    <div className="gs-onglets" role="tablist" aria-label={etiquette}>
      {onglets.map((o, i) => (
        <button
          key={o.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="tab"
          id={`onglet-${o.id}`}
          aria-selected={actif === o.id}
          tabIndex={actif === o.id ? 0 : -1}
          className={`gs-onglet${actif === o.id ? ' gs-onglet--actif' : ''}`}
          onClick={() => onChange(o.id)}
          onKeyDown={(e) => clavier(e, i)}
        >
          {o.libelle}
          {o.compte ? <span className="gs-onglet__compte">{o.compte}</span> : null}
        </button>
      ))}
    </div>
  );
}
