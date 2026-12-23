'use client';

import { imageOptimisee } from '@/lib/images';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { lien, type Locale } from '@/lib/i18n';
import type { Agent } from '@/lib/gestion-api';
import type { PageGestion } from './contexte';
import { IconeGestion, type NomIconeGestion } from './IconesGestion';
import { POSTES } from './libelles';
import { langueGestion, trad, tradf } from '@/lib/i18n-gestion';

export interface EntreeMenu {
  page: PageGestion;
  libelle: string;
  icone: NomIconeGestion;
}
export interface GroupeMenu {
  titre: string;
  entrees: EntreeMenu[];
}

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase())
    .join('') || '?';

/**
 * Barre latérale du back-office. Réductible à une colonne d'icônes (sur grand écran) : le choix est
 * mémorisé par `GestionApp`. Sous 960 px elle devient un bandeau en haut et ne se réduit plus.
 */
export function Barre({
  groupes,
  courante,
  aller,
  agent,
  reduite,
  tiroir,
  onBasculer,
  onSortie,
  onEnTantQue,
  locale,
  pastilles = {},
}: {
  groupes: GroupeMenu[];
  courante: PageGestion;
  aller: (page: PageGestion, filtre?: string) => void;
  agent: Agent;
  reduite: boolean;
  /** Tablette et téléphone : le menu est ouvert en tiroir par-dessus la page. */
  tiroir?: boolean;
  onBasculer: () => void;
  onSortie: () => void;
  /** Administrateur sous son propre compte : ouvre « Se connecter en tant que ». */
  onEnTantQue?: () => void;
  locale: Locale;
  /** Petits nombres à côté d'une page (notifications non lues…). */
  pastilles?: Partial<Record<PageGestion, number>>;
}) {
  // En mode réduit, un libellé flottant (position fixe : la liste défile, elle couperait une bulle normale).
  const [bulle, setBulle] = useState<{ texte: string; x: number; y: number } | null>(null);
  const montrer = (texte: string, toujours = false) => (e: React.SyntheticEvent<HTMLElement>) => {
    // Bulle seulement quand le menu n'affiche que ses icônes : réduit sur ordinateur, ou rail sur tablette.
    const rail = window.matchMedia('(min-width: 721px) and (max-width: 1100px)').matches && !tiroir;
    const large = window.matchMedia('(min-width: 1101px)').matches;
    if (!(rail || (large && (reduite || toujours)))) return;
    const r = e.currentTarget.getBoundingClientRect();
    setBulle({ texte, x: r.right + 12, y: r.top + r.height / 2 });
  };
  const cacher = () => setBulle(null);

  const bouton = (page: PageGestion, libelle: string, icone: NomIconeGestion, actif: boolean, action: () => void, variante?: string) => (
    <button
      key={page + libelle}
      className={`gs-menu__lien${actif ? ' gs-menu__lien--actif' : ''}${variante ? ` ${variante}` : ''}`}
      data-visite={variante ? undefined : `menu-${page}`}
      aria-current={actif ? 'page' : undefined}
      aria-label={libelle}
      onClick={() => {
        cacher();
        action();
      }}
      onMouseEnter={montrer(libelle, variante === 'gs-menu__lien--sortie' || variante === 'gs-menu__lien--entantque')}
      onFocus={montrer(libelle, variante === 'gs-menu__lien--sortie' || variante === 'gs-menu__lien--entantque')}
      onMouseLeave={cacher}
      onBlur={cacher}
    >
      <IconeGestion nom={icone} />
      <span className="gs-menu__texte">{libelle}</span>
      {pastilles[page] ? (
        <span className="gs-menu__pastille" aria-label={tradf('{0} non lue(s)', pastilles[page])}>
          {pastilles[page]! > 99 ? '99+' : pastilles[page]}
        </span>
      ) : null}
    </button>
  );

  const moi = (
        <button
      type="button"
      className={`gs-menu__moi${courante === 'compte' ? ' gs-menu__moi--actif' : ''}`}
      data-visite="moi"
      aria-label={trad('Mon compte')}
      aria-current={courante === 'compte' ? 'page' : undefined}
      onClick={() => {
        cacher();
        aller('compte');
      }}
      onMouseEnter={montrer(tradf('Mon compte · {0}', agent.nom))}
      onFocus={montrer(tradf('Mon compte · {0}', agent.nom))}
      onMouseLeave={cacher}
      onBlur={cacher}
    >
      <span className="gs-menu__avatar" aria-hidden="true">
        {agent.photo ? <img src={imageOptimisee(agent.photo, 96, 96)} alt="" width={42} height={42} /> : initiales(agent.nom)}
      </span>
      <span className="gs-menu__texte">
        <strong>{agent.nom}</strong>
        <small>{agent.role ? trad(agent.role.nom) : POSTES[agent.poste]}</small>
      </span>
    </button>
  );

  return (
    <aside className="gs-menu" id="gs-menu" data-reduite={reduite}>
      <button
        type="button"
        className="gs-menu__bascule"
        onClick={() => {
          cacher();
          onBasculer();
        }}
        aria-expanded={tiroir || !reduite}
        aria-controls="gs-menu"
        aria-label={tiroir ? trad('Fermer le menu') : reduite ? trad('Étendre le menu') : trad('Réduire le menu')}
        onMouseEnter={montrer(trad('Étendre le menu'))}
        onFocus={montrer(trad('Étendre le menu'))}
        onMouseLeave={cacher}
        onBlur={cacher}
      >
        <span className="gs-menu__bascule-ordi"><IconeGestion nom={reduite ? 'droite' : 'gauche'} taille={18} /></span>
        <span className="gs-menu__bascule-tablette"><IconeGestion nom={tiroir ? 'gauche' : 'droite'} taille={18} /></span>
      </button>

      <Link href={lien(locale, 'accueil')} className="gs-menu__logo" aria-label={trad('Retour au site')}>
        <Image src="/logo-benime-mark.png" alt="" width={40} height={40} />
        <span className="gs-menu__texte">
          BENIME
          <small>{trad('Back-office')}</small>
        </span>
      </Link>

      <nav aria-label={trad('Principale')} className="gs-menu__liens">
        {groupes.map((groupe) => (
          <div key={groupe.titre} className="gs-menu__groupe" role="group" aria-label={groupe.titre}>
            <p className="gs-menu__titre" aria-hidden="true">
              <span>{groupe.titre}</span>
            </p>
            {groupe.entrees.map((e) => bouton(e.page, e.libelle, e.icone, courante === e.page, () => aller(e.page)))}
          </div>
        ))}
      </nav>

      <div className="gs-menu__pied">
        {moi}
        <div className="gs-menu__actions">
        <div className="gs-langues" role="group" aria-label={trad('Langue du back-office')}>
          {(['fr', 'en'] as const).map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              className={`gs-langue${langueGestion() === l ? ' gs-langue--active' : ''}`}
              aria-pressed={langueGestion() === l}
              title={l === 'fr' ? 'Français' : 'English'}
              onClick={() => {
                if (langueGestion() === l) return;
                // Rechargement complet : tous les libellés, y compris ceux calculés au chargement, changent de langue.
                const chemin = window.location.pathname.replace(/^\/(fr|en)(?=\/|$)/, `/${l}`);
                window.location.assign(chemin + window.location.hash);
              }}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        {onEnTantQue ? bouton('tableau', trad('Se connecter en tant que…'), 'enTantQue', false, onEnTantQue, 'gs-menu__lien--entantque') : null}
        {bouton('tableau', trad('Se déconnecter'), 'sortie', false, onSortie, 'gs-menu__lien--sortie')}
        </div>
      </div>
      {bulle ? (
        <div className="gs-infobulle" role="tooltip" style={{ left: bulle.x, top: bulle.y }}>
          {bulle.texte}
        </div>
      ) : null}
    </aside>
  );
}
