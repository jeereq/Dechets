import { useContext, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { GuideDeLaPage } from './contexte';
import { IconeGestion, type NomIconeGestion } from './IconesGestion';
import { formaterPrix } from '@/lib/format';
import { Chargeur, SqueletteListe, SqueletteTableau, SqueletteTableauDeBord } from '@/components/Squelette';
import { ton } from './libelles';
import { trad } from '@/lib/i18n-gestion';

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
            {trad('Réessayer')}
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

/** Rien à montrer : une icône, une phrase, et éventuellement le bouton qui règle la question. */
export function Vide({ children, icone = 'vide', action }: { children: ReactNode; icone?: NomIconeGestion; action?: ReactNode }) {
  return (
    <div className="gs-vide">
      <span className="gs-vide__icone" aria-hidden="true"><IconeGestion nom={icone} taille={26} /></span>
      <p>{children}</p>
      {action}
    </div>
  );
}

/** Quelques chiffres clés en tête de page. `ton` met en avant ce qui demande une action. */
export function Chiffres({ elements }: { elements: Array<{ libelle: string; valeur: ReactNode; ton?: 'attention' | 'ok' }> }) {
  return (
    <dl className="gs-chiffres">
      {elements.map((e) => (
        <div key={e.libelle} className={`gs-chiffre${e.ton ? ` gs-chiffre--${e.ton}` : ''}`}>
          <dt>{e.libelle}</dt>
          <dd>{e.valeur}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Pastille aux initiales (ou photo) devant un nom. */
export function Avatar({ nom, photo, taille = 36 }: { nom: string; photo?: string | null; taille?: number }) {
  const initiales = nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]!.toUpperCase())
    .join('');
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="gs-avatar" src={photo} alt="" width={taille} height={taille} style={{ width: taille, height: taille }} />
  ) : (
    <span className="gs-avatar" aria-hidden="true" style={{ width: taille, height: taille, fontSize: Math.round(taille * 0.38) }}>{initiales}</span>
  );
}

/** Un nom avec sa pastille et une ligne discrète dessous. */
export function Personne({ nom, detail, photo }: { nom: ReactNode; detail?: ReactNode; photo?: string | null }) {
  return (
    <span className="gs-personne">
      <Avatar nom={typeof nom === 'string' ? nom : '?'} photo={photo} />
      <span>
        <strong>{nom}</strong>
        {detail ? <span className="gs-discret">{detail}</span> : null}
      </span>
    </span>
  );
}

/** Bouton d'ouverture d'un formulaire de création, avec le « + ». */
export function BoutonAjout({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="gs-bouton gs-bouton--plein gs-bouton--icone" onClick={onClick}>
      <IconeGestion nom="plus" taille={18} />
      {children}
    </button>
  );
}

/**
 * Un formulaire dans une fenêtre modale (élément <dialog> natif : Échap ferme, le focus reste dedans,
 * le reste de la page est inerte). À n'afficher que lorsqu'il est ouvert ; `onFermer` le retire.
 * Le formulaire reste ouvert si l'envoi échoue : c'est à `onEnvoyer` de fermer en cas de succès.
 */
export function ModaleFormulaire({
  titre,
  aide,
  onFermer,
  onEnvoyer,
  libelle = trad('Enregistrer'),
  occupe,
  desactive,
  large,
  sansPied,
  children,
}: {
  titre: string;
  aide?: ReactNode;
  onFermer: () => void;
  onEnvoyer: () => void;
  libelle?: string;
  occupe?: boolean;
  desactive?: boolean;
  large?: boolean;
  /** Fenêtre sans bouton d'envoi (choix direct dans la liste). */
  sansPied?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const fermer = useRef(onFermer);
  fermer.current = onFermer;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    const annuler = (e: Event) => {
      e.preventDefault();
      fermer.current();
    };
    d.addEventListener('cancel', annuler);
    document.documentElement.classList.add('gs-sans-defilement');
    return () => {
      d.removeEventListener('cancel', annuler);
      document.documentElement.classList.remove('gs-sans-defilement');
    };
  }, []);

  function envoyer(e: FormEvent) {
    e.preventDefault();
    onEnvoyer();
  }

  return (
    <dialog
      ref={ref}
      className={`gs-modale${large ? ' gs-modale--large' : ''}`}
      aria-labelledby={`${id}-titre`}
      // Un clic sur le voile (hors de la fenêtre) ferme, comme Échap.
      onMouseDown={(e) => {
        if (e.target === ref.current) onFermer();
      }}
    >
      <form className="gs-modale__boite" onSubmit={envoyer}>
        <header className="gs-modale__tete">
          <div>
            <h2 id={`${id}-titre`}>{titre}</h2>
            {aide ? <p className="gs-discret">{aide}</p> : null}
          </div>
          <button type="button" className="gs-modale__fermer" onClick={onFermer} aria-label={trad('Fermer')}>
            <IconeGestion nom="fermer" taille={20} />
          </button>
        </header>
        <div className="gs-modale__corps">{children}</div>
        {sansPied ? null : <footer className="gs-modale__pied">
          <button type="button" className="gs-bouton" onClick={onFermer}>{trad('Annuler')}</button>
          <button className="gs-bouton gs-bouton--plein" disabled={occupe || desactive}>
            {occupe ? trad('Enregistrement…') : libelle}
          </button>
        </footer>}
      </form>
    </dialog>
  );
}

/** Petit bouton qui explique la page affichée, étape par étape. */
export function BoutonGuide() {
  const lancer = useContext(GuideDeLaPage);
  if (!lancer) return null;
  return (
    <button type="button" className="gs-guide" onClick={lancer} data-visite="guide-page">
      <span aria-hidden="true">?</span>
      {trad('Guide de la page')}
    </button>
  );
}

export function EnTete({ titre, aide, actions }: { titre: string; aide?: string; actions?: ReactNode }) {
  return (
    <div className="gs-entete">
      <div className="gs-entete__texte">
        <div className="gs-entete__titre">
          <h1>{titre}</h1>
          <BoutonGuide />
        </div>
        {aide ? <p className="gs-entete__aide">{aide}</p> : null}
      </div>
      {actions ? <div className="gs-entete__actions">{actions}</div> : null}
    </div>
  );
}

/** Taille des pages des listes du back-office. */
export const TAILLE_PAGE = 20;

/**
 * Pagination d'une liste déjà chargée (listes courtes : équipes, véhicules, personnel…).
 * Revient à la première page quand `cle` change (filtre, onglet). La barre n'apparaît
 * que s'il y a plus d'une page.
 */
export function usePageLocale<T>(elements: readonly T[] | null | undefined, cle?: unknown, taille = TAILLE_PAGE) {
  const [page, setPage] = useState(1);
  const total = elements?.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / taille));
  useEffect(() => setPage(1), [cle]);
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);
  const p = Math.min(page, pages);
  return {
    visibles: (elements ?? []).slice((p - 1) * taille, p * taille),
    barre: total > taille ? <Pagination page={p} taille={taille} total={total} onChange={setPage} /> : null,
  };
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
  if (pages <= 1) return <p className="gs-pagination">{total} {trad('résultat')}{total > 1 ? 's' : ''}</p>;
  return (
    <div className="gs-pagination">
      <span>
        {total} {trad('résultats · page')}{' '}{page} {trad('sur')}{' '}{pages}
      </span>
      <span className="gs-pagination__boutons">
        <button className="gs-bouton" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          {trad('Précédent')}
        </button>
        <button className="gs-bouton" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          {trad('Suivant')}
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
          {trad('Oui,')}{' '}{libelle.toLowerCase()}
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
