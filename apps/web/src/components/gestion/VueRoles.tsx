'use client';

import { useState } from 'react';
import { DROITS, FONCTIONS, type Droit, type Fonction } from '@benime/shared';
import { g, type RoleGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, usePageLocale } from './Petits';
import { trad, tradf } from '@/lib/i18n-gestion';

/** Les droits groupés par thème, dans l'ordre du catalogue. */
const GROUPES = [...new Set(DROITS.map((d) => d.groupe))].map((groupe) => ({ groupe, droits: DROITS.filter((d) => d.groupe === groupe) }));
const FONCTIONS_LIBRES = (Object.keys(FONCTIONS) as Fonction[]).filter((f) => f !== 'ADMIN');
const AIDE_FONCTION: Record<Fonction, string> = {
  ADMIN: '',
  SUPERVISEUR: trad('Peut encadrer une équipe dans le planning ; application terrain.'),
  CHAUFFEUR: trad('Conduit le véhicule dans le planning ; application terrain.'),
  EBOUEUR: trad('Collecte dans le planning ; application terrain.'),
  RECOUVREMENT: trad('Encaisse chez les abonnés ; application terrain.'),
  BUREAU: trad('Travaille au bureau : back-office seulement.'),
};

/** Résumé d'un rôle : les pages qu'il ouvre. */
function resume(r: RoleGestion) {
  if (r.verrouille) return trad('Tous les droits');
  if (r.droits.length === 0) return trad('Application terrain seulement');
  return [...new Set(DROITS.filter((d) => r.droits.includes(d.id)).map((d) => trad(d.groupe)))].join(' · ');
}

/** Réglages › Rôles : créer et modifier les rôles, avec leurs droits sur le back-office. */
export function CarteRoles({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<RoleGestion[]>('/roles', ctx);
  const { visibles, barre } = usePageLocale(donnees);
  const { occupe, agir } = useAction(ctx);
  const [edition, setEdition] = useState<RoleGestion | 'nouveau' | null>(null);

  return (
    <section className="gs-panneau gs-theme">
      <header className="gs-theme__tete gs-theme__tete--actions">
        <div>
          <h2>{trad('Rôles')}</h2>
          <p className="gs-discret">
            {trad('Un rôle donne une fonction (ce que la personne fait sur le terrain) et des droits sur le back-office. Changer un rôle change tout de suite l’accès de ceux qui l’ont.')}
          </p>
        </div>
        <BoutonAjout onClick={() => setEdition('nouveau')}>{trad('Nouveau rôle')}</BoutonAjout>
      </header>

      {edition ? <ModaleRole ctx={ctx} role={edition === 'nouveau' ? null : edition} onFermer={() => setEdition(null)} onFini={() => { setEdition(null); recharger(); }} /> : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : (
        <ul className="gs-roles">
          {visibles.map((r) => (
            <li key={r.id} className="gs-role">
              <div className="gs-role__texte">
                <strong>{trad(r.nom)}</strong>
                <span className="gs-discret">{trad(FONCTIONS[r.base as Fonction] ?? r.base)} · {resume(r)}</span>
                {r.description ? <span className="gs-role__description">{trad(r.description)}</span> : null}
              </div>
              <span className="gs-role__compte">{r.personnes} {trad('personne')}{r.personnes > 1 ? 's' : ''}</span>
              <span className="gs-actions-ligne">
                <button type="button" className="gs-bouton" onClick={() => setEdition(r)}>
                  {r.verrouille ? trad('Renommer') : trad('Modifier')}
                </button>
                {!r.verrouille ? (
                  <Confirmer
                    libelle={trad('Supprimer')}
                    question={r.personnes > 0 ? tradf('{0} personne(s) ont ce rôle : donnez-leur d’abord un autre rôle.', r.personnes) : tradf('Supprimer le rôle « {0} » ?', trad(r.nom))}
                    occupe={occupe}
                    onConfirme={() => void agir(() => g(`/roles/${r.id}`, { methode: 'DELETE' }), tradf('Rôle « {0} » supprimé.', r.nom), recharger)}
                  />
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {barre}
    </section>
  );
}

function ModaleRole({ ctx, role, onFermer, onFini }: { ctx: ContexteGestion; role: RoleGestion | null; onFermer: () => void; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const [nom, setNom] = useState(role?.nom ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [base, setBase] = useState<Fonction>((role?.base as Fonction) ?? 'BUREAU');
  const [droits, setDroits] = useState<Droit[]>(role?.droits ?? []);
  const verrouille = role?.verrouille ?? false;
  const basculer = (d: Droit) => setDroits((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d]));

  return (
    <ModaleFormulaire
      titre={role ? tradf('Rôle « {0} »', role.nom) : trad('Nouveau rôle')}
      aide={verrouille ? trad('L’administrateur garde tous les droits : seuls le nom et la description changent.') : trad('Cochez ce que ce rôle peut voir et faire dans le back-office.')}
      libelle={role ? trad('Enregistrer') : trad('Créer le rôle')}
      large
      occupe={occupe}
      onFermer={onFermer}
      onEnvoyer={() => {
        const corps = verrouille ? { nom, description } : { nom, description, base, droits };
        void agir(
          () => (role ? g(`/roles/${role.id}`, { methode: 'PATCH', corps }) : g('/roles', { corps })),
          role ? tradf('Rôle « {0} » mis à jour.', nom) : tradf('Rôle « {0} » créé.', nom),
          onFini,
        );
      }}
    >
      <div className="gs-modale__deux">
        <label>
          {trad('Nom du rôle')}
          <input className="gs-champ" value={nom} onChange={(e) => setNom(e.target.value)} required minLength={2} maxLength={60} placeholder={trad('Agent commercial')} autoFocus />
        </label>
        <label>
          {trad('Fonction')}
          <select className="gs-champ" value={base} disabled={verrouille} onChange={(e) => setBase(e.target.value as Fonction)}>
            {verrouille ? <option value="ADMIN">{trad(FONCTIONS.ADMIN)}</option> : null}
            {FONCTIONS_LIBRES.map((f) => <option key={f} value={f}>{trad(FONCTIONS[f])}</option>)}
          </select>
          <span className="gs-discret">{AIDE_FONCTION[base]}</span>
        </label>
      </div>
      <label>
        {trad('Description (facultatif)')}
        <input className="gs-champ" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={240} placeholder={trad('Ce que fait cette personne')} />
      </label>
      {!verrouille ? (
        <div className="gs-droits">
          {GROUPES.map((gr) => (
            <fieldset key={gr.groupe} className="gs-droits__groupe">
              <legend>{trad(gr.groupe)}</legend>
              {gr.droits.map((d) => (
                <label key={d.id} className="gs-droit">
                  <input type="checkbox" checked={droits.includes(d.id)} onChange={() => basculer(d.id)} />
                  <span>{trad(d.libelle)}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      ) : null}
      {!verrouille && droits.length === 0 ? (
        <p className="gs-modale__note">{trad('Sans aucun droit, ce rôle n’ouvre pas le back-office : seulement l’application terrain si sa fonction le permet.')}</p>
      ) : null}
    </ModaleFormulaire>
  );
}
