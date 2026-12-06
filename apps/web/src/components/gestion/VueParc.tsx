'use client';

import { useEffect, useState } from 'react';
import { g, type EntretiensGestion, type IncidentGestion, type VehiculeGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, STATUT_VEHICULE, TYPE_VEHICULE } from './libelles';
import { BoutonAjout, Chargement, Chiffres, Confirmer, EnTete, Etat, ModaleFormulaire, Onglets, Vide } from './Petits';
import { OngletCouts } from './VueCouts';
import { OngletEntretien } from './VueEntretien';
import { OngletEquipements } from './VueEquipements';
import { OngletIncidents } from './VueIncidents';

type Saisie = {
  nom: string;
  plaque: string;
  type: 'CAMION' | 'TRICYCLE';
  capaciteSacs: string;
  kilometrage: string;
  statut: VehiculeGestion['statut'];
  assuranceLe: string;
  controleLe: string;
  note: string;
};

const VIDE: Saisie = { nom: '', plaque: '', type: 'TRICYCLE', capaciteSacs: '', kilometrage: '', statut: 'DISPONIBLE', assuranceLe: '', controleLe: '', note: '' };

const depuisVehicule = (v: VehiculeGestion): Saisie => ({
  nom: v.nom,
  plaque: v.plaque ?? '',
  type: v.type,
  capaciteSacs: v.capaciteSacs ? String(v.capaciteSacs) : '',
  kilometrage: v.kilometrage !== null ? String(v.kilometrage) : '',
  statut: v.statut,
  assuranceLe: v.assuranceLe ?? '',
  controleLe: v.controleLe ?? '',
  note: v.note ?? '',
});

const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);

/** Une échéance : rouge si dépassée, orange sous 30 jours. */
function Echeance({ libelle, date }: { libelle: string; date: string | null }) {
  if (!date) return <span className="gs-discret">{libelle} : —</span>;
  const jours = Math.round((Date.parse(date) - Date.parse(aujourdhui())) / 86400000);
  const ton = jours < 0 ? 'ko' : jours <= 30 ? 'attente' : 'neutre';
  return (
    <span className={ton === 'neutre' ? 'gs-discret' : `gp-echeance gp-echeance--${ton}`}>
      {libelle} : {dateFr(date)}
      {jours < 0 ? ' (expirée)' : jours <= 30 ? ` (dans ${jours} j)` : ''}
    </span>
  );
}

