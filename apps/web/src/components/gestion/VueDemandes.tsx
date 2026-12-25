'use client';

import { useNatures } from './VueNatures';
import { useEffect, useState } from 'react';
import { g, type DemandeGestion, type EquipeGestion, type Page } from '@/lib/gestion-api';
import { formaterPrix } from '@/lib/format';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, STATUT_DEMANDE, TYPE_DEMANDE } from './libelles';
import { FiltreZone } from './FiltreZone';
import { BoutonDetail, cliquable, Lignes, Tiroir } from './Fiche';
import { Avatar, Chargement, Confirmer, EnTete, Etat, ModaleFormulaire, Onglets, Pagination, TAILLE_PAGE, Vide } from './Petits';
import { imageOptimisee } from '@/lib/images';
import { trad, tradf } from '@/lib/i18n-gestion';

const ONGLETS = [
  { id: 'A_TRAITER', libelle: trad('À traiter') },
  { id: 'RECUE', libelle: trad('Reçues') },
  { id: 'PLANIFIEE', libelle: trad('Planifiées') },
  { id: 'TERMINEE', libelle: trad('Terminées') },
  { id: 'ANNULEE', libelle: trad('Annulées') },
];

const demain = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Comment l'abonné paie ce passage, et s'il est déjà payé. */
const paiementDemande = (d: { reglement?: string; regleeLe?: string | null; statut: string }) => {
  if (!d.reglement || d.reglement === 'CREDIT') return trad('payé avec le crédit');
  if (d.regleeLe) return d.reglement === 'FIN_DE_MOIS' ? trad('fin de mois, payé') : trad('après le passage, payé');
  if (d.statut === 'ANNULEE') return trad('rien à payer');
  return d.reglement === 'FIN_DE_MOIS' ? trad('à la fin du mois') : d.statut === 'TERMINEE' ? trad('à payer') : trad('à payer après le passage');
};

