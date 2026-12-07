'use client';

import { useState } from 'react';
import { g, type DetailTournee as Detail } from '@/lib/gestion-api';
import { imageOptimisee } from '@/lib/images';
import { ActionsPassage } from './ActionsPassage';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { IconeGestion } from './IconesGestion';
import { NIVEAU_CARBURANT, POINT_DE_CONTROLE, RESULTAT_PASSAGE, ROLE_AFFECTATION, STATUT_PASSAGE, TYPE_INCIDENT } from './libelles';
import { Chargement, Etat, Personne, Vide, usePageLocale } from './Petits';

const heure = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' }) : null;
const longue = (date: string) => {
  const t = new Date(`${date}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const ETATS = [
  { id: '', libelle: 'Tous' },
  { id: 'A_FAIRE', libelle: 'À faire' },
  { id: 'FAIT', libelle: 'À valider' },
  { id: 'VALIDE', libelle: 'Validés' },
  { id: 'REFUSE', libelle: 'Refusés' },
];

/** Une tournée : l'équipe d'un jour, sa sortie avec le véhicule, ses passages et ses signalements. */
export function DetailTournee({ ctx, date, equipeId, onRetour }: { ctx: ContexteGestion; date: string; equipeId: string; onRetour: () => void }) {
  const { donnees: t, erreur, recharger } = useCharge<Detail>(`/tournees/${date}/${equipeId}`, ctx);
  const { occupe, agir } = useAction(ctx);
  const [etat, setEtat] = useState('');
  const [recherche, setRecherche] = useState('');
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
      Toutes les tournées du jour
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
            {!s?.departLe ? 'Pas encore partie' : s.retourLe ? `Rentrée à ${heure(s.retourLe)}` : `En route depuis ${heure(s.departLe)}`}
            {a ? (a.publieLe ? ' · planning publié' : ' · planning en brouillon') : ' · pas de planning ce jour-là'}
          </p>
        </div>
        <div className="gt-detail__avancement" aria-label={`${avancement} % des passages faits`}>
          <strong>{avancement} %</strong>
          <span className="gs-discret">{termines} passage{termines > 1 ? 's' : ''} sur {b.total}</span>
          <span className="gt-barre"><span style={{ width: `${avancement}%` }} /></span>
        </div>
        <div className="gs-actions-ligne">
          <button type="button" className="gs-bouton" onClick={() => ctx.aller('planning', date)}>Planning de ce jour</button>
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
                  `${aValider.length} passage${aValider.length > 1 ? 's' : ''} validé${aValider.length > 1 ? 's' : ''}.`,
                  recharger,
                )
              }
            >
              Valider les {aValider.length} passage{aValider.length > 1 ? 's' : ''} faits
            </button>
          ) : null}
        </div>
      </header>

      <div className="gt-detail__grille">
        <section className="gs-panneau gt-bloc">
          <h3>Équipe du jour</h3>
          {!a || a.membres.length === 0 ? (
            <p className="gs-discret">Personne n’est affecté à cette équipe ce jour-là. Composez-la dans le planning.</p>
          ) : (
            <ul className="gt-membres">
              {a.membres.map((m) => (
                <li key={m.id}>
                  <Personne nom={m.nom} photo={m.photo} detail={<>{ROLE_AFFECTATION[m.role]} · <a href={`tel:${m.telephone}`}>{m.telephone}</a></>} />
                  {!m.prevenu && a.publieLe ? <span className="gs-etat gs-etat--attente">À prévenir</span> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="gs-panneau gt-bloc">
          <h3>Véhicule et sortie</h3>
          <p>
            <strong>{a?.vehicule ? a.vehicule.nom : 'Aucun véhicule'}</strong>
            {a?.vehicule?.plaque ? <span className="gt-plaque">{a.vehicule.plaque}</span> : null}
          </p>
          {!s?.departLe ? (
            <p className="gs-discret">Le chauffeur n’a pas encore noté le départ dans l’application terrain.</p>
          ) : (
            <ol className="gt-frise">
              <li>
                <strong>Départ {heure(s.departLe)}</strong>
                <span className="gs-discret">
                  {[s.departPar, s.kmDepart !== null ? `${s.kmDepart.toLocaleString('fr-FR')} km` : null, s.carburantDepart ? `carburant ${NIVEAU_CARBURANT[s.carburantDepart]}` : null].filter(Boolean).join(' · ')}
                </span>
                {s.controlesRates.length ? <span className="gt-alerte">À revoir : {s.controlesRates.map((k) => POINT_DE_CONTROLE[k] ?? k).join(', ')}</span> : null}
              </li>
              <li className={s.retourLe ? '' : 'gt-frise--attente'}>
                <strong>{s.retourLe ? `Retour ${heure(s.retourLe)}` : 'Pas encore rentrée'}</strong>
                {s.retourLe ? (
                  <span className="gs-discret">
                    {[
                      s.retourPar,
                      s.kmRetour !== null ? `${s.kmRetour.toLocaleString('fr-FR')} km` : null,
                      s.kmRetour !== null && s.kmDepart !== null ? `${(s.kmRetour - s.kmDepart).toLocaleString('fr-FR')} km parcourus` : null,
                      s.carburantRetour ? `carburant ${NIVEAU_CARBURANT[s.carburantRetour]}` : null,
                      s.litresAjoutes ? `${s.litresAjoutes.toLocaleString('fr-FR')} L ajoutés` : null,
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
          <h3>Bilan</h3>
          <dl className="gt-bilan">
            <div><dt>À faire</dt><dd>{b.aFaire}</dd></div>
            <div><dt>À valider</dt><dd>{b.faits}</dd></div>
            <div><dt>Validés</dt><dd>{b.valides}</dd></div>
            <div><dt>Refusés</dt><dd>{b.refuses}</dd></div>
            <div><dt>Sacs collectés</dt><dd>{b.sacs}</dd></div>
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
            <h3>Signalements</h3>
            <ul className="gt-incidents">
              {t.incidents.map((i) => (
                <li key={i.id}>
                  <div className="gt-incident__tete">
                    <strong>{TYPE_INCIDENT[i.type] ?? i.type}</strong>
                    <Etat statut={i.statut === 'OUVERT' ? 'RECUE' : 'TERMINEE'} libelle={i.statut === 'OUVERT' ? 'À traiter' : 'Résolu'} />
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
          <h3>Passages ({t.passages.length})</h3>
          <div className="gt-filtres">
            <select className="gs-champ" value={etat} onChange={(e) => setEtat(e.target.value)} aria-label="État des passages">
              {ETATS.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.libelle}
                  {x.id ? ` (${t.passages.filter((p) => p.statut === x.id).length})` : ''}
                </option>
              ))}
            </select>
            <input className="gs-champ" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Abonné, n°, avenue…" aria-label="Chercher un passage" />
          </div>
        </div>
        {t.passages.length === 0 ? (
          <Vide icone="tournees">Aucun passage pour cette équipe ce jour-là. « Préparer la tournée » crée la liste de ses abonnés.</Vide>
        ) : filtres.length === 0 ? (
          <p className="gs-discret">Aucun passage ne correspond à ces filtres.</p>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr>
                  <th>Abonné</th>
                  <th>Adresse</th>
                  <th>État</th>
                  <th>Résultat</th>
                  <th>Photos</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibles.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Personne nom={p.menage.nom} detail={<>{p.menage.code}{p.surDemande ? ' · sur demande' : ''}</>} />
                    </td>
                    <td>
                      {p.menage.avenue}, {p.menage.parcelle}
                      <span className="gs-discret">{[p.menage.quartier, p.menage.commune.nom].filter(Boolean).join(' · ')}</span>
                    </td>
                    <td>
                      <Etat statut={p.statut} libelle={STATUT_PASSAGE[p.statut]} />
                      {p.noteLe ? <span className="gs-discret">{heure(p.noteLe)}{p.agent ? ` · ${p.agent}` : ''}</span> : null}
                      {p.validePar ? <span className="gs-discret">par {p.validePar}</span> : null}
                    </td>
                    <td>
                      {p.resultat ? RESULTAT_PASSAGE[p.resultat] : '—'}
                      {p.nbSacs != null ? <span className="gs-discret">{p.nbSacs} sac{p.nbSacs > 1 ? 's' : ''}</span> : null}
                    </td>
                    <td>
                      <span className="gt-photos">
                        {[p.photoAvant, p.photoApres].filter(Boolean).map((u, n) => (
                          <a key={n} href={u!} target="_blank" rel="noreferrer" title={n === 0 && p.photoAvant ? 'Avant' : 'Après'}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={imageOptimisee(u, 96, 96)} alt="" width={40} height={40} />
                          </a>
                        ))}
                        {!p.photoAvant && !p.photoApres ? <span className="gs-discret">—</span> : null}
                      </span>
                    </td>
                    <td className="gs-droite">
                      <ActionsPassage ctx={ctx} id={p.id} statut={p.statut} onFini={recharger} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {barre}
      </section>
    </div>
  );
}
