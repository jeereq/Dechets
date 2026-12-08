'use client';

import { useEffect, useState } from 'react';
import { type EntretiensGestion, type IncidentGestion, type Page, type VehiculeGestion, g } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, STATUT_VEHICULE, TYPE_ENTRETIEN, TYPE_INCIDENT, TYPE_VEHICULE } from './libelles';
import { cliquable, Lignes, SectionDetail, Tiroir } from './Fiche';
import { formaterPrix } from '@/lib/format';
import { ChampUnite, ChoixCartes, dansMois, Raccourcis, Section } from './ChampsFormulaire';
import { BoutonAjout, Chargement, Chiffres, Confirmer, EnTete, Etat, ModaleFormulaire, Onglets, Vide, usePageLocale } from './Petits';
import { OngletCouts } from './VueCouts';
import { OngletEntretien } from './VueEntretien';
import { OngletEquipements } from './VueEquipements';
import { OngletIncidents } from './VueIncidents';
import { localeDates, trad, tradf } from '@/lib/i18n-gestion';

type Saisie = {
  nom: string;
  plaque: string;
  type: 'CAMION' | 'TRICYCLE';
  capaciteTonnes: string;
  kilometrage: string;
  statut: VehiculeGestion['statut'];
  assuranceLe: string;
  controleLe: string;
  note: string;
};

const VIDE: Saisie = { nom: '', plaque: '', type: 'TRICYCLE', capaciteTonnes: '', kilometrage: '', statut: 'DISPONIBLE', assuranceLe: '', controleLe: '', note: '' };

const depuisVehicule = (v: VehiculeGestion): Saisie => ({
  nom: v.nom,
  plaque: v.plaque ?? '',
  type: v.type,
  capaciteTonnes: v.capaciteTonnes ? String(v.capaciteTonnes).replace('.', ',') : '',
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
      {jours < 0 ? trad(' (expirée)') : jours <= 30 ? tradf(' (dans {0} j)', jours) : ''}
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
      capaciteTonnes: s.capaciteTonnes ? Number(s.capaciteTonnes.replace(',', '.')) : null,
      kilometrage: s.kilometrage ? Number(s.kilometrage) : null,
      statut: s.statut,
      assuranceLe: s.assuranceLe || null,
      controleLe: s.controleLe || null,
      note: s.note || null,
    };
    void agir(
      () => (v ? g(`/vehicules/${v.id}`, { methode: 'PATCH', corps }) : g('/vehicules', { corps })),
      v ? tradf('{0} enregistré.', s.nom) : tradf('{0} ajouté au parc.', s.nom),
      onFini,
    );
  }

  return (
    <ModaleFormulaire
      titre={v ? tradf('Modifier {0}', v.nom) : trad('Ajouter un véhicule')}
      aide={v ? trad('Les changements s’appliquent au planning à partir d’aujourd’hui.') : trad('Il pourra être attribué à une équipe dans le planning du jour dès qu’il est disponible.')}
      libelle={v ? trad('Enregistrer') : trad('Ajouter au parc')}
      large
      occupe={occupe}
      onFermer={onFini}
      onEnvoyer={envoyer}
    >
      <Section titre={trad('Le véhicule')}>
        <ChoixCartes
          legende={trad('Type')}
          valeur={s.type}
          onChange={(t) => maj('type', t)}
          colonnes={2}
          options={[
            { id: 'TRICYCLE', titre: trad('Tricycle'), detail: trad('Ruelles et avenues étroites, petits volumes') },
            { id: 'CAMION', titre: trad('Camion'), detail: trad('Gros volumes et transport vers la décharge') },
          ]}
        />
        <div className="gs-modale__deux">
          <label>
            {trad('Nom')}
            <input className="gs-champ" value={s.nom} onChange={(e) => maj('nom', e.target.value)} required minLength={2} maxLength={40} placeholder={s.type === 'CAMION' ? trad('Camion C-02') : trad('Tricycle T-03')} autoFocus />
          </label>
          <label>
            {trad('Plaque')}
            <input className="gs-champ" value={s.plaque} onChange={(e) => maj('plaque', e.target.value.toUpperCase())} maxLength={20} placeholder="1234 AB 01" />
          </label>
          <ChampUnite libelle={trad('Capacité')} unite="t" decimal valeur={s.capaciteTonnes} onChange={(x) => maj('capaciteTonnes', x)} max={5} placeholder={s.type === 'CAMION' ? '10' : '0,5'} />
          <ChampUnite
            libelle={trad('Compteur')}
            unite="km"
            valeur={s.kilometrage}
            onChange={(x) => maj('kilometrage', x)}
            aide={v?.kilometrage != null ? tradf('Dernier relevé : {0} km. Il ne recule jamais.', v.kilometrage.toLocaleString(localeDates())) : trad('Mis à jour ensuite par les départs et retours des chauffeurs.')}
          />
        </div>
      </Section>

      <Section titre={trad('État')}>
        <ChoixCartes
          legende={trad('Disponibilité')}
          valeur={s.statut}
          onChange={(x) => maj('statut', x)}
          colonnes={4}
          options={[
            { id: 'DISPONIBLE', titre: STATUT_VEHICULE.DISPONIBLE!, detail: trad('Peut partir en évacuation') },
            { id: 'EN_ENTRETIEN', titre: STATUT_VEHICULE.EN_ENTRETIEN!, detail: trad('Au garage') },
            { id: 'EN_PANNE', titre: STATUT_VEHICULE.EN_PANNE!, detail: trad('Ne peut plus rouler') },
            { id: 'HORS_SERVICE', titre: STATUT_VEHICULE.HORS_SERVICE!, detail: trad('Retiré du parc') },
          ]}
        />
        <label>
          {trad('Note')}
          <input className="gs-champ" value={s.note} onChange={(e) => maj('note', e.target.value)} maxLength={300} placeholder={trad('Ex. pneu arrière à surveiller')} />
        </label>
      </Section>

      <Section titre={trad('Papiers')} aide={trad('Une alerte apparaît 30 jours avant la fin, ici et sur le tableau de bord.')}>
        <div className="gs-modale__deux">
          <div className="gs-montant-champ">
            <label htmlFor="assurance">{trad('Assurance valable jusqu’au')}</label>
            <input id="assurance" className="gs-champ" type="date" value={s.assuranceLe} onChange={(e) => maj('assuranceLe', e.target.value)} />
            <Raccourcis options={[{ libelle: trad('dans 6 mois'), onClick: () => maj('assuranceLe', dansMois(6)) }, { libelle: trad('dans 1 an'), onClick: () => maj('assuranceLe', dansMois(12)) }]} />
          </div>
          <div className="gs-montant-champ">
            <label htmlFor="controle">{trad('Contrôle technique valable jusqu’au')}</label>
            <input id="controle" className="gs-champ" type="date" value={s.controleLe} onChange={(e) => maj('controleLe', e.target.value)} />
            <Raccourcis options={[{ libelle: trad('dans 6 mois'), onClick: () => maj('controleLe', dansMois(6)) }, { libelle: trad('dans 1 an'), onClick: () => maj('controleLe', dansMois(12)) }]} />
          </div>
        </div>
      </Section>
    </ModaleFormulaire>
  );
}

