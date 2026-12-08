'use client';

import { cliquable, Lignes, Tiroir } from './Fiche';
import { telechargerTableur } from '@/lib/tableur';
import { useState } from 'react';
import { formaterMontant } from '@/lib/format';
import { g, type CarburantGestion, type RapportParc, type TotalRapport, type VehiculeGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, moisFr, TYPE_VEHICULE } from './libelles';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, Pagination, TAILLE_PAGE, Vide } from './Petits';
import { ChampMontant, lireNombre, useDevises, versFrancs } from './ChampMontant';
import { Apercu, ChampUnite } from './ChampsFormulaire';
import { localeDates, trad, tradf } from '@/lib/i18n-gestion';

const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);
const nombre = (n: number) => n.toLocaleString(localeDates()).replace(/ | /g, ' ');

/** Variation du coût total par rapport au mois précédent. */
function variation(total: TotalRapport, avant: TotalRapport, mois: string): string {
  if (avant.total === 0) return total.total === 0 ? trad('Aucune dépense ce mois-ci ni le précédent.') : tradf('Aucune dépense en {0}.', moisFr(mois));
  const pct = Math.round(((total.total - avant.total) / avant.total) * 100);
  if (pct === 0) return tradf('Identique à {0}.', moisFr(mois));
  return tradf('{0} {1} % par rapport à {2}.', pct > 0 ? '+' : '−', Math.abs(pct), moisFr(mois));
}

/** Le rapport en CSV (séparateur « ; » et virgule décimale, pour s'ouvrir directement dans Excel en français). */
function telecharger(r: RapportParc) {
  const m = (f: number) => (f / (r.devise.taux || 1)).toFixed(r.devise.decimales).replace('.', ',');
  telechargerTableur(`parc-${r.mois}`, [
    [trad('Véhicule'), trad('Plaque'), trad('Jours sortis'), trad('Km parcourus'), trad('Litres'), tradf('Carburant ({0})', r.devise.code), tradf('Entretien ({0})', r.devise.code), tradf('Total ({0})', r.devise.code), tradf('Coût au km ({0})', r.devise.code), trad('Problèmes signalés')],
    ...r.vehicules.map((v) => [v.nom, v.plaque ?? '', v.jours, v.km, String(v.litres).replace('.', ','), m(v.coutCarburant), m(v.coutEntretien), m(v.total), v.coutParKm !== null ? m(v.coutParKm) : '', v.incidents]),
    [trad('Total'), '', r.total.jours, r.total.km, String(r.total.litres).replace('.', ','), m(r.total.coutCarburant), m(r.total.coutEntretien), m(r.total.total), r.total.coutParKm !== null ? m(r.total.coutParKm) : '', r.total.incidents],
  ]);
}

