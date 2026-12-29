'use client';

import { useEffect, useRef, useState } from 'react';
import { g, type Page } from '@/lib/gestion-api';
import { localeDates, trad, tradf } from '@/lib/i18n-gestion';
import { useCharge, type ContexteGestion } from './contexte';
import { Chargement, EnTete, Onglets, Pagination, Vide } from './Petits';

interface Activite {
  id: string;
  auteurNom: string;
  domaine: string;
  action: string;
  detail: string | null;
  creeLe: string;
  nouvelle: boolean;
}

const DOMAINES: Record<string, string> = {
  abonnes: trad('Abonnés'),
  parc: trad('Véhicules'),
  entretien: trad('Entretien'),
  carburant: trad('Carburant'),
  equipements: trad('Équipements'),
  paiements: trad('Paiements'),
};

/** L'onglet de « Parc et équipements » où voir la modification. */
const ONGLET: Record<string, string> = { parc: 'vehicules', entretien: 'entretien', carburant: 'entretien', equipements: 'equipements' };

/** Où voir la modification : la page Abonnés ou Paiements, ou l'onglet de « Parc et équipements ». */
const voir = (ctx: ContexteGestion, domaine: string) =>
  domaine === 'abonnes' ? ctx.aller('abonnes') : domaine === 'paiements' ? ctx.aller('paiements') : ctx.aller('parc', ONGLET[domaine] ?? 'vehicules');

const quand = (iso: string) =>
  new Date(iso).toLocaleString(localeDates(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' });

/**
 * Notifications de la direction : chaque modification du parc (véhicules, entretien, carburant)
 * et des équipements faite par une autre personne que l'administrateur.
 */
export function VueNotifications({ ctx, onLues }: { ctx: ContexteGestion; onLues: () => void }) {
  const [page, setPage] = useState(1);
  const [domaine, setDomaine] = useState('');
  const { donnees, erreur, recharger } = useCharge<Page<Activite> & { vuesLe: string | null }>(`/activites?page=${page}&taille=30`, ctx);

  // Ouvrir la page vaut lecture : la pastille du menu s'efface (les nouvelles restent signalées ici).
  const surLecture = useRef(onLues);
  surLecture.current = onLues;
  const premiere = donnees?.elements[0]?.id;
  useEffect(() => {
    if (premiere === undefined) return;
    void g('/activites/vues', { corps: {} })
      .then(() => surLecture.current())
      .catch(() => undefined);
  }, [premiere]);

  const elements = (donnees?.elements ?? []).filter((a) => !domaine || a.domaine === domaine);
  const nouvelles = (donnees?.elements ?? []).filter((a) => a.nouvelle).length;

  return (
    <>
      <EnTete
        titre={trad('Notifications')}
        aide={trad('Ce que les autres membres de l’équipe ont modifié ou ajouté dans l’application : abonnés (inscriptions, modifications, validations), véhicules, entretien, carburant et équipements. Vos propres modifications n’y figurent pas.')}
      />
      <Onglets
        etiquette={trad('Domaine')}
        actif={domaine}
        onChange={setDomaine}
        onglets={[{ id: '', libelle: nouvelles ? tradf('Toutes ({0} nouvelles)', nouvelles) : trad('Toutes') }, ...Object.entries(DOMAINES).map(([id, libelle]) => ({ id, libelle }))]}
      />
      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : elements.length === 0 ? (
        <Vide icone="cloche">{donnees.total === 0 ? trad('Aucune modification par l’équipe pour l’instant.') : trad('Aucune notification dans ce domaine sur cette page.')}</Vide>
      ) : (
        <ul className="gs-notifs">
          {elements.map((a) => (
            <li key={a.id} className={`gs-notif${a.nouvelle ? ' gs-notif--nouvelle' : ''}`}>
              <span className="gs-notif__point" aria-hidden="true" />
              <div>
                <p className="gs-notif__texte">
                  <strong>{a.auteurNom}</strong> · {trad(a.action)}
                  {a.detail ? <> : <span className="gs-notif__detail">{a.detail}</span></> : null}
                </p>
                <p className="gs-discret">
                  {DOMAINES[a.domaine] ?? a.domaine} · {quand(a.creeLe)}
                  {a.nouvelle ? ` · ${trad('nouveau')}` : ''}
                </p>
              </div>
              <button type="button" className="gs-bouton gs-bouton--petit" onClick={() => voir(ctx, a.domaine)}>
                {trad('Voir')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {donnees && donnees.total > donnees.taille ? <Pagination page={donnees.page} taille={donnees.taille} total={donnees.total} onChange={setPage} /> : null}
    </>
  );
}
