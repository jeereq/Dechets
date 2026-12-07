'use client';

import { useEffect, useState } from 'react';
import { CarteRoles } from './VueRoles';
import { g } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { Chargement, EnTete, Onglets } from './Petits';
import { CarteDevises } from './VueDevises';
import { CarteTarifs } from './VueTarifs';

type Valeurs = Record<string, string>;
type Genre = 'entier' | 'decimal';

interface Champ {
  cle: string;
  libelle: string;
  aide?: string;
  genre: Genre;
}
interface Interrupteur {
  cle: string;
  libelle: string;
  aide?: string;
}
interface Theme {
  id: string;
  titre: string;
  intro: string;
  /** Sous-groupes de champs, affichés côte à côte. */
  groupes?: Array<{ titre: string; champs: Champ[] }>;
  interrupteurs?: Interrupteur[];
}

/** Les réglages par thème : chaque carte s'enregistre seule, et le site public lit ces valeurs. */
const THEMES: Theme[] = [
  {
    id: 'abonnement',
    titre: 'Abonnement',
    intro: 'Ce que comprend la formule mensuelle. Les prix se règlent dans l’onglet « Tarifs ».',
    groupes: [
      {
        titre: 'Formule mensuelle',
        champs: [
          { cle: 'passages_par_semaine', libelle: 'Passages par semaine', aide: 'Nombre de passages compris dans la formule mensuelle.', genre: 'entier' },
        ],
      },
    ],
  },
  {
    id: 'messages',
    titre: 'Messages aux abonnés',
    intro: 'Par quels canaux BENIME prévient ses abonnés. Chaque abonné garde aussi son propre choix.',
    interrupteurs: [
      { cle: 'canal_sms', libelle: 'Envoyer des SMS', aide: 'Décoché : plus aucun SMS aux abonnés (le code de connexion part toujours).' },
      { cle: 'canal_whatsapp', libelle: 'Envoyer des messages WhatsApp' },
      { cle: 'alerte_veille_passage', libelle: 'Prévenir la veille d’un passage', aide: 'Pris en compte dès que les rappels automatiques seront en place.' },
    ],
  },
  {
    id: 'site',
    titre: 'Chiffres du site public',
    intro: 'Affichés sur la page « Où vont vos déchets », avec « — » tant qu’un chiffre est vide. Le nombre de ménages servis se calcule tout seul à partir des abonnés des communes ouvertes.',
    groupes: [
      {
        titre: 'Valorisation',
        champs: [
          { cle: 'stat_plastique_tonnes', libelle: 'Déchets plastiques collectés et transportés (tonnes)', aide: 'Laissez vide tant que le chiffre n’est pas connu.', genre: 'decimal' },
          { cle: 'stat_part_valorisee', libelle: 'Part valorisée (%)', genre: 'decimal' },
        ],
      },
    ],
  },
];

const clesDuTheme = (t: Theme) => [
  ...(t.groupes ?? []).flatMap((gr) => gr.champs.map((c) => c.cle)),
  ...(t.interrupteurs ?? []).map((i) => i.cle),
];

