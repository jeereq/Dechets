'use client';

import { useEffect, useState } from 'react';
import { formaterMontant } from '@/lib/format';
import { g, type DeviseAffichee, type EcheanceParc, type EntretiensGestion, type VehiculeGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, TYPE_ENTRETIEN } from './libelles';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, Vide } from './Petits';

/** Un montant saisi dans la devise par défaut, converti en francs pour l'API. */
export const enFrancs = (saisie: string, devise: DeviseAffichee) => {
  const n = Number(saisie.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * devise.taux) : 0;
};

const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);

function APrevoir({ echeances }: { echeances: EcheanceParc[] }) {
  return (
    <section className="gs-panneau gs-theme" aria-label="Échéances à prévoir">
      <header className="gs-theme__tete">
        <h2>À prévoir</h2>
        <p className="gs-discret">Entretiens bientôt dus ou en retard, assurance et contrôle technique.</p>
      </header>
      {echeances.length === 0 ? (
        <p className="gp-tout-va">Rien à prévoir : tout le parc est à jour.</p>
      ) : (
        <ul className="gp-a-prevoir">
          {echeances.map((e, i) => (
            <li key={`${e.vehiculeId}-${e.source}-${e.type}-${i}`} className={`gp-a-prevoir__ligne gp-a-prevoir__ligne--${e.niveau}`}>
              <span className="gp-a-prevoir__etat">{e.niveau === 'echu' ? 'En retard' : 'Bientôt'}</span>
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

function Formulaire({ devise, vehicules, ctx, onFermer, onFini }: { devise: DeviseAffichee; vehicules: VehiculeGestion[]; ctx: ContexteGestion; onFermer: () => void; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const actifs = vehicules.filter((v) => v.statut !== 'HORS_SERVICE');
  const [s, setS] = useState({ vehiculeId: '', type: 'VIDANGE', faitLe: aujourdhui(), kilometrage: '', cout: '', prochainKm: '', prochaineDate: '', note: '' });
  const maj = (k: keyof typeof s, v: string) => setS((x) => ({ ...x, [k]: v }));

  // Le compteur actuel du véhicule sert de point de départ.
  useEffect(() => {
    const v = vehicules.find((x) => x.id === s.vehiculeId);
    setS((x) => ({ ...x, kilometrage: v?.kilometrage != null ? String(v.kilometrage) : '' }));
  }, [s.vehiculeId, vehicules]);

  function envoyer() {
    void agir(
      () =>
        g('/entretiens', {
          corps: {
            vehiculeId: s.vehiculeId,
            type: s.type,
            faitLe: s.faitLe,
            kilometrage: s.kilometrage ? Number(s.kilometrage) : null,
            cout: enFrancs(s.cout, devise),
            prochainKm: s.prochainKm ? Number(s.prochainKm) : null,
            prochaineDate: s.prochaineDate || null,
            note: s.note || null,
          },
        }),
      'Entretien enregistré.',
      onFini,
    );
  }

  return (
    <ModaleFormulaire
      titre="Enregistrer un entretien"
      aide="Indiquez aussi la prochaine échéance : le tableau de bord vous préviendra à temps."
      large
      occupe={occupe}
      desactive={!s.vehiculeId}
      onFermer={onFermer}
      onEnvoyer={envoyer}
    >
      <div className="gs-modale__deux">
        <label>
          Véhicule
          <select className="gs-champ" value={s.vehiculeId} onChange={(e) => maj('vehiculeId', e.target.value)} required autoFocus>
            <option value="">Choisir…</option>
            {actifs.map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}
          </select>
        </label>
        <label>
          Sorte
          <select className="gs-champ" value={s.type} onChange={(e) => maj('type', e.target.value)}>
            {Object.entries(TYPE_ENTRETIEN).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label>
          Fait le
          <input className="gs-champ" type="date" value={s.faitLe} max={aujourdhui()} onChange={(e) => maj('faitLe', e.target.value)} required />
        </label>
        <label>
          Compteur (km)
          <input className="gs-champ" inputMode="numeric" value={s.kilometrage} onChange={(e) => maj('kilometrage', e.target.value.replace(/\D/g, ''))} maxLength={7} />
        </label>
        <label>
          Coût ({devise.symbole})
          <input className="gs-champ" inputMode="decimal" value={s.cout} onChange={(e) => maj('cout', e.target.value.replace(/[^\d.,]/g, ''))} maxLength={12} placeholder="0" />
        </label>
        <label>
          Prochain entretien à (km)
          <input className="gs-champ" inputMode="numeric" value={s.prochainKm} onChange={(e) => maj('prochainKm', e.target.value.replace(/\D/g, ''))} maxLength={7} />
        </label>
        <label>
          …ou à la date
          <input className="gs-champ" type="date" value={s.prochaineDate} min={s.faitLe} onChange={(e) => maj('prochaineDate', e.target.value)} />
        </label>
        <label>
          Note
          <input className="gs-champ" value={s.note} onChange={(e) => maj('note', e.target.value)} maxLength={300} placeholder="Ex. huile 15W40, garage Kimbanseke" />
        </label>
      </div>
    </ModaleFormulaire>
  );
}

/** Entretien préventif : ce qui est à prévoir, puis l'historique des entretiens et réparations. */
export function OngletEntretien({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<EntretiensGestion>('/entretiens', ctx);
  const { donnees: vehicules } = useCharge<VehiculeGestion[]>('/vehicules', ctx);
  const { occupe, agir } = useAction(ctx);
  const [ajout, setAjout] = useState(false);

  if (!donnees || !vehicules) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />;
  const { devise, echeances, entretiens } = donnees;

  return (
    <>
      <APrevoir echeances={echeances} />
      {ajout ? (
        <Formulaire
          devise={devise}
          vehicules={vehicules}
          ctx={ctx}
          onFermer={() => setAjout(false)}
          onFini={() => {
            setAjout(false);
            recharger();
          }}
        />
      ) : null}
      <section className="gs-panneau gs-theme">
        <header className="gs-theme__tete gs-theme__tete--actions">
          <h2>Historique</h2>
          <BoutonAjout onClick={() => setAjout(true)}>Enregistrer un entretien</BoutonAjout>
        </header>
        {entretiens.length === 0 ? (
          <Vide icone="parc">Aucun entretien enregistré pour l’instant.</Vide>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr><th>Date</th><th>Véhicule</th><th>Sorte</th><th className="gs-droite">Coût</th><th>Prochaine échéance</th><th /></tr>
              </thead>
              <tbody>
                {entretiens.map((e) => (
                  <tr key={e.id}>
                    <td>{dateFr(e.faitLe)}</td>
                    <td>
                      <strong>{e.vehicule}</strong>
                      <span className="gs-discret">{[e.kilometrage !== null ? `${e.kilometrage.toLocaleString('fr-FR')} km` : null, e.note].filter(Boolean).join(' · ')}</span>
                    </td>
                    <td>{TYPE_ENTRETIEN[e.type]}</td>
                    <td className="gs-droite">{formaterMontant(e.cout, devise)}</td>
                    <td>
                      {e.prochainKm !== null || e.prochaineDate ? (
                        [e.prochainKm !== null ? `à ${e.prochainKm.toLocaleString('fr-FR')} km` : null, e.prochaineDate ? `le ${dateFr(e.prochaineDate)}` : null].filter(Boolean).join(' ou ')
                      ) : (
                        <span className="gs-discret">—</span>
                      )}
                    </td>
                    <td className="gs-droite">
                      <Confirmer
                        libelle="Supprimer"
                        question="Supprimer cet entretien ? Les coûts du rapport seront recalculés."
                        occupe={occupe}
                        onConfirme={() => void agir(() => g(`/entretiens/${e.id}`, { methode: 'DELETE' }), 'Entretien supprimé.', recharger)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
