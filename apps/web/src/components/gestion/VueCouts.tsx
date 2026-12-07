'use client';

import { useState } from 'react';
import { formaterMontant } from '@/lib/format';
import { g, type CarburantGestion, type RapportParc, type TotalRapport, type VehiculeGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, moisFr, TYPE_VEHICULE } from './libelles';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, Vide } from './Petits';
import { ChampMontant, lireNombre, useDevises, versFrancs } from './ChampMontant';
import { Apercu, ChampUnite } from './ChampsFormulaire';

const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);
const nombre = (n: number) => n.toLocaleString('fr-FR').replace(/ | /g, ' ');

/** Variation du coût total par rapport au mois précédent. */
function variation(total: TotalRapport, avant: TotalRapport, mois: string): string {
  if (avant.total === 0) return total.total === 0 ? 'Aucune dépense ce mois-ci ni le précédent.' : `Aucune dépense en ${moisFr(mois)}.`;
  const pct = Math.round(((total.total - avant.total) / avant.total) * 100);
  if (pct === 0) return `Identique à ${moisFr(mois)}.`;
  return `${pct > 0 ? '+' : '−'} ${Math.abs(pct)} % par rapport à ${moisFr(mois)}.`;
}

/** Le rapport en CSV (séparateur « ; » et virgule décimale, pour s'ouvrir directement dans Excel en français). */
function telecharger(r: RapportParc) {
  const m = (f: number) => (f / (r.devise.taux || 1)).toFixed(r.devise.decimales).replace('.', ',');
  const cellule = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lignes = [
    ['Véhicule', 'Plaque', 'Jours sortis', 'Km parcourus', 'Litres', `Carburant (${r.devise.code})`, `Entretien (${r.devise.code})`, `Total (${r.devise.code})`, `Coût au km (${r.devise.code})`, 'Problèmes signalés'],
    ...r.vehicules.map((v) => [v.nom, v.plaque ?? '', v.jours, v.km, String(v.litres).replace('.', ','), m(v.coutCarburant), m(v.coutEntretien), m(v.total), v.coutParKm !== null ? m(v.coutParKm) : '', v.incidents]),
    ['Total', '', r.total.jours, r.total.km, String(r.total.litres).replace('.', ','), m(r.total.coutCarburant), m(r.total.coutEntretien), m(r.total.total), r.total.coutParKm !== null ? m(r.total.coutParKm) : '', r.total.incidents],
  ];
  const texte = '﻿' + lignes.map((l) => l.map(cellule).join(';')).join('\r\n');
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([texte], { type: 'text/csv;charset=utf-8' }));
  lien.download = `parc-${r.mois}.csv`;
  lien.click();
  URL.revokeObjectURL(lien.href);
}