function Rapport({ ctx }: { ctx: ContexteGestion }) {
  const [mois, setMois] = useState(aujourdhui().slice(0, 7));
  const { donnees, erreur, recharger } = useCharge<RapportParc>(`/rapport-parc?mois=${mois}`, ctx);
  const [detail, setDetail] = useState<string | null>(null);
  const ligne = detail ? donnees?.vehicules.find((v) => v.vehiculeId === detail) : undefined;

  return (
    <section className="gs-panneau gs-theme">
      <header className="gs-theme__tete">
        <h2>{trad('Rapport du mois')}</h2>
        <p className="gs-discret">{trad('Kilomètres relevés au départ et au retour, carburant acheté, entretiens et réparations.')}</p>
      </header>
      <div className="gp-mois">
        <label>
          {trad('Mois')}
          <input className="gs-champ" type="month" value={mois} max={aujourdhui().slice(0, 7)} onChange={(e) => e.target.value && setMois(e.target.value)} />
        </label>
        {donnees ? (
          <button className="gs-bouton" onClick={() => telecharger(donnees)}>
            {trad('Télécharger (Excel)')}
          </button>
        ) : null}
      </div>

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : (
        <>
          <div className="gp-bilan">
            <div><span className="gs-discret">{trad('Coût total')}</span><strong>{formaterMontant(donnees.total.total, donnees.devise)}</strong></div>
            <div><span className="gs-discret">{trad('Carburant')}</span><strong>{formaterMontant(donnees.total.coutCarburant, donnees.devise)}</strong></div>
            <div><span className="gs-discret">{trad('Entretien')}</span><strong>{formaterMontant(donnees.total.coutEntretien, donnees.devise)}</strong></div>
            <div><span className="gs-discret">{trad('Coût au km')}</span><strong>{donnees.total.coutParKm !== null ? formaterMontant(donnees.total.coutParKm, donnees.devise) : '—'}</strong></div>
          </div>
          <p className="gs-discret">{variation(donnees.total, donnees.precedent.total, donnees.precedent.mois)}</p>
          {donnees.vehicules.length === 0 ? (
            <Vide>{trad('Aucun véhicule dans le parc.')}</Vide>
          ) : (
            <div className="gs-tableau-boite">
              <table className="gs-tableau">
                <thead>
                  <tr>
                    <th>{trad('Véhicule')}</th><th className="gs-droite">{trad('Jours')}</th><th className="gs-droite">{trad('Km')}</th><th className="gs-droite">{trad('Litres')}</th>
                    <th className="gs-droite">{trad('Carburant')}</th><th className="gs-droite">{trad('Entretien')}</th><th className="gs-droite">{trad('Total')}</th><th className="gs-droite">{trad('Au km')}</th><th className="gs-droite">{trad('Pannes')}</th>
                  </tr>
                </thead>
                <tbody>
                  {donnees.vehicules.map((v) => (
                    <tr key={v.vehiculeId} className="gs-cliquable" {...cliquable(() => setDetail(v.vehiculeId), tradf('Voir le détail de {0}', v.nom))}>
                      <td><strong>{v.nom}</strong><span className="gs-discret">{TYPE_VEHICULE[v.type]}{v.plaque ? ` · ${v.plaque}` : ''}</span></td>
                      <td className="gs-droite">{v.jours}</td>
                      <td className="gs-droite">{nombre(v.km)}</td>
                      <td className="gs-droite">{v.litres ? nombre(v.litres) : '—'}</td>
                      <td className="gs-droite">{formaterMontant(v.coutCarburant, donnees.devise)}</td>
                      <td className="gs-droite">{formaterMontant(v.coutEntretien, donnees.devise)}</td>
                      <td className="gs-droite"><strong>{formaterMontant(v.total, donnees.devise)}</strong></td>
                      <td className="gs-droite">{v.coutParKm !== null ? formaterMontant(v.coutParKm, donnees.devise) : '—'}</td>
                      <td className="gs-droite">{v.incidents || '—'}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="gp-total">
                    <td>{trad('Total')}</td>
                    <td className="gs-droite">{donnees.total.jours}</td>
                    <td className="gs-droite">{nombre(donnees.total.km)}</td>
                    <td className="gs-droite">{donnees.total.litres ? nombre(donnees.total.litres) : '—'}</td>
                    <td className="gs-droite">{formaterMontant(donnees.total.coutCarburant, donnees.devise)}</td>
                    <td className="gs-droite">{formaterMontant(donnees.total.coutEntretien, donnees.devise)}</td>
                    <td className="gs-droite">{formaterMontant(donnees.total.total, donnees.devise)}</td>
                    <td className="gs-droite">{donnees.total.coutParKm !== null ? formaterMontant(donnees.total.coutParKm, donnees.devise) : '—'}</td>
                    <td className="gs-droite">{donnees.total.incidents || '—'}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
      {ligne && donnees ? (
        <Tiroir
          etiquette={trad('Coûts du véhicule sur le mois')}
          titre={ligne.nom}
          sousTitre={`${moisFr(donnees.mois)} · ${TYPE_VEHICULE[ligne.type]}${ligne.plaque ? ` · ${ligne.plaque}` : ''}`}
          onFermer={() => setDetail(null)}
        >
          <Lignes
            lignes={[
              [trad('Jours sortis'), String(ligne.jours)],
              [trad('Kilomètres parcourus'), `${nombre(ligne.km)} km`],
              [trad('Carburant acheté'), ligne.litres ? `${nombre(ligne.litres)} L` : '—'],
              [trad('Coût du carburant'), formaterMontant(ligne.coutCarburant, donnees.devise)],
              [trad('Coût de l’entretien'), formaterMontant(ligne.coutEntretien, donnees.devise)],
              [trad('Coût total'), formaterMontant(ligne.total, donnees.devise)],
              [trad('Coût au km'), ligne.coutParKm !== null ? formaterMontant(ligne.coutParKm, donnees.devise) : '—'],
              [trad('Problèmes signalés'), String(ligne.incidents)],
            ]}
          />
        </Tiroir>
      ) : null}
    </section>
  );
}

type Achat = CarburantGestion['achats'][number];

/** Un plein : véhicule, litres, montant dans une devise de la liste ; le prix du litre se calcule. */
function FormulairePlein({ ctx, achat, vehicules, onFermer, onFini }: { ctx: ContexteGestion; achat: Achat | null; vehicules: VehiculeGestion[]; onFermer: () => void; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const { devises } = useDevises(ctx);
  const [s, setS] = useState(() =>
    achat
      ? { vehiculeId: achat.vehiculeId, faitLe: achat.faitLe, litres: String(achat.litres).replace('.', ','), cout: String(achat.cout), devise: 'CDF', kilometrage: achat.kilometrage !== null ? String(achat.kilometrage) : '' }
      : { vehiculeId: '', faitLe: aujourdhui(), litres: '', cout: '', devise: 'CDF', kilometrage: '' },
  );
  const maj = (k: keyof typeof s, v: string) => setS((x) => ({ ...x, [k]: v }));
  const vehicule = vehicules.find((v) => v.id === s.vehiculeId);
  const litres = lireNombre(s.litres);
  const francs = versFrancs(s.cout || '0', s.devise, devises);
  const d = devises.find((x) => x.code === s.devise);

  return (
    <ModaleFormulaire
      titre={achat ? tradf('Modifier le plein du {0}', dateFr(achat.faitLe)) : trad('Ajouter un plein')}
      aide={trad('Chaque plein noté affine le coût au kilomètre du rapport mensuel.')}
      libelle={achat ? trad('Enregistrer') : trad('Ajouter le plein')}
      occupe={occupe}
      desactive={!s.vehiculeId || !(litres > 0) || !(francs > 0)}
      onFermer={onFermer}
      onEnvoyer={() => {
        const corps = { vehiculeId: s.vehiculeId, faitLe: s.faitLe, litres, cout: francs, kilometrage: s.kilometrage ? Number(s.kilometrage) : null };
        void agir(
          () => (achat ? g(`/carburant/${achat.id}`, { methode: 'PATCH', corps }) : g('/carburant', { corps })),
          achat ? trad('Plein modifié.') : trad('Plein enregistré.'),
          onFini,
        );
      }}
    >
      <div className="gs-modale__deux">
        <label>
          {trad('Véhicule')}
          <select className="gs-champ" value={s.vehiculeId} onChange={(e) => maj('vehiculeId', e.target.value)} required autoFocus={!achat}>
            <option value="">{trad('Choisir…')}</option>
            {vehicules.filter((v) => v.statut !== 'HORS_SERVICE' || v.id === achat?.vehiculeId).map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}
          </select>
        </label>
        <label>
          {trad('Date')}
          <input className="gs-champ" type="date" value={s.faitLe} max={aujourdhui()} onChange={(e) => maj('faitLe', e.target.value)} required />
        </label>
        <ChampUnite libelle={trad('Quantité')} unite="L" decimal valeur={s.litres} onChange={(x) => maj('litres', x)} requis max={7} />
        <ChampUnite
          libelle={trad('Compteur (facultatif)')}
          unite="km"
          valeur={s.kilometrage}
          onChange={(x) => maj('kilometrage', x)}
          aide={vehicule?.kilometrage != null ? tradf('Dernier relevé : {0} km', nombre(vehicule.kilometrage)) : trad('Met à jour le compteur du véhicule.')}
        />
      </div>
      <ChampMontant libelle={trad('Montant payé')} montant={s.cout} devise={s.devise} devises={devises} onMontant={(x) => maj('cout', x)} onDevise={(x) => maj('devise', x)} requis />
      <Apercu>
        {litres > 0 && francs > 0 ? (
          <>
            {trad('Prix du litre :')}{' '}<strong>{nombre(Math.round(francs / litres))} FC</strong>
            {d && d.code !== 'CDF' ? ` (${(lireNombre(s.cout) / litres).toLocaleString(localeDates(), { maximumFractionDigits: 2 })} ${d.symbole})` : ''}
            {vehicule ? ` · ${vehicule.nom}` : ''}
          </>
        ) : (
          trad('Saisissez la quantité et le montant : le prix du litre s’affiche ici.')
        )}
      </Apercu>
    </ModaleFormulaire>
  );
}

function Achats({ ctx }: { ctx: ContexteGestion }) {
  const [page, setPage] = useState(1);
  const { donnees, erreur, recharger } = useCharge<CarburantGestion>(`/carburant?page=${page}&taille=${TAILLE_PAGE}`, ctx);
  const { donnees: vehicules } = useCharge<VehiculeGestion[]>('/vehicules', ctx);
  const { occupe, agir } = useAction(ctx);
  const [edition, setEdition] = useState<Achat | 'nouveau' | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  if (!donnees || !vehicules) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />;
  const { devise, achats } = donnees;

  return (
    <section className="gs-panneau gs-theme">
      <header className="gs-theme__tete gs-theme__tete--actions">
        <div>
          <h2>{trad('Achats de carburant')}</h2>
          <p className="gs-discret">{trad('Notez chaque plein : le rapport en déduit le coût au kilomètre de chaque véhicule.')}</p>
        </div>
        <BoutonAjout onClick={() => setEdition('nouveau')}>{trad('Ajouter un plein')}</BoutonAjout>
      </header>
      {edition ? (
        <FormulairePlein
          ctx={ctx}
          achat={edition === 'nouveau' ? null : edition}
          vehicules={vehicules}
          onFermer={() => setEdition(null)}
          onFini={() => {
            setEdition(null);
            recharger();
          }}
        />
      ) : null}
      {achats.length === 0 ? (
        <Vide icone="paiements">{trad('Aucun achat de carburant enregistré.')}</Vide>
      ) : (
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr><th>{trad('Date')}</th><th>{trad('Véhicule')}</th><th className="gs-droite">{trad('Litres')}</th><th className="gs-droite">{trad('Montant')}</th><th className="gs-droite">{trad('Prix du litre')}</th><th /></tr>
            </thead>
            <tbody>
              {achats.map((a) => (
                <tr key={a.id} className="gs-cliquable" {...cliquable(() => setDetail(a.id), trad('Voir le détail du plein'))}>
                  <td>{dateFr(a.faitLe)}</td>
                  <td><strong>{a.vehicule}</strong>{a.kilometrage !== null ? <span className="gs-discret">{nombre(a.kilometrage)} {trad('km')}</span> : null}</td>
                  <td className="gs-droite">{nombre(a.litres)} L</td>
                  <td className="gs-droite gs-montant">{formaterMontant(a.cout, devise)}</td>
                  <td className="gs-droite">{formaterMontant(a.cout / a.litres, devise)}</td>
                  <td className="gs-droite">
                    <div className="gs-devise__actions">
                      <button className="gs-bouton gs-bouton--petit" onClick={() => setEdition(a)}>{trad('Modifier')}</button>
                      <Confirmer
                        libelle={trad('Supprimer')}
                        question={trad('Supprimer cet achat ? Les coûts du rapport seront recalculés.')}
                        occupe={occupe}
                        onConfirme={() => void agir(() => g(`/carburant/${a.id}`, { methode: 'DELETE' }), trad('Achat supprimé.'), recharger)}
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
      {(() => {
        const a = detail ? achats.find((x) => x.id === detail) : undefined;
        if (!a) return null;
        const v = vehicules.find((x) => x.id === a.vehiculeId);
        return (
          <Tiroir
            etiquette={trad('Détail du plein')}
            titre={tradf('Plein du {0}', dateFr(a.faitLe))}
            sousTitre={a.vehicule}
            onFermer={() => setDetail(null)}
            actions={
              <button
                type="button"
                className="gs-bouton gs-bouton--plein"
                onClick={() => {
                  setDetail(null);
                  setEdition(a);
                }}
              >
                {trad('Modifier')}
              </button>
            }
          >
            <Lignes
              lignes={[
                [trad('Véhicule'), v ? `${v.nom}${v.plaque ? ` · ${v.plaque}` : ''}` : a.vehicule],
                [trad('Date'), dateFr(a.faitLe)],
                [trad('Quantité'), `${nombre(a.litres)} L`],
                [trad('Montant payé'), formaterMontant(a.cout, devise)],
                [trad('Prix du litre'), formaterMontant(a.cout / a.litres, devise)],
                [trad('Compteur'), a.kilometrage !== null ? `${nombre(a.kilometrage)} km` : null],
              ]}
            />
          </Tiroir>
        );
      })()}
    </section>
  );
}

/** Carburant et coûts : le rapport mensuel du parc, puis les achats de carburant. */
export function OngletCouts({ ctx }: { ctx: ContexteGestion }) {
  return (
    <>
      <Rapport ctx={ctx} />
      <Achats ctx={ctx} />
    </>
  );
}
