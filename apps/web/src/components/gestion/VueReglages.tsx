'use client';

import { CarteCanaux } from './CarteCanaux';
import { useEffect, useState } from 'react';
import { CarteRoles } from './VueRoles';
import { g } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { Chargement, EnTete, Onglets } from './Petits';
import { CarteDevises } from './VueDevises';
import { CarteNatures } from './VueNatures';
import { CarteTarifs } from './VueTarifs';
import { trad, tradf } from '@/lib/i18n-gestion';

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
    titre: trad('Abonnement'),
    intro: trad('Ce que comprend la formule mensuelle. Les prix se règlent dans l’onglet « Tarifs ».'),
    groupes: [
      {
        titre: trad('Formule mensuelle'),
        champs: [
          { cle: 'passages_par_semaine', libelle: trad('Passages par semaine'), aide: trad('Nombre de passages compris dans la formule mensuelle.'), genre: 'entier' },
        ],
      },
      {
        titre: trad('Rappels des passages à payer'),
        champs: [
          { cle: 'rappel_passages_jours', libelle: trad('« Après le passage » : rappel tous les (jours)'), aide: trad('Trois rappels au plus. 0 : aucun rappel.'), genre: 'entier' },
          { cle: 'rappel_fin_de_mois_jour', libelle: trad('« Fin du mois » : rappel à partir du jour'), aide: trad('Jour du mois (1 à 28). 0 : aucun rappel.'), genre: 'entier' },
        ],
      },
    ],
    interrupteurs: [
      {
        cle: 'demande_en_ligne',
        libelle: trad('Passage en plus : payer maintenant (Mobile Money ou carte)'),
        aide: trad('L’abonné paie ce passage au moment de la demande, sans passer par son crédit. Rendu sur son crédit s’il annule.'),
      },
      {
        cle: 'demande_apres_passage',
        libelle: trad('Passage en plus : payer après le passage'),
        aide: trad('L’abonné demande sans crédit et paie une fois le passage fait (à l’agent, par Mobile Money ou par carte). Deux passages faits non payés au plus.'),
      },
      {
        cle: 'demande_fin_de_mois',
        libelle: trad('Passage en plus : ajouter au paiement du mois'),
        aide: trad('Pour les abonnés mensuels : le passage s’ajoute à ce qu’ils paient à la fin du mois. Le paiement avec le crédit reste toujours possible.'),
      },
    ],
  },
  {
    id: 'messages',
    titre: trad('Messages'),
    intro: trad('Les rappels envoyés aux abonnés, par les canaux choisis ci-dessus.'),
    interrupteurs: [
      { cle: 'alerte_veille_passage', libelle: trad('Prévenir la veille d’un passage'), aide: trad('Pris en compte dès que les rappels automatiques seront en place.') },
    ],
  },
  {
    id: 'site',
    titre: trad('Chiffres du site public'),
    intro: trad('Affichés sur la page « Où vont vos déchets », avec « — » tant qu’un chiffre est vide. Le nombre d’abonnés desservis, total et par commune, se calcule tout seul à partir des abonnés des communes ouvertes.'),
    groupes: [
      {
        titre: trad('Valorisation'),
        champs: [
          { cle: 'stat_plastique_tonnes', libelle: trad('Déchets plastiques collectés et transportés (tonnes)'), aide: trad('Laissez vide tant que le chiffre n’est pas connu.'), genre: 'decimal' },
          { cle: 'stat_part_valorisee', libelle: trad('Part valorisée (%)'), genre: 'decimal' },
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
        void agir(() => g('/reglages', { methode: 'PUT', corps }), tradf('« {0} » enregistré. Le site l’affichera dans quelques minutes.', theme.titre), onEnregistre);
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
        <button className="gs-bouton gs-bouton--plein" disabled={occupe || changes.length === 0}>{trad('Enregistrer')}</button>
        <span className="gs-discret" aria-live="polite">
          {changes.length === 0 ? trad('Aucune modification') : tradf('{0} modification{1} à enregistrer', changes.length, changes.length > 1 ? 's' : '')}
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
    ...(reglages ? [{ id: 'tarifs', libelle: trad('Tarifs') }, ...THEMES.map((t) => ({ id: t.id, libelle: t.titre })), { id: 'dechets', libelle: trad('Déchets') }, { id: 'devises', libelle: trad('Devises') }] : []),
    ...(roles ? [{ id: 'roles', libelle: trad('Rôles') }] : []),
  ];
  return (
    <>
      <EnTete titre={trad('Réglages')} aide={trad('Réservés à la direction. Le site public lit ces valeurs : pas besoin de le republier.')} />
      <Onglets etiquette={trad('Thèmes des réglages')} actif={theme} onChange={setTheme} onglets={onglets} />
      {/* Tous les thèmes restent montés : changer d'onglet ne perd pas une saisie non enregistrée. */}
      {reglages && donnees
        ? THEMES.map((t) => (
            <div key={t.id} hidden={t.id !== theme} role="tabpanel" aria-labelledby={`onglet-${t.id}`}>
              {t.id === 'messages' ? <CarteCanaux ctx={ctx} /> : null}
              <CarteTheme theme={t} initial={donnees} ctx={ctx} onEnregistre={recharger} />
            </div>
          ))
        : null}
      {reglages ? (
        <>
          <div hidden={theme !== 'tarifs'} role="tabpanel" aria-labelledby="onglet-tarifs" className="gs-pile">
            <CarteTarifs ctx={ctx} />
          </div>
          <div hidden={theme !== 'dechets'} role="tabpanel" aria-labelledby="onglet-dechets">
            <CarteNatures ctx={ctx} />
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
