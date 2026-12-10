'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { g, type Planning, type PlanningEquipe } from '@/lib/gestion-api';
import { useAction, type ContexteGestion } from './contexte';
import { STATUT_VEHICULE, TYPE_VEHICULE } from './libelles';
import { trad, tradf } from '@/lib/i18n-gestion';

export interface Saisie {
  vehiculeId: string;
  chauffeurId: string;
  superviseurId: string;
  eboueurIds: string[];
  /** Agent commercial qui accompagne l'équipe (inscriptions sur le terrain). */
  commercialIds: string[];
}

export const depuisEquipe = (e: PlanningEquipe): Saisie => ({
  vehiculeId: e.affectation?.vehicule?.id ?? '',
  chauffeurId: e.affectation?.membres.find((m) => m.role === 'CHAUFFEUR')?.id ?? '',
  superviseurId: e.affectation?.membres.find((m) => m.role === 'SUPERVISEUR')?.id ?? '',
  eboueurIds: (e.affectation?.membres ?? []).filter((m) => m.role === 'EBOUEUR').map((m) => m.id),
  commercialIds: (e.affectation?.membres ?? []).filter((m) => m.role === 'COMMERCIAL').map((m) => m.id),
});

export const memes = (a: Saisie, b: Saisie) =>
  a.vehiculeId === b.vehiculeId &&
  a.chauffeurId === b.chauffeurId &&
  a.superviseurId === b.superviseurId &&
  [...a.eboueurIds].sort().join() === [...b.eboueurIds].sort().join() &&
  [...a.commercialIds].sort().join() === [...b.commercialIds].sort().join();

/**
 * Le planning du jour en tableau : une ligne par équipe, tout se modifie sur place et s'enregistre
 * d'un seul coup. Une personne ou un véhicule choisi sur une ligne est grisé sur les autres.
 */