export function VueDemandes({ ctx }: { ctx: ContexteGestion }) {
  const nomsNatures = useNatures(ctx);
  const [statut, setStatut] = useState('');
  const [zone, setZone] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [statut, zone]);
  const parametres = new URLSearchParams({ ...(statut ? { statut } : {}), ...(zone ? { communeSlug: zone } : {}), page: String(page), taille: String(TAILLE_PAGE) }).toString();
  const { donnees: pageDemandes, erreur, recharger } = useCharge<Page<DemandeGestion>>(`/demandes?${parametres}`, ctx);
  const donnees = pageDemandes?.elements;
  const { donnees: equipes } = useCharge<EquipeGestion[]>(ctx.peut('demandes.traiter') ? '/equipes' : null, ctx);
  const { occupe, agir } = useAction(ctx);
  const [planif, setPlanif] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [date, setDate] = useState(demain());
  const [equipeId, setEquipeId] = useState('');

  function ouvrirPlanification(d: DemandeGestion) {
    setPlanif(d.id);
    setDate((d.datePlanifiee ?? d.dateSouhaitee ?? new Date(Date.now() + 86400000).toISOString()).slice(0, 10));
    setEquipeId(d.equipe?.id ?? '');
  }

  const actionsDemande = (d: DemandeGestion) =>
    ctx.peut('demandes.traiter') && (d.statut === 'RECUE' || d.statut === 'PLANIFIEE') ? (
                <div className="gs-actions-ligne">
                  <button className="gs-bouton gs-bouton--plein" onClick={() => ouvrirPlanification(d)}>
                    {d.statut === 'RECUE' ? trad('Planifier') : trad('Changer le jour')}
                  </button>
                  {d.statut === 'PLANIFIEE' ? (
                    <button
                      className="gs-bouton"
                      disabled={occupe}
                      onClick={() => void agir(() => g(`/demandes/${d.id}/terminer`, { corps: {} }), trad('Demande terminée.'), recharger)}
                    >
                      {trad('Marquer terminée')}
                    </button>
                  ) : null}
                  <Confirmer
                    libelle={trad('Annuler')}
                    question={d.regleeLe || !d.reglement || d.reglement === 'CREDIT' ? tradf('Annuler cette demande ? {0} seront rendus au crédit de l’abonné.', formaterPrix(d.cout)) : trad('Annuler cette demande ? L’abonné n’aura rien à payer.')}
                    occupe={occupe}
                    onConfirme={() => void agir(() => g(`/demandes/${d.id}/annuler`, { corps: {} }), trad('Demande annulée, crédit rendu.'), recharger)}
                  />
                </div>
              ) : null;
  const vue = detail ? donnees?.find((d) => d.id === detail) : undefined;

  return (
    <>
      <EnTete titre={trad('Demandes de passage')} aide={trad('Les passages demandés par les abonnés en plus de leur évacuation.')} />

      <Onglets
        etiquette={trad('État des demandes')}
        actif={statut || 'A_TRAITER'}
        onChange={(id) => setStatut(id === 'A_TRAITER' ? '' : id)}
        onglets={ONGLETS}
      />

      <div className="gs-barre-outils">
        <FiltreZone ctx={ctx} source={`/demandes/zones${statut ? `?statut=${statut}` : ''}`} valeur={zone} onChange={setZone} quoi="demandes" />
        {pageDemandes ? <span className="gs-discret">{pageDemandes.total} {trad('demande')}{pageDemandes.total > 1 ? 's' : ''}{zone ? trad(' dans cette zone') : ''}</span> : null}
      </div>

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : donnees.length === 0 ? (
        <Vide icone="demandes">{zone ? trad('Aucune demande dans cette zone.') : trad('Aucune demande ici.')}</Vide>
      ) : (
        <ul className="gs-cartes-liste gs-cartes-liste--grille gs-cartes-liste--larges">
          {donnees.map((d) => (
            <li key={d.id} className="gs-demande gs-cliquable" {...cliquable(() => setDetail(d.id), trad('Voir le détail de la demande'))}>
              <div className="gs-demande__tete">
                <div className="gs-personne">
                  <Avatar nom={d.menage.nom} photo={d.menage.photo ? imageOptimisee(d.menage.photo, 72, 72) : null} />
                  <div>
                  <strong>{d.menage.nom}</strong> <span className="gs-code gs-code--discret">{d.menage.code}</span>
                  <div className="gs-discret">
                    {d.menage.avenue}, {d.menage.parcelle} · {d.menage.commune.nom}
                    {d.menage.repere ? ` · ${d.menage.repere}` : ''}
                  </div>
                  <div className="gs-discret">
                    <a href={`tel:${d.menage.telephone}`}>{d.menage.telephone}</a>
                  </div>
                  </div>
                </div>
                <Etat statut={d.statut} libelle={STATUT_DEMANDE[d.statut] ?? d.statut} />
              </div>

              <p className="gs-demande__corps">
                {d.reference} · {TYPE_DEMANDE[d.type]}
                {d.dateSouhaitee ? tradf(' · souhaité le {0}', dateFr(d.dateSouhaitee)) : ''} · {formaterPrix(d.cout)} ({paiementDemande(d)})
                {nomsNatures(d.natures) ? <span className="gs-bloc gs-signale">{tradf('À évacuer : {0}', nomsNatures(d.natures))}</span> : null}
                {d.datePlanifiee ? tradf(' · planifié le {0}', dateFr(d.datePlanifiee)) : ''}
                {d.equipe ? ` · ${d.equipe.nom}` : ''}
              </p>

              {actionsDemande(d)}
              <BoutonDetail onClick={() => setDetail(d.id)} />
            </li>
          ))}
        </ul>
      )}
      {pageDemandes && pageDemandes.total > TAILLE_PAGE ? <Pagination page={page} taille={TAILLE_PAGE} total={pageDemandes.total} onChange={setPage} /> : null}
      {vue ? (
        <Tiroir
          etiquette={trad('Détail de la demande')}
          titre={vue.reference}
          sousTitre={TYPE_DEMANDE[vue.type]}
          etat={<Etat statut={vue.statut} libelle={STATUT_DEMANDE[vue.statut] ?? vue.statut} />}
          onFermer={() => setDetail(null)}
          actions={actionsDemande(vue)}
        >
          <Lignes
            lignes={[
              [trad('Abonné'), `${vue.menage.nom} · ${vue.menage.code}`],
              [trad('Téléphone'), <a key="tel" href={`tel:${vue.menage.telephone}`}>{vue.menage.telephone}</a>],
              [trad('Adresse'), `${vue.menage.avenue}, ${vue.menage.parcelle} · ${vue.menage.commune.nom}`],
              [trad('Repère'), vue.menage.repere],
              [trad('Demandée le'), dateFr(vue.creeLe)],
              [trad('Souhaitée le'), vue.dateSouhaitee ? dateFr(vue.dateSouhaitee) : null],
              [trad('Planifiée le'), vue.datePlanifiee ? dateFr(vue.datePlanifiee) : null],
              [trad('Équipe'), vue.equipe?.nom ?? null],
              [trad('Coût'), formaterPrix(vue.cout)],
              [trad('Paiement'), paiementDemande(vue)],
              [trad('À évacuer (signalé)'), nomsNatures(vue.natures) || null],
              ...(vue.rappels ? [[trad('Rappels envoyés'), tradf('{0} (dernier le {1})', String(vue.rappels), vue.rappelLe ? dateFr(vue.rappelLe) : '—')] as [string, string]] : []),
            ]}
          />
        </Tiroir>
      ) : null}
      {planif && donnees?.find((d) => d.id === planif) ? (() => {
        const d = donnees.find((x) => x.id === planif)!;
        return (
          <ModaleFormulaire
            titre={d.statut === 'RECUE' ? trad('Planifier le passage') : trad('Changer le jour du passage')}
            aide={tradf('{0} ({1}) · {2}, {3}. L’abonné est prévenu par SMS.', d.menage.nom, d.menage.code, d.menage.avenue, d.menage.commune.nom)}
            libelle={trad('Planifier')}
            occupe={occupe}
            desactive={!equipeId}
            onFermer={() => setPlanif(null)}
            onEnvoyer={() =>
              void agir(
                () => g(`/demandes/${d.id}/planifier`, { corps: { datePlanifiee: `${date}T08:00:00.000Z`, equipeId: equipeId || null } }),
                trad('Demande planifiée. L’abonné est prévenu.'),
                () => {
                  setPlanif(null);
                  recharger();
                },
              )
            }
          >
            <div className="gs-modale__deux">
              <label>
                {trad('Jour du passage')}
                <input className="gs-champ" type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} required autoFocus />
              </label>
              <label>
                {trad('Équipe')}
                <select className="gs-champ" value={equipeId} onChange={(e) => setEquipeId(e.target.value)} required>
                  <option value="">{trad('Choisir…')}</option>
                  {(equipes ?? []).map((e) => (
                    <option key={e.id} value={e.id}>{e.nom}</option>
                  ))}
                </select>
              </label>
            </div>
          </ModaleFormulaire>
        );
      })() : null}
    </>
  );
}