function Rapport({ ctx }: { ctx: ContexteGestion }) {
  const [mois, setMois] = useState(aujourdhui().slice(0, 7));
  const { donnees, erreur, recharger } = useCharge<RapportParc>(`/rapport-parc?mois=${mois}`, ctx);

  return (
    <section className="gs-panneau gs-theme">
      <header className="gs-theme__tete">
        <h2>Rapport du mois</h2>
        <p className="gs-discret">Kilomètres relevés au départ et au retour, carburant acheté, entretiens et réparations.</p>
      </header>
      <div className="gp-mois">
        <label>
          Mois
          <input className="gs-champ" type="month" value={mois} max={aujourdhui().slice(0, 7)} onChange={(e) => e.target.value && setMois(e.target.value)} />
        </label>
        {donnees ? (
          <button className="gs-bouton" onClick={() => telecharger(donnees)}>
            Télécharger (Excel)
          </button>
        ) : null}
      </div>

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : (
        <>
          <div className="gp-bilan">
            <div><span className="gs-discret">Coût total</span><strong>{formaterMontant(donnees.total.total, donnees.devise)}</strong></div>
            <div><span className="gs-discret">Carburant</span><strong>{formaterMontant(donnees.total.coutCarburant, donnees.devise)}</strong></div>
            <div><span className="gs-discret">Entretien</span><strong>{formaterMontant(donnees.total.coutEntretien, donnees.devise)}</strong></div>
            <div><span className="gs-discret">Coût au km</span><strong>{donnees.total.coutParKm !== null ? formaterMontant(donnees.total.coutParKm, donnees.devise) : '—'}</strong></div>
          </div>
          <p className="gs-discret">{variation(donnees.total, donnees.precedent.total, donnees.precedent.mois)}</p>
          {donnees.vehicules.length === 0 ? (
            <Vide>Aucun véhicule dans le parc.</Vide>
          ) : (
            <div className="gs-tableau-boite">
              <table className="gs-tableau">
                <thead>
                  <tr>
                    <th>Véhicule</th><th className="gs-droite">Jours</th><th className="gs-droite">Km</th><th className="gs-droite">Litres</th>
                    <th className="gs-droite">Carburant</th><th className="gs-droite">Entretien</th><th className="gs-droite">Total</th><th className="gs-droite">Au km</th><th className="gs-droite">Pannes</th>
                  </tr>
                </thead>
                <tbody>
                  {donnees.vehicules.map((v) => (
                    <tr key={v.vehiculeId}>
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
                    <td>Total</td>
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
      titre={achat ? `Modifier le plein du ${dateFr(achat.faitLe)}` : 'Ajouter un plein'}
      aide="Chaque plein noté affine le coût au kilomètre du rapport mensuel."
      libelle={achat ? 'Enregistrer' : 'Ajouter le plein'}
      occupe={occupe}
      desactive={!s.vehiculeId || !(litres > 0) || !(francs > 0)}
      onFermer={onFermer}
      onEnvoyer={() => {
        const corps = { vehiculeId: s.vehiculeId, faitLe: s.faitLe, litres, cout: francs, kilometrage: s.kilometrage ? Number(s.kilometrage) : null };
        void agir(
          () => (achat ? g(`/carburant/${achat.id}`, { methode: 'PATCH', corps }) : g('/carburant', { corps })),
          achat ? 'Plein modifié.' : 'Plein enregistré.',
          onFini,
        );
      }}
    >
      <div className="gs-modale__deux">
        <label>
          Véhicule
          <select className="gs-champ" value={s.vehiculeId} onChange={(e) => maj('vehiculeId', e.target.value)} required autoFocus={!achat}>
            <option value="">Choisir…</option>
            {vehicules.filter((v) => v.statut !== 'HORS_SERVICE' || v.id === achat?.vehiculeId).map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}
          </select>
        </label>
        <label>
          Date
          <input className="gs-champ" type="date" value={s.faitLe} max={aujourdhui()} onChange={(e) => maj('faitLe', e.target.value)} required />
        </label>
        <ChampUnite libelle="Quantité" unite="L" decimal valeur={s.litres} onChange={(x) => maj('litres', x)} requis max={7} />
        <ChampUnite
          libelle="Compteur (facultatif)"
          unite="km"
          valeur={s.kilometrage}
          onChange={(x) => maj('kilometrage', x)}
          aide={vehicule?.kilometrage != null ? `Dernier relevé : ${nombre(vehicule.kilometrage)} km` : 'Met à jour le compteur du véhicule.'}
        />
      </div>
      <ChampMontant libelle="Montant payé" montant={s.cout} devise={s.devise} devises={devises} onMontant={(x) => maj('cout', x)} onDevise={(x) => maj('devise', x)} requis />
      <Apercu>
        {litres > 0 && francs > 0 ? (
          <>
            Prix du litre : <strong>{nombre(Math.round(francs / litres))} FC</strong>
            {d && d.code !== 'CDF' ? ` (${(lireNombre(s.cout) / litres).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${d.symbole})` : ''}
            {vehicule ? ` · ${vehicule.nom}` : ''}
          </>
        ) : (
          'Saisissez la quantité et le montant : le prix du litre s’affiche ici.'
        )}
      </Apercu>
    </ModaleFormulaire>
  );
}

function Achats({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<CarburantGestion>('/carburant', ctx);
  const { donnees: vehicules } = useCharge<VehiculeGestion[]>('/vehicules', ctx);
  const { occupe, agir } = useAction(ctx);
  const [edition, setEdition] = useState<Achat | 'nouveau' | null>(null);

  if (!donnees || !vehicules) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />;
  const { devise, achats } = donnees;

  return (
    <section className="gs-panneau gs-theme">
      <header className="gs-theme__tete gs-theme__tete--actions">
        <div>
          <h2>Achats de carburant</h2>
          <p className="gs-discret">Notez chaque plein : le rapport en déduit le coût au kilomètre de chaque véhicule.</p>
        </div>
        <BoutonAjout onClick={() => setEdition('nouveau')}>Ajouter un plein</BoutonAjout>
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
        <Vide icone="paiements">Aucun achat de carburant enregistré.</Vide>
      ) : (
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr><th>Date</th><th>Véhicule</th><th className="gs-droite">Litres</th><th className="gs-droite">Montant</th><th className="gs-droite">Prix du litre</th><th /></tr>
            </thead>
            <tbody>
              {achats.slice(0, 30).map((a) => (
                <tr key={a.id}>
                  <td>{dateFr(a.faitLe)}</td>
                  <td><strong>{a.vehicule}</strong>{a.kilometrage !== null ? <span className="gs-discret">{nombre(a.kilometrage)} km</span> : null}</td>
                  <td className="gs-droite">{nombre(a.litres)} L</td>
                  <td className="gs-droite gs-montant">{formaterMontant(a.cout, devise)}</td>
                  <td className="gs-droite">{formaterMontant(a.cout / a.litres, devise)}</td>
                  <td className="gs-droite">
                    <div className="gs-devise__actions">
                      <button className="gs-bouton gs-bouton--petit" onClick={() => setEdition(a)}>Modifier</button>
                      <Confirmer
                        libelle="Supprimer"
                        question="Supprimer cet achat ? Les coûts du rapport seront recalculés."
                        occupe={occupe}
                        onConfirme={() => void agir(() => g(`/carburant/${a.id}`, { methode: 'DELETE' }), 'Achat supprimé.', recharger)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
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