export function TableauPlanning({
  planning,
  lignes,
  ctx,
  onEnregistre,
}: {
  /** Le planning tel que chargé : sert de référence aux saisies (une modification survit aux filtres). */
  planning: Planning;
  /** Les équipes à afficher, dans l'ordre (après filtres). */
  lignes: PlanningEquipe[];
  ctx: ContexteGestion;
  onEnregistre: () => void;
}) {
  const { occupe, agir } = useAction(ctx);
  const initial = useMemo(() => Object.fromEntries(planning.equipes.map((e) => [e.id, depuisEquipe(e)])) as Record<string, Saisie>, [planning]);
  const [saisies, setSaisies] = useState(initial);
  useEffect(() => setSaisies(initial), [initial]);
  const ferme = planning.passe;
  const modifiees = planning.equipes.filter((e) => !memes(saisies[e.id]!, initial[e.id]!));
  const maj = (id: string, s: Partial<Saisie>) => setSaisies((x) => ({ ...x, [id]: { ...x[id]!, ...s } }));

  // Qui est pris où, d'après la saisie en cours (et non l'état enregistré).
  const personnePrise = new Map<string, string>();
  const vehiculePris = new Map<string, string>();
  for (const [eq, s] of Object.entries(saisies)) {
    for (const id of [s.chauffeurId, s.superviseurId, ...s.eboueurIds, ...s.commercialIds]) if (id) personnePrise.set(id, eq);
    if (s.vehiculeId) vehiculePris.set(s.vehiculeId, eq);
  }
  const nomEquipe = (id: string | undefined) => planning.equipes.find((e) => e.id === id)?.nom ?? '';
  const personnes = (poste: string) =>
    planning.personnel
      .filter((p) => (poste === 'COMMERCIAL' ? p.commercial : p.poste === poste || (poste === 'SUPERVISEUR' && p.poste === 'ADMIN')))
      .sort((a, b) => a.nom.localeCompare(b.nom));
  const commerciaux = personnes('COMMERCIAL');
  const option = (p: { id: string; nom: string; equipeHabituelle: string | null }, equipeId: string, choisi: boolean) => {
    const ailleurs = personnePrise.get(p.id);
    const pris = ailleurs !== undefined && ailleurs !== equipeId;
    return (
      <option key={p.id} value={p.id} disabled={pris && !choisi}>
        {p.nom}
        {p.equipeHabituelle === equipeId ? trad(' (habituel)') : ''}
        {pris ? ` — ${nomEquipe(ailleurs)}` : ''}
      </option>
    );
  };

  return (
    <div className="gs-panneau gp-tableau">
      <div className="gs-tableau-boite">
        <table className={`gs-tableau gp-tableau__table${commerciaux.length ? ' gp-tableau__table--commercial' : ''}`}>
          <thead>
            <tr>
              <th>{trad('Équipe')}</th>
              <th>{trad('Véhicule')}</th>
              <th>{trad('Chauffeur')}</th>
              <th>{trad('Superviseur')}</th>
              <th>{trad('Éboueurs')}</th>
              {commerciaux.length ? <th>{trad('Agent commercial')}</th> : null}
              <th>{trad('État')}</th>
            </tr>
          </thead>
          <tbody>
            {lignes.length === 0 ? (
              <tr>
                <td colSpan={commerciaux.length ? 7 : 6} className="gs-discret">{trad('Aucune équipe ne correspond à ces filtres.')}</td>
              </tr>
            ) : null}
            {lignes.map((e) => {
              const s = saisies[e.id]!;
              const a = e.affectation;
              const change = !memes(s, initial[e.id]!);
              return (
                <tr key={e.id} className={`${e.travaille ? '' : 'gp-ligne--repos'}${change ? ' gp-ligne--modifiee' : ''}`}>
                  <th scope="row">
                    <strong>{e.nom}</strong>
                    <span className="gs-discret">{e.travaille ? trad('Jour de travail') : trad('Repos habituel')}</span>
                    {a || e.travaille ? (
                      <button type="button" className="gs-lien gp-lien-tournee" onClick={() => ctx.aller('tournees', `tournee:${planning.date}:${e.id}`)}>
                        {trad('Voir l’évacuation')}
                      </button>
                    ) : null}
                  </th>
                  <td>
                    <select className="gs-champ" aria-label={tradf('Véhicule de {0}', e.nom)} disabled={ferme} value={s.vehiculeId} onChange={(x) => maj(e.id, { vehiculeId: x.target.value })}>
                      <option value="">{trad('Aucun')}</option>
                      {planning.vehicules.map((v) => {
                        const indispo = v.statut !== 'DISPONIBLE';
                        const ailleurs = vehiculePris.get(v.id);
                        const pris = ailleurs !== undefined && ailleurs !== e.id;
                        return (
                          <option key={v.id} value={v.id} disabled={(indispo || pris) && v.id !== s.vehiculeId}>
                            {v.nom} ({TYPE_VEHICULE[v.type]!.toLowerCase()}){indispo ? ` — ${STATUT_VEHICULE[v.statut]!.toLowerCase()}` : pris ? ` — ${nomEquipe(ailleurs)}` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </td>
                  <td>
                    <select className="gs-champ" aria-label={tradf('Chauffeur de {0}', e.nom)} disabled={ferme} value={s.chauffeurId} onChange={(x) => maj(e.id, { chauffeurId: x.target.value })}>
                      <option value="">{trad('Aucun')}</option>
                      {personnes('CHAUFFEUR').map((p) => option(p, e.id, p.id === s.chauffeurId))}
                    </select>
                  </td>
                  <td>
                    <select className="gs-champ" aria-label={tradf('Superviseur de {0}', e.nom)} disabled={ferme} value={s.superviseurId} onChange={(x) => maj(e.id, { superviseurId: x.target.value })}>
                      <option value="">{trad('Aucun')}</option>
                      {personnes('SUPERVISEUR').map((p) => option(p, e.id, p.id === s.superviseurId))}
                    </select>
                  </td>
                  <td>
                    <ChoixEboueurs
                      equipe={e}
                      choisis={s.eboueurIds}
                      ferme={ferme}
                      eboueurs={personnes('EBOUEUR')}
                      priseAilleurs={(id) => {
                        const x = personnePrise.get(id);
                        return x !== undefined && x !== e.id ? nomEquipe(x) : null;
                      }}
                      onChange={(ids) => maj(e.id, { eboueurIds: ids })}
                    />
                  </td>
                  {commerciaux.length ? (
                    <td>
                      <select
                        className="gs-champ"
                        aria-label={tradf('Agent commercial de {0}', e.nom)}
                        disabled={ferme}
                        value={s.commercialIds[0] ?? ''}
                        onChange={(x) => maj(e.id, { commercialIds: x.target.value ? [x.target.value] : [] })}
                      >
                        <option value="">{trad('Aucun')}</option>
                        {commerciaux.map((p) => option(p, e.id, s.commercialIds.includes(p.id)))}
                      </select>
                    </td>
                  ) : null}
                  <td>
                    {change ? (
                      <span className="gs-etat gs-etat--attente">{trad('Modifiée')}</span>
                    ) : !a ? (
                      <span className="gs-etat gs-etat--neutre">{trad('Non planifiée')}</span>
                    ) : a.publieLe && a.aPrevenir === 0 ? (
                      <span className="gs-etat gs-etat--ok">{trad('Publiée')}</span>
                    ) : a.publieLe ? (
                      <span className="gs-etat gs-etat--attente">{a.aPrevenir} {trad('à reprévenir')}</span>
                    ) : (
                      <span className="gs-etat gs-etat--neutre">{trad('Brouillon')}</span>
                    )}
                    {a && a.alertes.length > 0 && !change ? <span className="gp-alerte-courte" title={a.alertes.map((x) => trad(x)).join(' · ')}>{trad(a.alertes[0]!)}{a.alertes.length > 1 ? ` (+${a.alertes.length - 1})` : ''}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!ferme ? (
        <footer className="gp-tableau__pied">
          <span className="gs-discret">
            {modifiees.length === 0 ? trad('Aucune modification.') : tradf('{0} équipe{1} modifiée{2}.', modifiees.length, modifiees.length > 1 ? 's' : '', modifiees.length > 1 ? 's' : '')}
            {(() => {
              const cachees = modifiees.filter((e) => !lignes.some((l) => l.id === e.id)).length;
              return cachees ? tradf(' Dont {0} masquée{1} par les filtres.', cachees, cachees > 1 ? 's' : '') : '';
            })()}
          </span>
          {modifiees.length > 0 ? (
            <button type="button" className="gs-bouton" disabled={occupe} onClick={() => setSaisies(initial)}>
              {trad('Annuler')}
            </button>
          ) : null}
          <button
            type="button"
            className="gs-bouton gs-bouton--plein"
            disabled={occupe || modifiees.length === 0}
            onClick={() =>
              void agir(
                () =>
                  g(`/planning/${planning.date}`, {
                    methode: 'PUT',
                    corps: {
                      equipes: modifiees.map((e) => {
                        const s = saisies[e.id]!;
                        return { equipeId: e.id, vehiculeId: s.vehiculeId || null, chauffeurId: s.chauffeurId || null, superviseurId: s.superviseurId || null, eboueurIds: s.eboueurIds, commercialIds: s.commercialIds };
                      }),
                    },
                  }),
                tradf('{0} équipe{1} enregistrée{2}. Pensez à publier pour prévenir les personnes.', modifiees.length, modifiees.length > 1 ? 's' : '', modifiees.length > 1 ? 's' : ''),
                onEnregistre,
              )
            }
          >
            {trad('Tout enregistrer')}
          </button>
        </footer>
      ) : null}
    </div>
  );
}

/** Éboueurs d'une ligne : un bouton qui ouvre la liste à cocher. */
function ChoixEboueurs({
  equipe,
  choisis,
  eboueurs,
  ferme,
  priseAilleurs,
  onChange,
}: {
  equipe: PlanningEquipe;
  choisis: string[];
  eboueurs: Planning['personnel'];
  ferme: boolean;
  priseAilleurs: (id: string) => string | null;
  onChange: (ids: string[]) => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  // Fermer la liste en cliquant ailleurs.
  useEffect(() => {
    const fermer = (ev: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(ev.target as Node)) ref.current.open = false;
    };
    document.addEventListener('click', fermer);
    return () => document.removeEventListener('click', fermer);
  }, []);
  const noms = eboueurs.filter((p) => choisis.includes(p.id)).map((p) => p.nom);
  if (ferme) return <span>{noms.join(', ') || <span className="gs-discret">{trad('Aucun')}</span>}</span>;
  return (
    <details ref={ref} className="gp-ebou">
      <summary className="gs-champ" aria-label={tradf('Éboueurs de {0}', equipe.nom)}>
        {noms.length ? noms.join(', ') : <span className="gs-discret">{trad('Aucun')}</span>}
      </summary>
      <div className="gp-ebou__liste">
        {eboueurs.length === 0 ? <span className="gs-discret">{trad('Aucun éboueur dans l’équipe terrain.')}</span> : null}
        {eboueurs.map((p) => {
          const coche = choisis.includes(p.id);
          const ailleurs = priseAilleurs(p.id);
          return (
            <label key={p.id} className={ailleurs && !coche ? 'gp-ebou__pris' : ''}>
              <input
                type="checkbox"
                checked={coche}
                disabled={Boolean(ailleurs) && !coche}
                onChange={(x) => onChange(x.target.checked ? [...choisis, p.id] : choisis.filter((i) => i !== p.id))}
              />
              <span>
                {p.nom}
                {p.equipeHabituelle === equipe.id ? trad(' (habituel)') : ''}
                {ailleurs && !coche ? <span className="gs-discret"> — {ailleurs}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
    </details>
  );
}
