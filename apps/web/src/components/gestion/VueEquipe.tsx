'use client';

import { Fragment, useState } from 'react';
import { g, type EquipeGestion, type MembrePersonnel, type Poste } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { POSTES } from './libelles';
import { Chargement, EnTete, Etat, Vide } from './Petits';

/** Ce que le site public montre de cette personne (section « Notre équipe » de l'accueil). */
function FichePublique({
  p,
  occupe,
  agir,
  recharger,
}: {
  p: MembrePersonnel;
  occupe: boolean;
  agir: ReturnType<typeof useAction>['agir'];
  recharger: () => void;
}) {
  const [surLeSite, setSurLeSite] = useState(p.surLeSite);
  const [fonctionFr, setFonctionFr] = useState(p.fonctionFr ?? '');
  const [fonctionEn, setFonctionEn] = useState(p.fonctionEn ?? '');
  const [presentationFr, setPresentationFr] = useState(p.presentationFr ?? '');
  const [presentationEn, setPresentationEn] = useState(p.presentationEn ?? '');
  const [photo, setPhoto] = useState(p.photo ?? '');
  const [ordre, setOrdre] = useState(String(p.ordreSite));

  return (
    <form
      className="gs-formulaire"
      onSubmit={(e) => {
        e.preventDefault();
        void agir(
          () =>
            g(`/personnel/${p.id}`, {
              methode: 'PATCH',
              corps: {
                surLeSite,
                fonctionFr: fonctionFr.trim() || null,
                fonctionEn: fonctionEn.trim() || null,
                presentationFr: presentationFr.trim() || null,
                presentationEn: presentationEn.trim() || null,
                photo: photo.trim() || null,
                ordreSite: Number(ordre) || 0,
              },
            }),
          surLeSite ? 'Présentation enregistrée : visible sur le site.' : 'Présentation enregistrée (non publiée).',
          recharger,
        );
      }}
    >
      <label className="gs-case">
        <input type="checkbox" checked={surLeSite} onChange={(e) => setSurLeSite(e.target.checked)} />
        Afficher {p.nom} dans « Notre équipe » sur le site
      </label>
      <p className="gs-entete__aide">
        Le site montre le nom, la fonction, la photo et la phrase de présentation. Jamais le téléphone. Publiez une
        photo uniquement avec l’accord de la personne.
      </p>
      <div className="gs-formulaire gs-formulaire--ligne">
        <label>
          Fonction (français)
          <input className="gs-champ" value={fonctionFr} onChange={(e) => setFonctionFr(e.target.value)} maxLength={120} placeholder="Responsable Assainissement" />
        </label>
        <label>
          Fonction (English)
          <input className="gs-champ" value={fonctionEn} onChange={(e) => setFonctionEn(e.target.value)} maxLength={120} placeholder="Head of Sanitation" />
        </label>
        <label>
          Ordre d’affichage
          <input className="gs-champ" type="number" min={0} max={999} value={ordre} onChange={(e) => setOrdre(e.target.value)} />
        </label>
      </div>
      <div className="gs-formulaire gs-formulaire--ligne">
        <label>
          Présentation (français, facultatif)
          <input className="gs-champ" value={presentationFr} onChange={(e) => setPresentationFr(e.target.value)} maxLength={400} />
        </label>
        <label>
          Présentation (English, optional)
          <input className="gs-champ" value={presentationEn} onChange={(e) => setPresentationEn(e.target.value)} maxLength={400} />
        </label>
      </div>
      <label>
        Photo (chemin /photos/… ou adresse https, facultatif)
        <input className="gs-champ" value={photo} onChange={(e) => setPhoto(e.target.value)} maxLength={300} placeholder="/photos/equipe/nom.jpg" />
      </label>
      <div>
        <button className="gs-bouton gs-bouton--plein" disabled={occupe}>Enregistrer</button>
      </div>
    </form>
  );
}

