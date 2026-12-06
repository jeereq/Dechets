'use client';

import { useState } from 'react';
import { g, type EquipeGestion, type MembrePersonnel, type Poste } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { POSTES } from './libelles';
import { BoutonAjout, Chargement, Chiffres, EnTete, Etat, ModaleFormulaire, Personne, Vide } from './Petits';

const DIRECTION: Poste[] = ['ADMIN', 'SUPERVISEUR'];

export function VueEquipe({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<MembrePersonnel[]>('/personnel', ctx);
  const { donnees: equipes } = useCharge<EquipeGestion[]>('/equipes', ctx);
  const { occupe, agir } = useAction(ctx);
  const [ajout, setAjout] = useState(false);
  const [nom, setNom] = useState('');
  const [telephone, setTelephone] = useState('');
  const [poste, setPoste] = useState<Poste>('EBOUEUR');
  const [equipeId, setEquipeId] = useState('');
  // Les postes de direction ne sont proposés qu'à un administrateur.
  const postesOuverts = (Object.keys(POSTES) as Poste[]).filter((k) => ctx.estAdmin || !DIRECTION.includes(k));

  return (
    <>
      <EnTete
        titre="Équipe terrain"
        aide="Les personnes qui travaillent pour BENIME. Elles se connectent avec leur téléphone (mot de passe ou code SMS). Les comptes de direction ne sont gérés que par un administrateur."
        actions={
          <BoutonAjout onClick={() => setAjout(true)}>Ajouter une personne</BoutonAjout>
        }
      />

      {donnees && donnees.length > 0 ? (
        <Chiffres
          elements={[
            { libelle: 'Personnes actives', valeur: donnees.filter((p) => p.actif).length },
            { libelle: 'Chauffeurs', valeur: donnees.filter((p) => p.actif && p.poste === 'CHAUFFEUR').length },
            { libelle: 'Éboueurs', valeur: donnees.filter((p) => p.actif && p.poste === 'EBOUEUR').length },
            { libelle: 'Sans équipe', valeur: donnees.filter((p) => p.actif && !p.equipe && ['CHAUFFEUR', 'EBOUEUR'].includes(p.poste)).length, ton: donnees.some((p) => p.actif && !p.equipe && ['CHAUFFEUR', 'EBOUEUR'].includes(p.poste)) ? 'attention' : undefined },
          ]}
        />
      ) : null}

      {ajout ? (
        <ModaleFormulaire
          titre="Ajouter une personne"
          aide="Elle pourra se connecter à l’application avec ce numéro de téléphone (code SMS)."
          libelle="Ajouter"
          occupe={occupe}
          onFermer={() => setAjout(false)}
          onEnvoyer={() =>
            void agir(
              () => g('/personnel', { corps: { nom, telephone, poste, equipeId: equipeId || null } }),
              `${nom} ajouté(e) à l’équipe.`,
              () => {
                setAjout(false);
                setNom('');
                setTelephone('');
                setEquipeId('');
                recharger();
              },
            )
          }
        >
          <label>
            Nom complet
            <input className="gs-champ" value={nom} onChange={(e) => setNom(e.target.value)} required minLength={2} autoFocus placeholder="Prénom Nom" />
          </label>
          <label>
            Téléphone
            <input className="gs-champ" type="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} required minLength={9} placeholder="081 234 5678" />
          </label>
          <label>
            Poste
            <select className="gs-champ" value={poste} onChange={(e) => setPoste(e.target.value as Poste)}>
              {postesOuverts.map((k) => <option key={k} value={k}>{POSTES[k]}</option>)}
            </select>
          </label>
          <label>
            Équipe habituelle
            <select className="gs-champ" value={equipeId} onChange={(e) => setEquipeId(e.target.value)}>
              <option value="">Aucune</option>
              {(equipes ?? []).map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
            </select>
          </label>
        </ModaleFormulaire>
      ) : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.length === 0 ? (
        <Vide icone="equipe" action={<BoutonAjout onClick={() => setAjout(true)}>Ajouter une personne</BoutonAjout>}>Personne pour l’instant.</Vide>
      ) : (
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>Personne</th>
                <th>Poste</th>
                <th>Équipe</th>
                <th>État</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {donnees.map((p) => (
                <tr key={p.id} className={p.actif ? '' : 'gs-inactif'}>
                  <td><Personne nom={p.nom} detail={p.telephone} /></td>
                  <td>
                    <select
                      className="gs-champ gs-champ--discret"
                      value={p.poste}
                      disabled={occupe || p.id === ctx.agent.id || (!ctx.estAdmin && DIRECTION.includes(p.poste))}
                      aria-label={`Poste de ${p.nom}`}
                      onChange={(e) => void agir(() => g(`/personnel/${p.id}`, { methode: 'PATCH', corps: { poste: e.target.value } }), 'Poste mis à jour.', recharger)}
                    >
                      {(Object.keys(POSTES) as Poste[])
                        .filter((k) => postesOuverts.includes(k) || k === p.poste)
                        .map((k) => <option key={k} value={k}>{POSTES[k]}</option>)}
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
                  <td><Etat statut={p.actif ? 'ACTIF' : 'RESILIE'} libelle={p.actif ? 'Actif' : 'Désactivé'} /></td>
                  <td className="gs-droite">
                    {p.id !== ctx.agent.id && (ctx.estAdmin || !DIRECTION.includes(p.poste)) ? (
                      <button
                        className={`gs-bouton${p.actif ? ' gs-bouton--danger' : ''}`}
                        disabled={occupe}
                        onClick={() => void agir(() => g(`/personnel/${p.id}`, { methode: 'PATCH', corps: { actif: !p.actif } }), p.actif ? 'Accès retiré.' : 'Accès rétabli.', recharger)}
                      >
                        {p.actif ? 'Désactiver' : 'Réactiver'}
                      </button>
                    ) : (
                      <span className="gs-discret">{p.id === ctx.agent.id ? 'Vous' : 'Direction'}</span>
                    )}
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
