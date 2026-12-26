'use client';

import { useNatures } from './VueNatures';
import { useState } from 'react';
import { g, type DetailTournee as Detail } from '@/lib/gestion-api';
import { imageOptimisee } from '@/lib/images';
import { ActionsPassage } from './ActionsPassage';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { IconeGestion } from './IconesGestion';
import { NIVEAU_CARBURANT, POINT_DE_CONTROLE, RESULTAT_PASSAGE, ROLE_AFFECTATION, STATUT_PASSAGE, TYPE_INCIDENT } from './libelles';
import { AjoutPassages } from './AjoutPassages';
import { Chargement, Confirmer, Etat, Personne, Vide, usePageLocale } from './Petits';
import { localeDates, trad, tradf } from '@/lib/i18n-gestion';

const heure = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString(localeDates(), { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' }) : null;
const longue = (date: string) => {
  const t = new Date(`${date}T00:00:00Z`).toLocaleDateString(localeDates(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const ETATS = [
  { id: '', libelle: trad('Tous') },
  { id: 'A_FAIRE', libelle: trad('À faire') },
  { id: 'FAIT', libelle: trad('À valider') },
  { id: 'VALIDE', libelle: trad('Validés') },
  { id: 'REFUSE', libelle: trad('Refusés') },
];

/** Une évacuation : l'équipe d'un jour, sa sortie avec le véhicule, ses passages et ses signalements. */
export function DetailTournee({ ctx, date, equipeId, onRetour }: { ctx: ContexteGestion; date: string; equipeId: string; onRetour: () => void }) {
  const nomsNatures = useNatures(ctx);
  const { donnees: t, erreur, recharger } = useCharge<Detail>(`/tournees/${date}/${equipeId}`, ctx);
  const { occupe, agir } = useAction(ctx);
  const [etat, setEtat] = useState('');
  const [recherche, setRecherche] = useState('');
  const [ajout, setAjout] = useState(false);
  const q = recherche.trim().toLowerCase();
  const filtres = (t?.passages ?? []).filter(
    (p) =>
      (!etat || p.statut === etat) &&
      (!q || [p.menage.nom, p.menage.code, p.menage.avenue, p.menage.quartier ?? '', p.menage.telephone].some((x) => x.toLowerCase().includes(q))),
  );
  const { visibles, barre } = usePageLocale(filtres, `${etat}${q}`);

  const retour = (
    <button type="button" className="gs-lien-fleche gs-lien-fleche--retour" onClick={onRetour}>
      <IconeGestion nom="gauche" taille={16} />
      {trad('Toutes les évacuations du jour')}
    </button>
  );
  if (!t) return <>{retour}<Chargement erreur={erreur} onReessayer={recharger} /></>;

  const b = t.bilan;
  const termines = b.faits + b.valides + b.refuses;
  const avancement = b.total ? Math.round((termines / b.total) * 100) : 0;
  const s = t.sortie;
  const a = t.affectation;
  const aValider = t.passages.filter((p) => p.statut === 'FAIT');

  return (
    <div className="gt-detail">
      {retour}
      <header className="gs-panneau gt-detail__tete">
        <div>
          <p className="gs-discret">{longue(date)}{t.equipe.commune ? ` · ${t.equipe.commune.nom}` : ''}</p>
          <h2>{t.equipe.nom}</h2>
          <p className="gs-discret">
            {!s?.departLe ? trad('Pas encore partie') : s.retourLe ? tradf('Rentrée à {0}', heure(s.retourLe)) : tradf('En route depuis {0}', heure(s.departLe))}
            {a ? (a.publieLe ? trad(' · planning publié') : trad(' · planning en brouillon')) : trad(' · pas de planning ce jour-là')}
          </p>
        </div>
        <div className="gt-detail__avancement" aria-label={tradf('{0} % des passages faits', avancement)}>
          <strong>{avancement} %</strong>
          <span className="gs-discret">{termines} {trad('passage')}{termines > 1 ? 's' : ''} {trad('sur')}{' '}{b.total}</span>
          <span className="gt-barre"><span style={{ width: `${avancement}%` }} /></span>
        </div>
        <div className="gs-actions-ligne">
          <button type="button" className="gs-bouton gs-bouton--plein" onClick={() => setAjout(true)}>{trad('Ajouter des abonnés')}</button>
          <button type="button" className="gs-bouton" onClick={() => ctx.aller('planning', date)}>{trad('Planning de ce jour')}</button>
          {aValider.length > 0 ? (
            <button
              type="button"
              className="gs-bouton gs-bouton--plein"
              disabled={occupe}
              onClick={() =>
                void agir(
                  async () => {
                    for (const p of aValider) await g(`/passages/${p.id}/valider`, { corps: {} });
                  },
                  tradf('{0} passage{1} validé{2}.', aValider.length, aValider.length > 1 ? 's' : '', aValider.length > 1 ? 's' : ''),
                  recharger,
                )
              }
            >
              {trad('Valider les')}{' '}{aValider.length} {trad('passage')}{aValider.length > 1 ? 's' : ''} {trad('faits')}
            </button>
          ) : null}
        </div>
      </header>

      <div className="gt-detail__grille">
        <section className="gs-panneau gt-bloc">
          <h3>{trad('Équipe du jour')}</h3>
          {!a || a.membres.length === 0 ? (
            <p className="gs-discret">{trad('Personne n’est affecté à cette équipe ce jour-là. Composez-la dans le planning.')}</p>
          ) : (
            <ul className="gt-membres">
              {a.membres.map((m) => (
                <li key={m.id}>
                  <Personne nom={m.nom} photo={m.photo} detail={<>{ROLE_AFFECTATION[m.role]} · <a href={`tel:${m.telephone}`}>{m.telephone}</a></>} />
                  {!m.prevenu && a.publieLe ? <span className="gs-etat gs-etat--attente">{trad('À prévenir')}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="gs-panneau gt-bloc">
          <h3>{trad('Véhicule et sortie')}</h3>
          <p>
            <strong>{a?.vehicule ? a.vehicule.nom : trad('Aucun véhicule')}</strong>
            {a?.vehicule?.plaque ? <span className="gt-plaque">{a.vehicule.plaque}</span> : null}
          </p>
          {!s?.departLe ? (
            <p className="gs-discret">{trad('Le chauffeur n’a pas encore noté le départ dans l’application terrain.')}</p>
          ) : (
            <ol className="gt-frise">
              <li>
                <strong>{trad('Départ')}{' '}{heure(s.departLe)}</strong>
                <span className="gs-discret">
                  {[s.departPar, s.kmDepart !== null ? `${s.kmDepart.toLocaleString(localeDates())} km` : null, s.carburantDepart ? `carburant ${NIVEAU_CARBURANT[s.carburantDepart]}` : null].filter(Boolean).join(' · ')}
                </span>
                {s.controlesRates.length ? <span className="gt-alerte">{trad('À revoir :')}{' '}{s.controlesRates.map((k) => POINT_DE_CONTROLE[k] ?? k).join(', ')}</span> : null}
              </li>
              <li className={s.retourLe ? '' : 'gt-frise--attente'}>
                <strong>{s.retourLe ? tradf('Retour {0}', heure(s.retourLe)) : trad('Pas encore rentrée')}</strong>
                {s.retourLe ? (
                  <span className="gs-discret">
                    {[
                      s.retourPar,
                      s.kmRetour !== null ? `${s.kmRetour.toLocaleString(localeDates())} km` : null,
                      s.kmRetour !== null && s.kmDepart !== null ? tradf('{0} km parcourus', (s.kmRetour - s.kmDepart).toLocaleString(localeDates())) : null,
                      s.carburantRetour ? `carburant ${NIVEAU_CARBURANT[s.carburantRetour]}` : null,
                      s.litresAjoutes ? tradf('{0} L ajoutés', s.litresAjoutes.toLocaleString(localeDates())) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                ) : null}
              </li>
            </ol>
          )}
          {s?.remarque ? <p className="gt-remarque">« {s.remarque} »</p> : null}
        </section>

        <section className="gs-panneau gt-bloc">
          <h3>{trad('Bilan')}</h3>
          <dl className="gt-bilan">
            <div><dt>{trad('À faire')}</dt><dd>{b.aFaire}</dd></div>
            <div><dt>{trad('À valider')}</dt><dd>{b.faits}</dd></div>
            <div><dt>{trad('Validés')}</dt><dd>{b.valides}</dd></div>
            <div><dt>{trad('Refusés')}</dt><dd>{b.refuses}</dd></div>
            <div><dt>{trad('Sacs collectés')}</dt><dd>{b.sacs}</dd></div>
          </dl>
          {Object.keys(b.resultats).length ? (
            <p className="gs-discret">
              {Object.entries(b.resultats)
                .sort((x, y) => y[1] - x[1])
                .map(([k, n]) => `${RESULTAT_PASSAGE[k] ?? k} : ${n}`)
                .join(' · ')}
            </p>
          ) : null}
        </section>

        {t.incidents.length ? (
          <section className="gs-panneau gt-bloc">
            <h3>{trad('Signalements')}</h3>
            <ul className="gt-incidents">
              {t.incidents.map((i) => (
                <li key={i.id}>
                  <div className="gt-incident__tete">
                    <strong>{TYPE_INCIDENT[i.type] ?? i.type}</strong>
                    <Etat statut={i.statut === 'OUVERT' ? 'RECUE' : 'TERMINEE'} libelle={i.statut === 'OUVERT' ? trad('À traiter') : trad('Résolu')} />
                  </div>
                  <span>{i.description}</span>
                  <span className="gs-discret">{[heure(i.creeLe), i.signalePar, i.vehicule].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <section className="gs-panneau gt-bloc">
        <div className="gt-bloc__tete">
          <h3>{trad('Passages (')}{t.passages.length})</h3>
          <div className="gt-filtres">
            <button type="button" className="gs-bouton" onClick={() => setAjout(true)}>{trad('+ Ajouter des abonnés')}</button>
            <select className="gs-champ" value={etat} onChange={(e) => setEtat(e.target.value)} aria-label={trad('État des passages')}>
              {ETATS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.libelle}
                  {x.id ? ` (${t.passages.filter((p) => p.statut === x.id).length})` : ''}
                </option>
              ))}
            </select>
            <input className="gs-champ" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={trad('Abonné, n°, avenue…')} aria-label={trad('Chercher un passage')} />
          </div>
        </div>
        {t.passages.length === 0 ? (
          <Vide icone="tournees" action={<button type="button" className="gs-bouton gs-bouton--plein" onClick={() => setAjout(true)}>{trad('Ajouter des abonnés')}</button>}>
            {trad('Aucun passage pour cette équipe ce jour-là. « Préparer l’évacuation » crée la liste de ses abonnés ; vous pouvez aussi en ajouter un par un.')}
          </Vide>
        ) : filtres.length === 0 ? (
          <p className="gs-discret">{trad('Aucun passage ne correspond à ces filtres.')}</p>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr>
                  <th>{trad('Abonné')}</th>
                  <th>{trad('Adresse')}</th>
                  <th>{trad('État')}</th>
                  <th>{trad('Résultat')}</th>
                  <th>{trad('Photos')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibles.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Personne nom={p.menage.nom} detail={<>{p.menage.code}{p.surDemande ? trad(' · sur demande') : ''}</>} />
                    </td>
                    <td>
                      {p.menage.avenue}, {p.menage.parcelle}
                      <span className="gs-discret">{[p.menage.quartier, p.menage.commune.nom].filter(Boolean).join(' · ')}</span>
                    </td>
                    <td>
                      <Etat statut={p.statut} libelle={STATUT_PASSAGE[p.statut]} />
                      {p.noteLe ? <span className="gs-discret">{heure(p.noteLe)}{p.agent ? ` · ${p.agent}` : ''}</span> : null}
                      {p.validePar ? <span className="gs-discret">{trad('par')}{' '}{p.validePar}</span> : null}
                    </td>
                    <td>
                      {p.resultat ? RESULTAT_PASSAGE[p.resultat] : '—'}
                      {p.nbSacs != null ? <span className="gs-discret">{p.nbSacs} {trad('sac')}{p.nbSacs > 1 ? 's' : ''}</span> : null}
                      {nomsNatures(p.natures) ? <span className="gs-discret">{nomsNatures(p.natures)}</span> : null}
                      {p.poidsKg != null ? <span className="gs-discret">{tradf('{0} kg', String(p.poidsKg).replace('.', ','))}{p.tri === 'TRIES' ? ` · ${trad('triés')}` : p.tri === 'EN_VRAC' ? ` · ${trad('en vrac')}` : ''}</span> : null}
                    </td>
                    <td>
                      <span className="gt-photos">
                        {[p.photoAvant, p.photoApres].filter(Boolean).map((u, n) => (
                          <a key={n} href={u!} target="_blank" rel="noreferrer" title={n === 0 && p.photoAvant ? trad('Avant') : trad('Après')}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={imageOptimisee(u, 96, 96)} alt="" width={40} height={40} />
                          </a>
                        ))}
                        {!p.photoAvant && !p.photoApres ? <span className="gs-discret">—</span> : null}
                      </span>
                    </td>
                    <td className="gs-droite">
                      <span className="gs-actions-ligne gs-actions-ligne--fin">
                        <ActionsPassage ctx={ctx} id={p.id} statut={p.statut} nom={p.menage.nom} onFini={recharger} />
                        {p.statut === 'A_FAIRE' ? (
                          <Confirmer
                            libelle={trad('Retirer')}
                            question={tradf('Retirer {0} de l’évacuation de ce jour ?', p.menage.nom)}
                            occupe={occupe}
                            onConfirme={() => void agir(() => g(`/passages/${p.id}`, { methode: 'DELETE' }), trad('Passage retiré.'), recharger)}
                          />
                        ) : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {barre}
      </section>
      {ajout ? (
        <AjoutPassages
          ctx={ctx}
          date={date}
          equipe={{ id: t.equipe.id, nom: t.equipe.nom }}
          onFermer={() => setAjout(false)}
          onFini={() => {
            setAjout(false);
            recharger();
          }}
        />
      ) : null}
    </div>
  );
}
