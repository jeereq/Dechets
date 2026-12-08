'use client';

import { cliquable, Lignes, Tiroir } from './Fiche';
import { useEffect, useState } from 'react';
import { formaterMontant } from '@/lib/format';
import { g, type EcheanceParc, type EntretiensGestion, type VehiculeGestion } from '@/lib/gestion-api';
import { ChampMontant, useDevises, versFrancs } from './ChampMontant';
import { Apercu, ChampUnite, ChoixCartes, dansMois, Raccourcis, Section } from './ChampsFormulaire';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, TYPE_ENTRETIEN } from './libelles';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, Pagination, TAILLE_PAGE, Vide } from './Petits';
import { localeDates, trad, tradf } from '@/lib/i18n-gestion';

const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);

function APrevoir({ echeances }: { echeances: EcheanceParc[] }) {
  return (
    <section className="gs-panneau gs-theme" aria-label={trad('Échéances à prévoir')}>
      <header className="gs-theme__tete">
        <h2>{trad('À prévoir')}</h2>
        <p className="gs-discret">{trad('Entretiens bientôt dus ou en retard, assurance et contrôle technique.')}</p>
      </header>
      {echeances.length === 0 ? (
        <p className="gp-tout-va">{trad('Rien à prévoir : tout le parc est à jour.')}</p>
      ) : (
        <ul className="gp-a-prevoir">
          {echeances.map((e, i) => (
            <li key={`${e.vehiculeId}-${e.source}-${e.type}-${i}`} className={`gp-a-prevoir__ligne gp-a-prevoir__ligne--${e.niveau}`}>
              <span className="gp-a-prevoir__etat">{e.niveau === 'echu' ? trad('En retard') : trad('Bientôt')}</span>
              <span>
                <strong>{e.vehicule}</strong> · {e.libelle} <span className="gs-discret">{e.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Entretien = EntretiensGestion['entretiens'][number];

/** Intervalle habituel avant le prochain entretien de chaque sorte (proposé, modifiable). */
const INTERVALLES: Record<string, { km?: number; mois?: number; detail: string }> = {
  VIDANGE: { km: 5000, mois: 3, detail: trad('Tous les 5 000 km ou 3 mois') },
  PNEUS: { km: 20000, detail: trad('Tous les 20 000 km environ') },
  FREINS: { km: 10000, mois: 6, detail: trad('Plaquettes, liquide') },
  REVISION: { mois: 6, detail: trad('Contrôle général') },
  REPARATION: { detail: trad('Panne, casse') },
  AUTRE: { detail: trad('Lavage, batterie…') },
};

const km = (n: number) => `${n.toLocaleString(localeDates()).replace(/ | /g, ' ')} km`;

function Formulaire({
  entretien,
  vehicules,
  ctx,
  onFermer,
  onFini,
}: {
  entretien: Entretien | null;
  vehicules: VehiculeGestion[];
  ctx: ContexteGestion;
  onFermer: () => void;
  onFini: () => void;
}) {
  const { occupe, agir } = useAction(ctx);
  const { devises } = useDevises(ctx);
  const actifs = vehicules.filter((v) => v.statut !== 'HORS_SERVICE' || v.id === entretien?.vehiculeId);
  const [s, setS] = useState(() =>
    entretien
      ? {
          vehiculeId: entretien.vehiculeId,
          type: entretien.type as string,
          faitLe: entretien.faitLe,
          kilometrage: entretien.kilometrage !== null ? String(entretien.kilometrage) : '',
          cout: entretien.cout ? String(entretien.cout) : '',
          devise: 'CDF',
          prochainKm: entretien.prochainKm !== null ? String(entretien.prochainKm) : '',
          prochaineDate: entretien.prochaineDate ?? '',
          note: entretien.note ?? '',
        }
      : { vehiculeId: '', type: 'VIDANGE', faitLe: aujourdhui(), kilometrage: '', cout: '', devise: 'CDF', prochainKm: '', prochaineDate: '', note: '' },
  );
  const maj = (k: keyof typeof s, v: string) => setS((x) => ({ ...x, [k]: v }));
  const vehicule = vehicules.find((x) => x.id === s.vehiculeId);
  const compteur = s.kilometrage ? Number(s.kilometrage) : null;
  const intervalle = INTERVALLES[s.type] ?? { detail: '' };

  // Nouveau : le compteur du véhicule sert de point de départ, puis l'échéance habituelle est proposée.
  useEffect(() => {
    if (entretien) return;
    const v = vehicules.find((x) => x.id === s.vehiculeId);
    const depuis = v?.kilometrage ?? null;
    setS((x) => {
      const i = INTERVALLES[x.type];
      return {
        ...x,
        kilometrage: depuis !== null ? String(depuis) : '',
        prochainKm: i?.km && depuis !== null ? String(depuis + i.km) : '',
        prochaineDate: i?.mois ? dansMois(i.mois, x.faitLe) : '',
      };
    });
  }, [s.vehiculeId, vehicules, entretien]);

  function proposerEcheance(type: string, depuis: number | null) {
    const i = INTERVALLES[type];
    setS((x) => ({
      ...x,
      type,
      prochainKm: i?.km && depuis !== null ? String(depuis + i.km) : '',
      prochaineDate: i?.mois ? dansMois(i.mois, x.faitLe) : '',
    }));
  }

  function envoyer() {
    const corps = {
      vehiculeId: s.vehiculeId,
      type: s.type,
      faitLe: s.faitLe,
      kilometrage: compteur,
      cout: versFrancs(s.cout || '0', s.devise, devises),
      prochainKm: s.prochainKm ? Number(s.prochainKm) : null,
      prochaineDate: s.prochaineDate || null,
      note: s.note || null,
    };
    void agir(
      () => (entretien ? g(`/entretiens/${entretien.id}`, { methode: 'PATCH', corps }) : g('/entretiens', { corps })),
      entretien ? trad('Entretien modifié.') : trad('Entretien enregistré.'),
      onFini,
    );
  }

  const prochain = [s.prochainKm ? `à ${km(Number(s.prochainKm))}` : null, s.prochaineDate ? `le ${dateFr(s.prochaineDate)}` : null].filter(Boolean);

  return (
    <ModaleFormulaire
      titre={entretien ? tradf('Modifier l’entretien du {0}', dateFr(entretien.faitLe)) : trad('Enregistrer un entretien')}
      aide={trad('Indiquez la prochaine échéance : l’onglet Entretien et le tableau de bord préviendront à temps.')}
      libelle={entretien ? trad('Enregistrer') : trad('Enregistrer l’entretien')}
      large
      occupe={occupe}
      desactive={!s.vehiculeId}
      onFermer={onFermer}
      onEnvoyer={envoyer}
    >
      <Section titre={trad('Ce qui a été fait')}>
        <div className="gs-modale__deux">
          <label>
            {trad('Véhicule')}
            <select className="gs-champ" value={s.vehiculeId} onChange={(e) => maj('vehiculeId', e.target.value)} required autoFocus={!entretien}>
              <option value="">{trad('Choisir…')}</option>
              {actifs.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nom}
                  {v.kilometrage != null ? ` · ${km(v.kilometrage)}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            {trad('Fait le')}
            <input className="gs-champ" type="date" value={s.faitLe} max={aujourdhui()} onChange={(e) => maj('faitLe', e.target.value)} required />
          </label>
        </div>
        <ChoixCartes
          legende={trad('Sorte d’entretien')}
          valeur={s.type}
          onChange={(t) => (entretien ? maj('type', t) : proposerEcheance(t, compteur))}
          colonnes={3}
          options={Object.entries(TYPE_ENTRETIEN).map(([id, titre]) => ({ id, titre, detail: INTERVALLES[id]?.detail }))}
        />
        <div className="gs-modale__deux">
          <ChampUnite
            libelle={trad('Compteur ce jour-là')}
            unite="km"
            valeur={s.kilometrage}
            onChange={(x) => maj('kilometrage', x)}
            aide={vehicule?.kilometrage != null ? tradf('Dernier relevé du véhicule : {0}', km(vehicule.kilometrage)) : undefined}
          />
          <ChampMontant libelle={trad('Coût')} montant={s.cout} devise={s.devise} devises={devises} onMontant={(x) => maj('cout', x)} onDevise={(x) => maj('devise', x)} aide={trad('Pièces et main-d’œuvre. Laisser vide si gratuit.')} />
        </div>
        <label>
          {trad('Note')}
          <input className="gs-champ" value={s.note} onChange={(e) => maj('note', e.target.value)} maxLength={300} placeholder={trad('Ex. huile 15W40, garage de Kimbanseke')} />
        </label>
      </Section>

      <Section titre={trad('Prochaine échéance')} aide={trad('Au kilométrage, à la date, ou les deux : l’alerte part au premier atteint.')}>
        <div className="gs-modale__deux">
          <div className="gs-montant-champ">
            <ChampUnite libelle={trad('Au compteur')} unite="km" valeur={s.prochainKm} onChange={(x) => maj('prochainKm', x)} />
            {compteur !== null ? (
              <Raccourcis
                options={[3000, 5000, 10000, 20000].map((n) => ({ libelle: `+${km(n)}`, onClick: () => maj('prochainKm', String(compteur + n)) }))}
              />
            ) : null}
          </div>
          <div className="gs-montant-champ">
            <label htmlFor="prochaine-date">{trad('Ou à la date')}</label>
            <input id="prochaine-date" className="gs-champ" type="date" value={s.prochaineDate} min={s.faitLe} onChange={(e) => maj('prochaineDate', e.target.value)} />
            <Raccourcis options={[3, 6, 12].map((n) => ({ libelle: n === 12 ? trad('dans 1 an') : tradf('dans {0} mois', n), onClick: () => maj('prochaineDate', dansMois(n, s.faitLe)) }))} />
          </div>
        </div>
        <Apercu>
          {prochain.length ? (
            <>
              {trad('Prochain')}{s.type === 'REVISION' || s.type === 'REPARATION' ? 'e' : ''} {(TYPE_ENTRETIEN[s.type] ?? '').toLowerCase()} {vehicule ? `de ${vehicule.nom} ` : ''}
              <strong>{prochain.join(' ou ')}</strong>
              {prochain.length > 1 ? trad(', au premier des deux.') : '.'}
            </>
          ) : (
            trad('Aucune échéance : pas d’alerte pour cet entretien.')
          )}
        </Apercu>
      </Section>
    </ModaleFormulaire>
  );
}

/** Entretien préventif : ce qui est à prévoir, puis l'historique des entretiens et réparations. */
export function OngletEntretien({ ctx }: { ctx: ContexteGestion }) {
  const [page, setPage] = useState(1);
  const { donnees, erreur, recharger } = useCharge<EntretiensGestion>(`/entretiens?page=${page}&taille=${TAILLE_PAGE}`, ctx);
  const { donnees: vehicules } = useCharge<VehiculeGestion[]>('/vehicules', ctx);
  const { occupe, agir } = useAction(ctx);
  const [edition, setEdition] = useState<Entretien | 'nouveau' | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  if (!donnees || !vehicules) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />;
  const { devise, echeances, entretiens } = donnees;

  return (
    <>
      <APrevoir echeances={echeances} />
      {edition ? (
        <Formulaire
          entretien={edition === 'nouveau' ? null : edition}
          vehicules={vehicules}
          ctx={ctx}
          onFermer={() => setEdition(null)}
          onFini={() => {
            setEdition(null);
            recharger();
          }}
        />
      ) : null}
      <section className="gs-panneau gs-theme">
        <header className="gs-theme__tete gs-theme__tete--actions">
          <h2>{trad('Historique')}</h2>
          <BoutonAjout onClick={() => setEdition('nouveau')}>{trad('Enregistrer un entretien')}</BoutonAjout>
        </header>
        {entretiens.length === 0 ? (
          <Vide icone="parc">{trad('Aucun entretien enregistré pour l’instant.')}</Vide>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr><th>{trad('Date')}</th><th>{trad('Véhicule')}</th><th>{trad('Sorte')}</th><th className="gs-droite">{trad('Coût')}</th><th>{trad('Prochaine échéance')}</th><th /></tr>
              </thead>
              <tbody>
                {entretiens.map((e) => (
                  <tr key={e.id} className="gs-cliquable" {...cliquable(() => setDetail(e.id), trad('Voir le détail de l’entretien'))}>
                    <td>{dateFr(e.faitLe)}</td>
                    <td>
                      <strong>{e.vehicule}</strong>
                      <span className="gs-discret">{[e.kilometrage !== null ? `${e.kilometrage.toLocaleString(localeDates())} km` : null, e.note].filter(Boolean).join(' · ')}</span>
                    </td>
                    <td>{TYPE_ENTRETIEN[e.type]}</td>
                    <td className="gs-droite">{formaterMontant(e.cout, devise)}</td>
                    <td>
                      {e.prochainKm !== null || e.prochaineDate ? (
                        [e.prochainKm !== null ? tradf('à {0} km', e.prochainKm.toLocaleString(localeDates())) : null, e.prochaineDate ? `le ${dateFr(e.prochaineDate)}` : null].filter(Boolean).join(' ou ')
                      ) : (
                        <span className="gs-discret">—</span>
                      )}
                    </td>
                    <td className="gs-droite">
                      <div className="gs-devise__actions">
                      <button className="gs-bouton gs-bouton--petit" onClick={() => setEdition(e)}>{trad('Modifier')}</button>
                      <Confirmer
                        libelle={trad('Supprimer')}
                        question={trad('Supprimer cet entretien ? Les coûts du rapport seront recalculés.')}
                        occupe={occupe}
                        onConfirme={() => void agir(() => g(`/entretiens/${e.id}`, { methode: 'DELETE' }), trad('Entretien supprimé.'), recharger)}
                      />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {donnees.total > TAILLE_PAGE ? <Pagination page={page} taille={TAILLE_PAGE} total={donnees.total} onChange={setPage} /> : null}
      </section>
      {(() => {
        const e = detail ? entretiens.find((x) => x.id === detail) : undefined;
        if (!e) return null;
        const v = vehicules.find((x) => x.id === e.vehiculeId);
        return (
          <Tiroir
            etiquette={trad('Détail de l’entretien')}
            titre={TYPE_ENTRETIEN[e.type] ?? e.type}
            sousTitre={`${e.vehicule} · ${dateFr(e.faitLe)}`}
            onFermer={() => setDetail(null)}
            actions={
              <button
                type="button"
                className="gs-bouton gs-bouton--plein"
                onClick={() => {
                  setDetail(null);
                  setEdition(e);
                }}
              >
                {trad('Modifier')}
              </button>
            }
          >
            <Lignes
              lignes={[
                [trad('Véhicule'), v ? `${v.nom}${v.plaque ? ` · ${v.plaque}` : ''}` : e.vehicule],
                [trad('Fait le'), dateFr(e.faitLe)],
                [trad('Compteur'), e.kilometrage !== null ? `${e.kilometrage.toLocaleString(localeDates())} km` : null],
                [trad('Coût'), formaterMontant(e.cout, devise)],
                [trad('Note'), e.note],
                [trad('Prochaine fois au compteur'), e.prochainKm !== null ? `${e.prochainKm.toLocaleString(localeDates())} km` : null],
                [trad('Prochaine fois le'), e.prochaineDate ? dateFr(e.prochaineDate) : null],
              ]}
            />
          </Tiroir>
        );
      })()}
    </>
  );
}
