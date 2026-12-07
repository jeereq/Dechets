'use client';

import { useEffect, useState } from 'react';
import { g, type IncidentGestion, type Page } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateHeureFr, POSTES, TYPE_INCIDENT } from './libelles';
import { Chargement, Etat, Pagination, TAILLE_PAGE, Vide } from './Petits';

function Carte({ i, ctx, onFini }: { i: IncidentGestion; ctx: ContexteGestion; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const [note, setNote] = useState('');
  const [remettre, setRemettre] = useState(true);
  const ouvert = i.statut === 'OUVERT';
  const peutRemettre = ouvert && i.vehicule !== null && ['EN_PANNE', 'EN_ENTRETIEN'].includes(i.vehicule.statut);

  return (
    <article className="gs-panneau gp-incident">
      <header className="gp-incident__tete">
        <div>
          <strong>{TYPE_INCIDENT[i.type]}</strong>
          {i.vehicule ? <span> · {i.vehicule.nom}</span> : null}
          {i.equipe ? <span className="gs-discret"> · {i.equipe.nom}</span> : null}
        </div>
        <Etat statut={i.statut} libelle={ouvert ? 'Ouvert' : 'Résolu'} />
      </header>
      <p className="gp-incident__texte">{i.description}</p>
      <p className="gs-discret">
        Signalé par {i.signalePar.nom} ({POSTES[i.signalePar.poste as keyof typeof POSTES] ?? i.signalePar.poste}), {dateHeureFr(i.creeLe)}
        {i.vehiculeBloque ? ' · véhicule mis en panne par ce signalement' : ''}
      </p>
      {!ouvert ? (
        <p className="gs-discret">
          Résolu {i.resoluLe ? dateHeureFr(i.resoluLe) : ''}{i.resoluPar ? ` par ${i.resoluPar.nom}` : ''}{i.noteResolution ? ` : ${i.noteResolution}` : ''}
        </p>
      ) : (
        <div className="gp-incident__pied">
          <input className="gs-champ" placeholder="Ce qui a été fait (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} aria-label="Note de résolution" />
          {peutRemettre ? (
            <label className="gs-interrupteur">
              <input type="checkbox" checked={remettre} onChange={(e) => setRemettre(e.target.checked)} />
              <span>Remettre {i.vehicule?.nom} en service</span>
            </label>
          ) : null}
          <button
            className="gs-bouton gs-bouton--plein"
            disabled={occupe}
            onClick={() => void agir(() => g(`/incidents/${i.id}/resoudre`, { corps: { note: note || undefined, remettreDisponible: peutRemettre && remettre } }), 'Problème marqué comme résolu.', onFini)}
          >
            Marquer résolu
          </button>
        </div>
      )}
    </article>
  );
}

export function OngletIncidents({ ctx }: { ctx: ContexteGestion }) {
  const [voir, setVoir] = useState<'OUVERT' | 'RESOLU'>('OUVERT');
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [voir]);
  const { donnees: pageIncidents, erreur, recharger } = useCharge<Page<IncidentGestion>>(`/incidents?statut=${voir}&page=${page}&taille=${TAILLE_PAGE}`, ctx);
  const donnees = pageIncidents?.elements;

  return (
    <>
      <div className="gp-actions">
        <button className={`gs-bouton${voir === 'OUVERT' ? ' gs-bouton--plein' : ''}`} onClick={() => setVoir('OUVERT')}>À traiter</button>
        <button className={`gs-bouton${voir === 'RESOLU' ? ' gs-bouton--plein' : ''}`} onClick={() => setVoir('RESOLU')}>Résolus</button>
      </div>
      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : donnees.length === 0 ? (
        <Vide>{voir === 'OUVERT' ? 'Aucun problème en cours. Les signalements du terrain arrivent ici.' : 'Rien de résolu pour l’instant.'}</Vide>
      ) : (
        <div className="gp-incidents">
          {donnees.map((i) => <Carte key={i.id} i={i} ctx={ctx} onFini={recharger} />)}
        </div>
      )}
      {pageIncidents && pageIncidents.total > TAILLE_PAGE ? <Pagination page={page} taille={TAILLE_PAGE} total={pageIncidents.total} onChange={setPage} /> : null}
    </>
  );
}
