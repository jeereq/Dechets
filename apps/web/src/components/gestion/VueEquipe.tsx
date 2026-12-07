'use client';

import { useState } from 'react';
import { g, type EquipeGestion, type MembrePersonnel, type Poste, type RoleGestion } from '@/lib/gestion-api';
import { ChampImage } from './ChampImage';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { BoutonAjout, Chargement, Chiffres, EnTete, Etat, ModaleFormulaire, Personne, Vide, usePageLocale } from './Petits';

const DIRECTION: Poste[] = ['ADMIN', 'SUPERVISEUR'];

export function VueEquipe({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<MembrePersonnel[]>('/personnel', ctx);
  const { donnees: equipes } = useCharge<EquipeGestion[]>('/equipes', ctx);
  const { donnees: roles } = useCharge<RoleGestion[]>('/roles', ctx);
  const { visibles, barre } = usePageLocale(donnees);
  const { occupe, agir } = useAction(ctx);
  const [fiche, setFiche] = useState<MembrePersonnel | 'nouveau' | null>(null);

  // Rôles qu'on peut donner : pas de direction sans être administrateur, ni plus de droits que les siens.
  const donnables = (roles ?? []).filter(
    (r) => ctx.estAdmin || (!DIRECTION.includes(r.base) && r.droits.every((d) => ctx.peut(d))),
  );
  const modifiable = (p: MembrePersonnel) => ctx.estAdmin || !DIRECTION.includes(p.poste) || p.id === ctx.agent.id;

  return (
    <>
      <EnTete
        titre="Équipe terrain"
        aide="Les personnes qui travaillent pour BENIME, avec leur rôle et leur photo. Elles se connectent avec leur téléphone (mot de passe ou code SMS)."
        actions={
          <>
            {ctx.peut('roles.gerer') ? (
              <button type="button" className="gs-bouton" onClick={() => ctx.aller('reglages', 'roles')}>
                Gérer les rôles
              </button>
            ) : null}
            <BoutonAjout onClick={() => setFiche('nouveau')}>Ajouter une personne</BoutonAjout>
          </>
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

      {fiche ? (
        <FichePersonne
          ctx={ctx}
          personne={fiche === 'nouveau' ? null : fiche}
          roles={donnables}
          tousLesRoles={roles ?? []}
          equipes={equipes ?? []}
          onFermer={() => setFiche(null)}
          onFini={() => {
            setFiche(null);
            recharger();
          }}
        />
      ) : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.length === 0 ? (
        <Vide icone="equipe" action={<BoutonAjout onClick={() => setFiche('nouveau')}>Ajouter une personne</BoutonAjout>}>Personne pour l’instant.</Vide>
      ) : (
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>Personne</th>
                <th>Rôle</th>
                <th>Équipe</th>
                <th>État</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visibles.map((p) => (
                <tr key={p.id} className={p.actif ? '' : 'gs-inactif'}>
                  <td><Personne nom={p.nom} detail={p.telephone} photo={p.photo} /></td>
                  <td>{p.role?.nom ?? <span className="gs-discret">—</span>}</td>
                  <td>{p.equipe?.nom ?? <span className="gs-discret">Aucune</span>}</td>
                  <td><Etat statut={p.actif ? 'ACTIF' : 'RESILIE'} libelle={p.actif ? 'Actif' : 'Désactivé'} /></td>
                  <td className="gs-droite">
                    {modifiable(p) ? (
                      <span className="gs-actions-ligne">
                        <button type="button" className="gs-bouton" disabled={occupe} onClick={() => setFiche(p)}>
                          Modifier
                        </button>
                        {p.id !== ctx.agent.id ? (
                          <button
                            type="button"
                            className={`gs-bouton${p.actif ? ' gs-bouton--danger' : ''}`}
                            disabled={occupe}
                            onClick={() => void agir(() => g(`/personnel/${p.id}`, { methode: 'PATCH', corps: { actif: !p.actif } }), p.actif ? 'Accès retiré.' : 'Accès rétabli.', recharger)}
                          >
                            {p.actif ? 'Désactiver' : 'Réactiver'}
                          </button>
                        ) : null}
                      </span>
                    ) : (
                      <span className="gs-discret">Direction</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {barre}
    </>
  );
}

/** Ajouter ou modifier une personne : photo, nom, téléphone (à l'ajout), rôle et équipe. */
function FichePersonne({
  ctx,
  personne,
  roles,
  tousLesRoles,
  equipes,
  onFermer,
  onFini,
}: {
  ctx: ContexteGestion;
  personne: MembrePersonnel | null;
  roles: RoleGestion[];
  tousLesRoles: RoleGestion[];
  equipes: EquipeGestion[];
  onFermer: () => void;
  onFini: () => void;
}) {
  const { occupe, agir } = useAction(ctx);
  const [nom, setNom] = useState(personne?.nom ?? '');
  const [telephone, setTelephone] = useState('');
  const [photo, setPhoto] = useState<string | null>(personne?.photo ?? null);
  const parDefaut = roles.find((r) => r.code === 'EBOUEUR') ?? roles[0];
  const [roleId, setRoleId] = useState(personne?.role?.id ?? parDefaut?.id ?? '');
  const [equipeId, setEquipeId] = useState(personne?.equipe?.id ?? '');
  const soiMeme = personne?.id === ctx.agent.id;
  // Le rôle actuel reste affiché même s'il ne fait pas partie de ceux qu'on peut donner.
  const choix = personne?.role && !roles.some((r) => r.id === personne.role!.id) ? [...roles, ...tousLesRoles.filter((r) => r.id === personne.role!.id)] : roles;
  const role = tousLesRoles.find((r) => r.id === roleId);

  return (
    <ModaleFormulaire
      titre={personne ? personne.nom : 'Ajouter une personne'}
      aide={personne ? 'Le rôle décide de ce que la personne voit et fait.' : 'Elle pourra se connecter avec ce numéro de téléphone (code SMS).'}
      libelle={personne ? 'Enregistrer' : 'Ajouter'}
      occupe={occupe}
      onFermer={onFermer}
      onEnvoyer={() =>
        void agir(
          () =>
            personne
              ? g(`/personnel/${personne.id}`, {
                  methode: 'PATCH',
                  corps: { nom, photo, equipeId: equipeId || null, ...(soiMeme || roleId === personne.role?.id ? {} : { roleId }) },
                })
              : g('/personnel', { corps: { nom, telephone, roleId, photo, equipeId: equipeId || null } }),
          personne ? `${nom} : fiche mise à jour.` : `${nom} ajouté(e) à l’équipe.`,
          onFini,
        )
      }
    >
      <ChampImage libelle="Photo" valeur={photo} onChange={(adresse) => setPhoto(adresse || null)} dossier="personnel" />
      <div className="gs-modale__deux">
        <label>
          Nom complet
          <input className="gs-champ" value={nom} onChange={(e) => setNom(e.target.value)} required minLength={2} autoFocus placeholder="Prénom Nom" />
        </label>
        {personne ? (
          <label>
            Téléphone
            <input className="gs-champ" value={personne.telephone} disabled />
          </label>
        ) : (
          <label>
            Téléphone
            <input className="gs-champ" type="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} required minLength={9} placeholder="081 234 5678" />
          </label>
        )}
        <label>
          Rôle
          <select className="gs-champ" value={roleId} onChange={(e) => setRoleId(e.target.value)} required disabled={soiMeme}>
            {choix.map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}
          </select>
          {soiMeme ? <span className="gs-discret">Vous ne changez pas votre propre rôle.</span> : role?.description ? <span className="gs-discret">{role.description}</span> : null}
        </label>
        <label>
          Équipe habituelle
          <select className="gs-champ" value={equipeId} onChange={(e) => setEquipeId(e.target.value)}>
            <option value="">Aucune</option>
            {equipes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
          </select>
        </label>
      </div>
    </ModaleFormulaire>
  );
}