export function VueEquipe({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<MembrePersonnel[]>('/personnel', ctx);
  const { donnees: equipes } = useCharge<EquipeGestion[]>('/equipes', ctx);
  const { occupe, agir } = useAction(ctx);
  const [ajout, setAjout] = useState(false);
  const [nom, setNom] = useState('');
  const [telephone, setTelephone] = useState('');
  const [poste, setPoste] = useState<Poste>('EBOUEUR');
  const [equipeId, setEquipeId] = useState('');
  const [ouvert, setOuvert] = useState<string | null>(null);

  return (
    <>
      <EnTete
        titre="Équipe BENIME"
        aide="Le superviseur et l’agent de recouvrement ouvrent ce back-office avec leur téléphone (code SMS). Chauffeurs et éboueurs auront l’application de terrain."
        actions={
          <button className="gs-bouton gs-bouton--plein" onClick={() => setAjout(!ajout)}>
            Ajouter une personne
          </button>
        }
      />

      {ajout ? (
        <form
          className="gs-panneau gs-formulaire gs-formulaire--ligne"
          onSubmit={(e) => {
            e.preventDefault();
            void agir(
              () => g('/personnel', { corps: { nom, telephone, poste, equipeId: equipeId || null } }),
              'Personne ajoutée.',
              () => {
                setAjout(false);
                setNom('');
                setTelephone('');
                recharger();
              },
            );
          }}
        >
          <label>
            Nom
            <input className="gs-champ" value={nom} onChange={(e) => setNom(e.target.value)} required minLength={2} />
          </label>
          <label>
            Téléphone
            <input className="gs-champ" type="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} required minLength={9} placeholder="081 234 5678" />
          </label>
          <label>
            Poste
            <select className="gs-champ" value={poste} onChange={(e) => setPoste(e.target.value as Poste)}>
              {Object.entries(POSTES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>
            Équipe
            <select className="gs-champ" value={equipeId} onChange={(e) => setEquipeId(e.target.value)}>
              <option value="">Aucune</option>
              {(equipes ?? []).map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
            </select>
          </label>
          <button className="gs-bouton gs-bouton--plein" disabled={occupe}>Ajouter</button>
        </form>
      ) : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : donnees.length === 0 ? (
        <Vide>Personne pour l’instant.</Vide>
      ) : (
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Téléphone</th>
                <th>Poste</th>
                <th>Équipe</th>
                <th>Sur le site</th>
                <th>État</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {donnees.map((p) => (
                <Fragment key={p.id}>
                <tr className={p.actif ? '' : 'gs-inactif'}>
                  <td>{p.nom}</td>
                  <td>{p.telephone}</td>
                  <td>
                    <select
                      className="gs-champ gs-champ--discret"
                      value={p.poste}
                      disabled={occupe}
                      aria-label={`Poste de ${p.nom}`}
                      onChange={(e) => void agir(() => g(`/personnel/${p.id}`, { methode: 'PATCH', corps: { poste: e.target.value } }), 'Poste mis à jour.', recharger)}
                    >
                      {Object.entries(POSTES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td>
                    <select
                      className="gs-champ gs-champ--discret"
                      value={p.equipe?.id ?? ''}
                      disabled={occupe}
                      aria-label={`Équipe de ${p.nom}`}
                      onChange={(e) => void agir(() => g(`/personnel/${p.id}`, { methode: 'PATCH', corps: { equipeId: e.target.value || null } }), 'Équipe mise à jour.', recharger)}
                    >
                      <option value="">Aucune</option>
                      {(equipes ?? []).map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
                    </select>
                  </td>
                  <td>
                    <button className="app-lien" onClick={() => setOuvert(ouvert === p.id ? null : p.id)} aria-expanded={ouvert === p.id}>
                      {p.surLeSite ? 'Publié · modifier' : 'Présenter'}
                    </button>
                  </td>
                  <td><Etat statut={p.actif ? 'ACTIF' : 'RESILIE'} libelle={p.actif ? 'Actif' : 'Désactivé'} /></td>
                  <td className="gs-droite">
                    {p.id !== ctx.agent.id ? (
                      <button
                        className={`gs-bouton${p.actif ? ' gs-bouton--danger' : ''}`}
                        disabled={occupe}
                        onClick={() => void agir(() => g(`/personnel/${p.id}`, { methode: 'PATCH', corps: { actif: !p.actif } }), p.actif ? 'Accès retiré.' : 'Accès rétabli.', recharger)}
                      >
                        {p.actif ? 'Désactiver' : 'Réactiver'}
                      </button>
                    ) : (
                      <span className="gs-discret">Vous</span>
                    )}
                  </td>
                </tr>
                {ouvert === p.id ? (
                  <tr>
                    <td colSpan={7}>
                      <FichePublique p={p} occupe={occupe} agir={agir} recharger={() => { setOuvert(null); recharger(); }} />
                    </td>
                  </tr>
                ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