function Formulaire({ v, ctx, onFini }: { v: VehiculeGestion | null; ctx: ContexteGestion; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const [s, setS] = useState<Saisie>(v ? depuisVehicule(v) : VIDE);
  const maj = <K extends keyof Saisie>(k: K, valeur: Saisie[K]) => setS((x) => ({ ...x, [k]: valeur }));

  function envoyer() {
    const corps = {
      nom: s.nom,
      plaque: s.plaque || null,
      type: s.type,
      capaciteSacs: s.capaciteSacs ? Number(s.capaciteSacs) : null,
      kilometrage: s.kilometrage ? Number(s.kilometrage) : null,
      statut: s.statut,
      assuranceLe: s.assuranceLe || null,
      controleLe: s.controleLe || null,
      note: s.note || null,
    };
    void agir(
      () => (v ? g(`/vehicules/${v.id}`, { methode: 'PATCH', corps }) : g('/vehicules', { corps })),
      v ? `${s.nom} enregistré.` : `${s.nom} ajouté au parc.`,
      onFini,
    );
  }

  return (
    <ModaleFormulaire
      titre={v ? `Modifier ${v.nom}` : 'Ajouter un véhicule'}
      aide="Les dates d’assurance et de contrôle technique déclenchent une alerte 30 jours avant leur fin."
      large
      occupe={occupe}
      onFermer={onFini}
      onEnvoyer={envoyer}
    >
      <div className="gs-modale__deux">
        <label>
          Nom
          <input className="gs-champ" value={s.nom} onChange={(e) => maj('nom', e.target.value)} required minLength={2} maxLength={40} placeholder="Tricycle T-03" autoFocus />
        </label>
        <label>
          Plaque
          <input className="gs-champ" value={s.plaque} onChange={(e) => maj('plaque', e.target.value.toUpperCase())} maxLength={20} placeholder="1234 AB 01" />
        </label>
        <label>
          Type
          <select className="gs-champ" value={s.type} onChange={(e) => maj('type', e.target.value as Saisie['type'])}>
            <option value="TRICYCLE">Tricycle</option>
            <option value="CAMION">Camion</option>
          </select>
        </label>
        <label>
          Capacité (sacs)
          <input className="gs-champ" inputMode="numeric" value={s.capaciteSacs} onChange={(e) => maj('capaciteSacs', e.target.value.replace(/\D/g, ''))} maxLength={4} />
        </label>
        <label>
          Kilométrage (compteur)
          <input className="gs-champ" inputMode="numeric" value={s.kilometrage} onChange={(e) => maj('kilometrage', e.target.value.replace(/\D/g, ''))} maxLength={7} />
        </label>
        <label>
          État
          <select className="gs-champ" value={s.statut} onChange={(e) => maj('statut', e.target.value as Saisie['statut'])}>
            {Object.entries(STATUT_VEHICULE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label>
          Assurance valable jusqu’au
          <input className="gs-champ" type="date" value={s.assuranceLe} onChange={(e) => maj('assuranceLe', e.target.value)} />
        </label>
        <label>
          Contrôle technique valable jusqu’au
          <input className="gs-champ" type="date" value={s.controleLe} onChange={(e) => maj('controleLe', e.target.value)} />
        </label>
        <label>
          Note
          <input className="gs-champ" value={s.note} onChange={(e) => maj('note', e.target.value)} maxLength={300} placeholder="Ex. pneu arrière à surveiller" />
        </label>
      </div>
    </ModaleFormulaire>
  );
}

function OngletVehicules({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<VehiculeGestion[]>('/vehicules', ctx);
  const { occupe, agir } = useAction(ctx);
  const [edition, setEdition] = useState<VehiculeGestion | 'nouveau' | null>(null);
  const fermer = () => {
    setEdition(null);
    recharger();
  };

  return (
    <>
      <div className="gs-barre-outils">
        {donnees ? (
          <Chiffres
            elements={[
              { libelle: 'Véhicules', valeur: donnees.filter((v) => v.statut !== 'HORS_SERVICE').length },
              { libelle: 'Disponibles', valeur: donnees.filter((v) => v.statut === 'DISPONIBLE').length, ton: 'ok' },
              {
                libelle: 'En panne ou en entretien',
                valeur: donnees.filter((v) => v.statut === 'EN_PANNE' || v.statut === 'EN_ENTRETIEN').length,
                ton: donnees.some((v) => v.statut === 'EN_PANNE' || v.statut === 'EN_ENTRETIEN') ? 'attention' : undefined,
              },
            ]}
          />
        ) : <span />}
        <BoutonAjout onClick={() => setEdition('nouveau')}>Ajouter un véhicule</BoutonAjout>
      </div>

      {edition ? <Formulaire key={edition === 'nouveau' ? 'nouveau' : edition.id} v={edition === 'nouveau' ? null : edition} ctx={ctx} onFini={fermer} /> : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.length === 0 ? (
        <Vide icone="parc">Aucun véhicule pour l’instant. Ajoutez le premier avec le bouton ci-dessus.</Vide>
      ) : (
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>Véhicule</th>
                <th>Type</th>
                <th>État</th>
                <th>Aujourd’hui</th>
                <th>Échéances</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {donnees.map((v) => (
                <tr key={v.id} className={v.statut === 'HORS_SERVICE' ? 'gs-inactif' : ''}>
                  <td>
                    <strong style={{ whiteSpace: 'nowrap' }}>{v.nom}</strong>
                    <span className="gs-discret">
                      {[v.plaque, v.capaciteSacs ? `${v.capaciteSacs} sacs` : null, v.kilometrage !== null ? `${v.kilometrage.toLocaleString('fr-FR')} km` : null].filter(Boolean).join(' · ') || '—'}
                    </span>
                    {v.note ? <span className="gs-discret">{v.note}</span> : null}
                  </td>
                  <td>{TYPE_VEHICULE[v.type]}</td>
                  <td>
                    <select
                      className="gs-champ gs-champ--discret"
                      value={v.statut}
                      disabled={occupe}
                      aria-label={`État de ${v.nom}`}
                      onChange={(e) => void agir(() => g(`/vehicules/${v.id}`, { methode: 'PATCH', corps: { statut: e.target.value } }), `${v.nom} : ${STATUT_VEHICULE[e.target.value]!.toLowerCase()}.`, recharger)}
                    >
                      {Object.entries(STATUT_VEHICULE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </td>
                  <td>{v.equipeAujourdhui ? <Etat statut="PLANIFIEE" libelle={v.equipeAujourdhui} /> : <span className="gs-discret">Libre</span>}</td>
                  <td>
                    <Echeance libelle="Assurance" date={v.assuranceLe} />
                    <Echeance libelle="Contrôle" date={v.controleLe} />
                  </td>
                  <td className="gs-droite">
                    <div className="gs-devise__actions">
                      <button className="gs-bouton" onClick={() => setEdition(v)}>Modifier</button>
                      {v.nbAffectations === 0 ? (
                        <Confirmer
                          libelle="Supprimer"
                          question={`Supprimer ${v.nom} du parc ?`}
                          occupe={occupe}
                          onConfirme={() => void agir(() => g(`/vehicules/${v.id}`, { methode: 'DELETE' }), `${v.nom} supprimé.`, recharger)}
                        />
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

type OngletParc = 'vehicules' | 'incidents' | 'entretien' | 'couts' | 'equipements';
const ONGLETS_PARC: OngletParc[] = ['vehicules', 'incidents', 'entretien', 'couts', 'equipements'];

export function VueParc({ ctx }: { ctx: ContexteGestion }) {
  const [onglet, setOnglet] = useState<OngletParc>((ctx.filtre?.valeur as OngletParc) ?? 'vehicules');
  const { donnees: ouverts } = useCharge<IncidentGestion[]>('/incidents?statut=OUVERT', ctx);
  const { donnees: entretiens } = useCharge<EntretiensGestion>('/entretiens', ctx);
  useEffect(() => {
    if (ctx.filtre && (ONGLETS_PARC as string[]).includes(ctx.filtre.valeur)) setOnglet(ctx.filtre.valeur as OngletParc);
  }, [ctx.filtre]);

  return (
    <>
      <EnTete
        titre="Parc et équipements"
        aide="Les camions et tricycles de BENIME, les problèmes signalés depuis le terrain, leur entretien et leurs coûts, et les équipements remis à chaque personne. Le planning du jour ne propose que les véhicules disponibles."
      />
      <Onglets
        etiquette="Parc"
        actif={onglet}
        onChange={setOnglet}
        onglets={[
          { id: 'vehicules', libelle: 'Véhicules' },
          { id: 'incidents', libelle: 'Problèmes signalés', compte: ouverts?.length ?? 0 },
          { id: 'entretien', libelle: 'Entretien', compte: entretiens?.echeances.length ?? 0 },
          { id: 'couts', libelle: 'Carburant et coûts' },
          { id: 'equipements', libelle: 'Équipements' },
        ]}
      />
      {onglet === 'vehicules' ? <OngletVehicules ctx={ctx} /> : null}
      {onglet === 'incidents' ? <OngletIncidents ctx={ctx} /> : null}
      {onglet === 'entretien' ? <OngletEntretien ctx={ctx} /> : null}
      {onglet === 'couts' ? <OngletCouts ctx={ctx} /> : null}
      {onglet === 'equipements' ? <OngletEquipements ctx={ctx} /> : null}
    </>
  );
}
