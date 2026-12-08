'use client';

import { useEffect, useState } from 'react';
import { g, type IncidentGestion, type Page } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateHeureFr, POSTES, STATUT_VEHICULE, TYPE_INCIDENT } from './libelles';
import { BoutonDetail, cliquable, Lignes, Tiroir } from './Fiche';
import { Chargement, Etat, Onglets, Pagination, TAILLE_PAGE, Vide } from './Petits';
import { trad } from '@/lib/i18n-gestion';

function Carte({ i, ctx, onFini, onDetail }: { i: IncidentGestion; ctx: ContexteGestion; onFini: () => void; onDetail: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const [note, setNote] = useState('');
  const [remettre, setRemettre] = useState(true);
  const ouvert = i.statut === 'OUVERT';
  const peutRemettre = ouvert && i.vehicule !== null && ['EN_PANNE', 'EN_ENTRETIEN'].includes(i.vehicule.statut);

  return (
    <article className="gs-panneau gp-incident gs-cliquable" {...cliquable(onDetail, trad('Voir le détail du problème'))}>
      <header className="gp-incident__tete">
        <div>
          <strong>{TYPE_INCIDENT[i.type]}</strong>
          {i.vehicule ? <span> · {i.vehicule.nom}</span> : null}
          {i.equipe ? <span className="gs-discret"> · {i.equipe.nom}</span> : null}
        </div>
        <Etat statut={i.statut} libelle={ouvert ? trad('Ouvert') : trad('Résolu')} />
      </header>
      <p className="gp-incident__texte">{i.description}</p>
      <p className="gs-discret">
        {trad('Signalé par')}{' '}{i.signalePar.nom} ({POSTES[i.signalePar.poste as keyof typeof POSTES] ?? i.signalePar.poste}), {dateHeureFr(i.creeLe)}
        {i.vehiculeBloque ? trad(' · véhicule mis en panne par ce signalement') : ''}
      </p>
      <BoutonDetail onClick={onDetail} />
      {!ouvert ? (
        <p className="gs-discret">
          {trad('Résolu')}{' '}{i.resoluLe ? dateHeureFr(i.resoluLe) : ''}{i.resoluPar ? ` par ${i.resoluPar.nom}` : ''}{i.noteResolution ? ` : ${i.noteResolution}` : ''}
        </p>
      ) : (
        <div className="gp-incident__pied">
          <input className="gs-champ" placeholder={trad('Ce qui a été fait (facultatif)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} aria-label={trad('Note de résolution')} />
          {peutRemettre ? (
            <label className="gs-interrupteur">
              <input type="checkbox" checked={remettre} onChange={(e) => setRemettre(e.target.checked)} />
              <span>{trad('Remettre')}{' '}{i.vehicule?.nom} {trad('en service')}</span>
            </label>
          ) : null}
          <button
            className="gs-bouton gs-bouton--plein"
            disabled={occupe}
            onClick={() => void agir(() => g(`/incidents/${i.id}/resoudre`, { corps: { note: note || undefined, remettreDisponible: peutRemettre && remettre } }), trad('Problème marqué comme résolu.'), onFini)}
          >
            {trad('Marquer résolu')}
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
  const [detail, setDetail] = useState<string | null>(null);
  const vue = detail ? donnees?.find((i) => i.id === detail) : undefined;

  return (
    <>
      <Onglets
        etiquette={trad('État des problèmes')}
        actif={voir}
        onChange={setVoir}
        onglets={[
          { id: 'OUVERT', libelle: trad('À traiter'), compte: voir === 'OUVERT' ? pageIncidents?.total : undefined },
          { id: 'RESOLU', libelle: trad('Résolus') },
        ]}
      />
      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : donnees.length === 0 ? (
        <Vide>{voir === 'OUVERT' ? trad('Aucun problème en cours. Les signalements du terrain arrivent ici.') : trad('Rien de résolu pour l’instant.')}</Vide>
      ) : (
        <div className="gp-incidents">
          {donnees.map((i) => <Carte key={i.id} i={i} ctx={ctx} onFini={recharger} onDetail={() => setDetail(i.id)} />)}
        </div>
      )}
      {vue ? (
        <Tiroir
          etiquette={trad('Détail du problème')}
          titre={TYPE_INCIDENT[vue.type] ?? vue.type}
          sousTitre={dateHeureFr(vue.creeLe)}
          etat={<Etat statut={vue.statut} libelle={vue.statut === 'OUVERT' ? trad('Ouvert') : trad('Résolu')} />}
          onFermer={() => setDetail(null)}
        >
          <p className="gp-incident__texte">{vue.description}</p>
          <Lignes
            lignes={[
              [trad('Véhicule'), vue.vehicule ? `${vue.vehicule.nom} · ${STATUT_VEHICULE[vue.vehicule.statut] ?? vue.vehicule.statut}` : null],
              [trad('Équipe'), vue.equipe?.nom ?? null],
              [trad('Signalé par'), `${vue.signalePar.nom} (${POSTES[vue.signalePar.poste as keyof typeof POSTES] ?? vue.signalePar.poste})`],
              [trad('Signalé le'), dateHeureFr(vue.creeLe)],
              [trad('Véhicule mis en panne'), vue.vehiculeBloque ? trad('Oui, par ce signalement') : trad('Non')],
              [trad('Résolu le'), vue.resoluLe ? dateHeureFr(vue.resoluLe) : null],
              [trad('Résolu par'), vue.resoluPar?.nom ?? null],
              [trad('Ce qui a été fait'), vue.noteResolution],
            ]}
          />
          {vue.statut === 'OUVERT' ? <p className="gs-discret">{trad('Pour le clore, utilisez « Marquer résolu » sur sa carte.')}</p> : null}
        </Tiroir>
      ) : null}
      {pageIncidents && pageIncidents.total > TAILLE_PAGE ? <Pagination page={page} taille={TAILLE_PAGE} total={pageIncidents.total} onChange={setPage} /> : null}
    </>
  );
}