function OngletVehicules({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<VehiculeGestion[]>('/vehicules', ctx);
  const { visibles, barre } = usePageLocale(donnees);
  const { occupe, agir } = useAction(ctx);
  const [edition, setEdition] = useState<VehiculeGestion | 'nouveau' | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const vue = detail ? donnees?.find((v) => v.id === detail) : undefined;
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
              { libelle: trad('Véhicules'), valeur: donnees.filter((v) => v.statut !== 'HORS_SERVICE').length },
              { libelle: trad('Disponibles'), valeur: donnees.filter((v) => v.statut === 'DISPONIBLE').length, ton: 'ok' },
              {
                libelle: trad('En panne ou en entretien'),
                valeur: donnees.filter((v) => v.statut === 'EN_PANNE' || v.statut === 'EN_ENTRETIEN').length,
                ton: donnees.some((v) => v.statut === 'EN_PANNE' || v.statut === 'EN_ENTRETIEN') ? 'attention' : undefined,
              },
            ]}
          />
        ) : <span />}
        <BoutonAjout onClick={() => setEdition('nouveau')}>{trad('Ajouter un véhicule')}</BoutonAjout>
      </div>

      {edition ? <Formulaire key={edition === 'nouveau' ? 'nouveau' : edition.id} v={edition === 'nouveau' ? null : edition} ctx={ctx} onFini={fermer} /> : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.length === 0 ? (
        <Vide icone="parc">{trad('Aucun véhicule pour l’instant. Ajoutez le premier avec le bouton ci-dessus.')}</Vide>
      ) : (
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>{trad('Véhicule')}</th>
                <th>{trad('Type')}</th>
                <th>{trad('État')}</th>
                <th>{trad('Aujourd’hui')}</th>
                <th>{trad('Échéances')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visibles.map((v) => (
                <tr key={v.id} className={`gs-cliquable${v.statut === 'HORS_SERVICE' ? ' gs-inactif' : ''}`} {...cliquable(() => setDetail(v.id), tradf('Voir le détail de {0}', v.nom))}>
                  <td>
                    <strong style={{ whiteSpace: 'nowrap' }}>{v.nom}</strong>
                    <span className="gs-discret">
                      {[v.plaque, v.capaciteTonnes ? `${v.capaciteTonnes.toLocaleString(localeDates())} t` : null, v.kilometrage !== null ? `${v.kilometrage.toLocaleString(localeDates())} km` : null].filter(Boolean).join(' · ') || '—'}
                    </span>
                    {v.note ? <span className="gs-discret">{v.note}</span> : null}
                  </td>
                  <td>{TYPE_VEHICULE[v.type]}</td>
                  <td>
                    <select
                      className="gs-champ gs-champ--discret"
                      value={v.statut}
                      disabled={occupe}
                      aria-label={tradf('État de {0}', v.nom)}
                      onChange={(e) => void agir(() => g(`/vehicules/${v.id}`, { methode: 'PATCH', corps: { statut: e.target.value } }), `${v.nom} : ${STATUT_VEHICULE[e.target.value]!.toLowerCase()}.`, recharger)}
                    >
                      {Object.entries(STATUT_VEHICULE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  </td>
                  <td>{v.equipeAujourdhui ? <Etat statut="PLANIFIEE" libelle={v.equipeAujourdhui} /> : <span className="gs-discret">{trad('Libre')}</span>}</td>
                  <td>
                    <Echeance libelle={trad('Assurance')} date={v.assuranceLe} />
                    <Echeance libelle={trad('Contrôle')} date={v.controleLe} />
                  </td>
                  <td className="gs-droite">
                    <div className="gs-devise__actions">
                      <button className="gs-bouton" onClick={() => setEdition(v)}>{trad('Modifier')}</button>
                      {v.nbAffectations === 0 ? (
                        <Confirmer
                          libelle={trad('Supprimer')}
                          question={tradf('Supprimer {0} du parc ?', v.nom)}
                          occupe={occupe}
                          onConfirme={() => void agir(() => g(`/vehicules/${v.id}`, { methode: 'DELETE' }), tradf('{0} supprimé.', v.nom), recharger)}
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
      {barre}
      {vue ? (
        <DetailVehicule
          v={vue}
          ctx={ctx}
          onFermer={() => setDetail(null)}
          onModifier={() => {
            setDetail(null);
            setEdition(vue);
          }}
        />
      ) : null}
    </>
  );
}

interface HistoriqueVehicule {
  sorties: Array<{ date: string; equipe: string; kmDepart: number | null; kmRetour: number | null; parti: boolean; rentre: boolean; remarque: string | null }>;
  pleins: Array<{ id: string; date: string; litres: number; cout: number; kilometrage: number | null }>;
  entretiens: Array<{ id: string; date: string; type: string; cout: number; kilometrage: number | null; note: string | null; prochaineDate: string | null; prochainKm: number | null }>;
  incidents: Array<{ id: string; type: string; description: string; statut: string; creeLe: string; signalePar: string }>;
}

/** Le détail d'un véhicule : sa fiche, puis ses dernières sorties, pleins, entretiens et problèmes signalés. */
function DetailVehicule({ v, ctx, onFermer, onModifier }: { v: VehiculeGestion; ctx: ContexteGestion; onFermer: () => void; onModifier: () => void }) {
  const { donnees: h, erreur, recharger } = useCharge<HistoriqueVehicule>(`/vehicules/${v.id}`, ctx);
  const nb = (n: number) => n.toLocaleString(localeDates());
  return (
    <Tiroir
      etiquette={trad('Détail du véhicule')}
      titre={v.nom}
      sousTitre={[TYPE_VEHICULE[v.type], v.plaque].filter(Boolean).join(' · ')}
      etat={<Etat statut={v.statut} libelle={STATUT_VEHICULE[v.statut] ?? v.statut} />}
      onFermer={onFermer}
      actions={<button type="button" className="gs-bouton gs-bouton--plein" onClick={onModifier}>{trad('Modifier')}</button>}
    >
      <Lignes
        lignes={[
          [trad('Capacité'), v.capaciteTonnes ? `${v.capaciteTonnes.toLocaleString(localeDates())} t` : null],
          [trad('Compteur'), v.kilometrage !== null ? `${nb(v.kilometrage)} km` : null],
          [trad('Aujourd’hui'), v.equipeAujourdhui ?? trad('Libre')],
          [trad('Assurance valable jusqu’au'), v.assuranceLe ? dateFr(v.assuranceLe) : trad('Non renseignée')],
          [trad('Contrôle technique valable jusqu’au'), v.controleLe ? dateFr(v.controleLe) : trad('Non renseigné')],
          [trad('Sorties planifiées'), nb(v.nbAffectations)],
          [trad('Note'), v.note],
        ]}
      />
      {!h ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : (
        <>
          <SectionDetail
            titre={trad('Dernières sorties')}
            vide={trad('Aucune sortie pour l’instant.')}
            elements={h.sorties.map((s) => (
              <>
                <strong>{dateFr(s.date)}</strong> · {s.equipe}
                <span className="gs-discret">
                  {s.kmDepart !== null && s.kmRetour !== null
                    ? tradf('{0} km parcourus', nb(s.kmRetour - s.kmDepart))
                    : s.rentre ? trad('Rentré') : s.parti ? trad('Parti, pas encore rentré') : trad('Pas encore parti')}
                  {s.remarque ? ` · ${s.remarque}` : ''}
                </span>
              </>
            ))}
          />
          <SectionDetail
            titre={trad('Problèmes signalés')}
            vide={trad('Aucun problème signalé.')}
            elements={h.incidents.map((i) => (
              <>
                <strong>{TYPE_INCIDENT[i.type] ?? i.type}</strong> · {dateFr(i.creeLe)} · <Etat statut={i.statut} libelle={i.statut === 'OUVERT' ? trad('Ouvert') : trad('Résolu')} />
                <span className="gs-discret">{i.description} · {tradf('signalé par {0}', i.signalePar)}</span>
              </>
            ))}
          />
          <SectionDetail
            titre={trad('Entretiens')}
            vide={trad('Aucun entretien enregistré.')}
            elements={h.entretiens.map((e) => (
              <>
                <strong>{TYPE_ENTRETIEN[e.type] ?? e.type}</strong> · {dateFr(e.date)} · {formaterPrix(e.cout)}
                <span className="gs-discret">
                  {[e.kilometrage !== null ? `${nb(e.kilometrage)} km` : null, e.note, e.prochaineDate ? tradf('prochain le {0}', dateFr(e.prochaineDate)) : null].filter(Boolean).join(' · ')}
                </span>
              </>
            ))}
          />
          <SectionDetail
            titre={trad('Pleins de carburant')}
            vide={trad('Aucun plein enregistré.')}
            elements={h.pleins.map((c) => (
              <>
                <strong>{dateFr(c.date)}</strong> · {tradf('{0} L', c.litres.toLocaleString(localeDates()))} · {formaterPrix(c.cout)}
                {c.kilometrage !== null ? <span className="gs-discret">{nb(c.kilometrage)} km</span> : null}
              </>
            ))}
          />
        </>
      )}
    </Tiroir>
  );
}

type OngletParc = 'vehicules' | 'incidents' | 'entretien' | 'couts' | 'equipements';
const ONGLETS_PARC: OngletParc[] = ['vehicules', 'incidents', 'entretien', 'couts', 'equipements'];

export function VueParc({ ctx }: { ctx: ContexteGestion }) {
  const [onglet, setOnglet] = useState<OngletParc>((ctx.filtre?.valeur as OngletParc) ?? 'vehicules');
  const { donnees: ouverts } = useCharge<Page<IncidentGestion>>('/incidents?statut=OUVERT&taille=1', ctx);
  const { donnees: entretiens } = useCharge<EntretiensGestion>('/entretiens?taille=1', ctx);
  useEffect(() => {
    if (ctx.filtre && (ONGLETS_PARC as string[]).includes(ctx.filtre.valeur)) setOnglet(ctx.filtre.valeur as OngletParc);
  }, [ctx.filtre]);

  return (
    <>
      <EnTete
        titre={trad('Parc et équipements')}
        aide={trad('Les camions et tricycles de BENIME, les problèmes signalés depuis le terrain, leur entretien et leurs coûts, et les équipements remis à chaque personne. Le planning du jour ne propose que les véhicules disponibles.')}
      />
      <Onglets
        etiquette={trad('Parc')}
        actif={onglet}
        onChange={setOnglet}
        onglets={[
          { id: 'vehicules', libelle: trad('Véhicules') },
          { id: 'incidents', libelle: trad('Problèmes signalés'), compte: ouverts?.total ?? 0 },
          { id: 'entretien', libelle: trad('Entretien'), compte: entretiens?.echeances.length ?? 0 },
          { id: 'couts', libelle: trad('Carburant et coûts') },
          { id: 'equipements', libelle: trad('Équipements') },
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