function CarteTheme({
  theme,
  initial,
  ctx,
  onEnregistre,
}: {
  theme: Theme;
  initial: Valeurs;
  ctx: ContexteGestion;
  onEnregistre: () => void;
}) {
  const { occupe, agir } = useAction(ctx);
  const cles = clesDuTheme(theme);
  const [v, setV] = useState<Valeurs>(() => Object.fromEntries(cles.map((c) => [c, initial[c] ?? ''])));

  // Quand le serveur renvoie de nouvelles valeurs (après un enregistrement), on repart d'elles.
  useEffect(() => {
    setV(Object.fromEntries(cles.map((c) => [c, initial[c] ?? ''])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const changes = cles.filter((c) => (v[c] ?? '') !== (initial[c] ?? ''));
  const maj = (cle: string, valeur: string) => setV((x) => ({ ...x, [cle]: valeur }));

  function saisie(champ: Champ) {
    const valeur = v[champ.cle] ?? '';
    if (champ.genre === 'decimal') {
      return <input className="gs-champ" inputMode="decimal" value={valeur} onChange={(e) => maj(champ.cle, e.target.value.replace(/[^\d.,]/g, ''))} maxLength={10} />;
    }
    return <input className="gs-champ" inputMode="numeric" value={valeur} onChange={(e) => maj(champ.cle, e.target.value.replace(/\D/g, ''))} required />;
  }

  return (
    <form
      id={theme.id}
      className="gs-panneau gs-theme"
      onSubmit={(e) => {
        e.preventDefault();
        const corps = Object.fromEntries(changes.map((c) => [c, v[c] ?? '']));
        void agir(() => g('/reglages', { methode: 'PUT', corps }), `« ${theme.titre} » enregistré. Le site l’affichera dans quelques minutes.`, onEnregistre);
      }}
    >
      <header className="gs-theme__tete">
        <h2>{theme.titre}</h2>
        <p className="gs-discret">{theme.intro}</p>
      </header>

      {(theme.groupes ?? []).map((groupe) => (
        <fieldset key={groupe.titre} className="gs-theme__groupe">
          <legend>{groupe.titre}</legend>
          <div className="gs-theme__champs">
            {groupe.champs.map((champ) => (
              <label key={champ.cle}>
                {champ.libelle}
                {saisie(champ)}
                {champ.aide ? <span className="gs-discret">{champ.aide}</span> : null}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      {theme.interrupteurs ? (
        <div className="gs-options">
          {theme.interrupteurs.map((o) => (
            <label key={o.cle} className="gs-interrupteur">
              <input type="checkbox" checked={v[o.cle] === 'true'} onChange={(e) => maj(o.cle, String(e.target.checked))} />
              <span>
                {o.libelle}
                {o.aide ? <span className="gs-discret">{o.aide}</span> : null}
              </span>
            </label>
          ))}
        </div>
      ) : null}

      <footer className="gs-theme__pied">
        <button className="gs-bouton gs-bouton--plein" disabled={occupe || changes.length === 0}>Enregistrer</button>
        <span className="gs-discret" aria-live="polite">
          {changes.length === 0 ? 'Aucune modification' : `${changes.length} modification${changes.length > 1 ? 's' : ''} à enregistrer`}
        </span>
      </footer>
    </form>
  );
}

export function VueReglages({ ctx }: { ctx: ContexteGestion }) {
  const reglages = ctx.peut('reglages.gerer');
  const roles = ctx.peut('roles.gerer');
  const { donnees, erreur, recharger } = useCharge<Valeurs>(reglages ? '/reglages' : null, ctx);
  const [theme, setTheme] = useState(() => (!reglages || ctx.filtre?.valeur === 'roles' ? 'roles' : 'tarifs'));
  useEffect(() => {
    if (ctx.filtre?.valeur === 'roles' && roles) setTheme('roles');
  }, [ctx.filtre, roles]);
  if (reglages && !donnees) return <Chargement erreur={erreur} onReessayer={recharger} />;

  const onglets = [
    ...(reglages ? [{ id: 'tarifs', libelle: 'Tarifs' }, ...THEMES.map((t) => ({ id: t.id, libelle: t.titre })), { id: 'devises', libelle: 'Devises' }] : []),
    ...(roles ? [{ id: 'roles', libelle: 'Rôles' }] : []),
  ];
  return (
    <>
      <EnTete titre="Réglages" aide="Réservés à la direction. Le site public lit ces valeurs : pas besoin de le republier." />
      <Onglets etiquette="Thèmes des réglages" actif={theme} onChange={setTheme} onglets={onglets} />
      {/* Tous les thèmes restent montés : changer d'onglet ne perd pas une saisie non enregistrée. */}
      {reglages && donnees
        ? THEMES.map((t) => (
            <div key={t.id} hidden={t.id !== theme} role="tabpanel" aria-labelledby={`onglet-${t.id}`}>
              <CarteTheme theme={t} initial={donnees} ctx={ctx} onEnregistre={recharger} />
            </div>
          ))
        : null}
      {reglages ? (
        <>
          <div hidden={theme !== 'tarifs'} role="tabpanel" aria-labelledby="onglet-tarifs" className="gs-pile">
            <CarteTarifs ctx={ctx} />
          </div>
          <div hidden={theme !== 'devises'} role="tabpanel" aria-labelledby="onglet-devises">
            <CarteDevises ctx={ctx} />
          </div>
        </>
      ) : null}
      {roles && theme === 'roles' ? (
        <div role="tabpanel" aria-labelledby="onglet-roles">
          <CarteRoles ctx={ctx} />
        </div>
      ) : null}
    </>
  );
}
