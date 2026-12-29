'use client';

import { useEffect, useState } from 'react';
import {
  g,
  type DetailMenage,
  type DeviseGestion,
  type EquipeGestion,
  type LigneMenage,
  type Page,
} from '@/lib/gestion-api';
import { formaterPrix } from '@/lib/format';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import {
  dateFr,
  dateHeureFr,
  FORMULE,
  MODES,
  moisFr,
  STATUT_DEMANDE,
  STATUT_MENAGE,
  STATUT_PAIEMENT,
  STATUT_PASSAGE,
  TYPE_DEMANDE,
} from './libelles';
import { useDevises } from './ChampMontant';
import { ChampsAbonnement, corpsAbonnement, erreurAbonnement, rythme, useGrille, type SaisieAbonnement } from './ChampsAbonnement';
import { FiltreZone } from './FiltreZone';
import { FormulaireAbonne } from './FormulaireAbonne';
import { ModaleInfosAbonne, SupprimerAbonne } from './InfosAbonne';
import { imageOptimisee } from '@/lib/images';
import { canalOuvert, useCanaux } from '@/lib/canaux';
import { Avatar, BoutonAjout, Chargement, Chiffres, Confirmer, EnTete, Etat, ModaleFormulaire, Onglets, Pagination, Personne, Vide } from './Petits';
import { langueGestion, localeDates, trad, tradf } from '@/lib/i18n-gestion';
import { ouvrirEnTantQue, type EspaceIncarne } from '@/lib/incarnation';
import { CarteAbonnes, PositionAbonne } from './CarteAbonnes';

export function VueAbonnes({ ctx }: { ctx: ContexteGestion }) {
  const [q, setQ] = useState('');
  const [recherche, setRecherche] = useState('');
  const filtreZone = ctx.filtre?.valeur.startsWith('zone:') ? ctx.filtre.valeur.slice(5) : null;
  const [statut, setStatut] = useState(filtreZone === null ? (ctx.filtre?.valeur ?? '') : '');
  const [page, setPage] = useState(1);
  // Les montants (prix convenu, crédit) restent au bureau : certains rôles de terrain ne les voient pas.
  const voirMontants = ctx.peut('abonnes.montants');
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [ajout, setAjout] = useState(false);
  const [zone, setZone] = useState(filtreZone ?? '');
  const [affichage, setAffichage] = useState<'liste' | 'carte'>('liste');
  // Un raccourci du tableau de bord (« comptes à valider ») choisit l'onglet à l'arrivée.
  useEffect(() => {
    if (ctx.filtre) {
      // « zone:lingwala » (détail d'une commune) filtre la zone ; sinon c'est l'état.
      if (ctx.filtre.valeur.startsWith('zone:')) {
        setZone(ctx.filtre.valeur.slice(5));
        setStatut('');
      } else setStatut(ctx.filtre.valeur);
      setPage(1);
    }
  }, [ctx.filtre]);

  const chemin = `/menages?page=${page}&taille=15${recherche ? `&q=${encodeURIComponent(recherche)}` : ''}${statut ? `&statut=${statut}` : ''}${zone ? `&communeSlug=${zone}` : ''}`;
  const { donnees, erreur, chargement, recharger } = useCharge<Page<LigneMenage> & { aValider: number }>(chemin, ctx);
  const { devises } = useDevises(ctx);

  return (
    <>
      <EnTete
        titre={trad('Abonnés')}
        aide={trad('Cherchez par nom, numéro d’abonné, téléphone ou avenue.')}
        actions={
          <>
            <div className="gs-bascule" role="group" aria-label={trad('Affichage')}>
              <button type="button" aria-pressed={affichage === 'liste'} onClick={() => setAffichage('liste')}>
                {trad('Liste')}
              </button>
              <button type="button" aria-pressed={affichage === 'carte'} onClick={() => setAffichage('carte')}>
                {/* « Carte » veut déjà dire « carte bancaire » dans le dictionnaire : libellé à part. */}
                {langueGestion() === 'en' ? 'Map' : 'Carte'}
              </button>
            </div>
            <BoutonAjout onClick={() => setAjout(true)}>{trad('Ajouter un abonné')}</BoutonAjout>
          </>
        }
      />

      {ajout ? (
        <FormulaireAbonne
          ctx={ctx}
          onFermer={() => setAjout(false)}
          onCree={(code) => {
            setAjout(false);
            // On montre le nouvel abonné : recherche sur son numéro, tous états confondus.
            setStatut('');
            setPage(1);
            setQ(code);
            setRecherche(code);
          }}
        />
      ) : null}

      <Onglets
        etiquette={trad('État des abonnés')}
        actif={statut || 'TOUS'}
        onChange={(id) => {
          setStatut(id === 'TOUS' ? '' : id);
          setPage(1);
        }}
        onglets={[
          { id: 'TOUS', libelle: trad('Tous') },
          ...Object.entries(STATUT_MENAGE).map(([id, libelle]) => ({ id, libelle, compte: id === 'A_VALIDER' ? donnees?.aValider : undefined })),
        ]}
      />

      {donnees ? (
        <Chiffres
          elements={[
            { libelle: statut ? STATUT_MENAGE[statut] ?? trad('Abonnés') : trad('Abonnés'), valeur: donnees.total },
            { libelle: trad('Inscriptions à valider'), valeur: donnees.aValider, ton: donnees.aValider ? 'attention' : undefined },
          ]}
        />
      ) : null}

      <form
        className="gs-filtres gs-filtres--panneau"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setRecherche(q.trim());
        }}
      >
        <input
          className="gs-champ"
          type="search"
          placeholder={trad('Rechercher un abonné…')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={trad('Rechercher un abonné')}
        />
        <FiltreZone
          ctx={ctx}
          source={`/menages/zones${statut ? `?statut=${statut}` : ''}`}
          valeur={zone}
          onChange={(z) => {
            setZone(z);
            setPage(1);
          }}
          quoi="abonnés"
        />
        <button className="gs-bouton gs-bouton--plein">{trad('Chercher')}</button>
      </form>

      {affichage === 'carte' ? (
        <CarteAbonnes ctx={ctx} statut={statut} zone={zone} onChoisir={setOuvert} />
      ) : !donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.elements.length === 0 ? (
        <Vide icone="abonnes">{zone ? trad('Aucun abonné ne correspond dans cette zone.') : trad('Aucun abonné ne correspond.')}</Vide>
      ) : (
        <div className={`gs-tableau-boite${chargement ? ' gs-charge' : ''}`}>
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>N°</th>
                <th>{trad('Abonné')}</th>
                <th>{trad('Adresse')}</th>
                <th>{trad('Formule')}</th>
                {voirMontants ? <th className="gs-droite">{trad('Montant')}</th> : null}
                <th>{trad('État')}</th>
              </tr>
            </thead>
            <tbody>
              {donnees.elements.map((m) => (
                <tr key={m.id} className="gs-cliquable" onClick={() => setOuvert(m.id)}>
                  <td>
                    <button className="gs-lien" onClick={() => setOuvert(m.id)}>
                      {m.code}
                    </button>
                  </td>
                  <td><Personne nom={m.nom} detail={m.telephone} photo={m.photo ? imageOptimisee(m.photo, 72, 72) : null} /></td>
                  <td>
                    {m.avenue}, {m.parcelle}{m.quartier ? ` · ${m.quartier}` : ''} · {m.commune.nom}
                  </td>
                  <td>{FORMULE[m.formule]}{m.typeAbonne ? <span className="gs-discret">{trad(m.typeAbonne)}</span> : null}</td>
                  {voirMontants ? <td className="gs-droite"><MontantContrat prix={m.prix} devise={m.prixDevise} formule={m.formule} devises={devises} /></td> : null}
                  <td>
                    <Etat statut={m.statut} libelle={STATUT_MENAGE[m.statut] ?? m.statut} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {donnees ? <Pagination page={donnees.page} taille={donnees.taille} total={donnees.total} onChange={setPage} /> : null}

      {ouvert ? <FicheAbonne id={ouvert} ctx={ctx} onFermer={() => setOuvert(null)} onMaj={recharger} /> : null}
    </>
  );
}

function FicheAbonne({
  id,
  ctx,
  onFermer,
  onMaj,
}: {
  id: string;
  ctx: ContexteGestion;
  onFermer: () => void;
  onMaj: () => void;
}) {
  const canaux = useCanaux();
  const { donnees: m, erreur, recharger } = useCharge<DetailMenage>(`/menages/${id}`, ctx);
  const { devises: devisesFiche } = useDevises(ctx);
  const { donnees: equipes } = useCharge<EquipeGestion[]>(ctx.peut('abonnes.gerer') ? '/equipes' : null, ctx);
  const { occupe, agir } = useAction(ctx);
  const [statut, setStatut] = useState<string | null>(null);
  const [equipeId, setEquipeId] = useState<string | null>(null);
  const [abonnement, setAbonnement] = useState(false);
  const [infos, setInfos] = useState(false);
  const montants = ctx.peut('abonnes.montants');

  const statutActuel = statut ?? m?.statut ?? 'ACTIF';
  const equipeActuelle = equipeId ?? m?.equipe?.id ?? '';
  const modifie = m && (statutActuel !== m.statut || equipeActuelle !== (m.equipe?.id ?? ''));

  return (
    <div className="gs-tiroir" role="dialog" aria-modal="true" aria-label={trad('Fiche abonné')}>
      <button className="gs-tiroir__fond" onClick={onFermer} aria-label={trad('Fermer')} />
      <aside className="gs-tiroir__corps">
        <div className="gs-tiroir__tete">
          <h2 className="gs-tiroir__titre-photo">
            {m ? <Avatar nom={m.nom} photo={m.photo ? imageOptimisee(m.photo, 96, 96) : null} taille={40} /> : null}
            {m ? m.nom : trad('Abonné')}
          </h2>
          <button className="gs-bouton" onClick={onFermer}>
            {trad('Fermer')}
          </button>
        </div>

        {!m ? (
          <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
        ) : (
          <>
            <dl className="gs-fiche">
              <div><dt>{trad('N° d’abonné')}</dt><dd>{m.code}</dd></div>
              <div><dt>{trad('Téléphone')}</dt><dd><a href={`tel:${m.telephone}`}>{m.telephone}</a></dd></div>
              <div><dt>{trad('Adresse')}</dt><dd>{m.avenue}{trad(', parcelle')}{' '}{m.parcelle}{m.quartier ? ` · ${m.quartier}` : ''} · {m.commune.nom}</dd></div>
              {m.repere ? <div><dt>{trad('Repère')}</dt><dd>{m.repere}</dd></div> : null}
              <div><dt>{trad('Formule')}</dt><dd>{FORMULE[m.formule]}{m.typeAbonne ? ` · ${trad(m.typeAbonne)}` : ''}</dd></div>
              {!montants ? null : <div><dt>{trad('Prix à payer')}</dt><dd>{m.prix !== null ? <MontantContrat prix={m.prix} devise={m.prixDevise} formule={m.formule} devises={devisesFiche} detail /> : <span className="gs-discret">{trad('Non renseigné')}</span>}</dd></div>}
              {m.formule === 'MENSUELLE' ? <div><dt>{trad('Évacuations')}</dt><dd>{rythme(m.evacuationsParSemaine, m.joursPassage) ?? <span className="gs-discret">{trad('Non renseignées')}</span>}</dd></div> : null}
              {montants && m.dus && (m.dus.aPayer > 0 || m.dus.aVenir > 0) ? (
                <div>
                  <dt>{trad('Passages en plus à payer')}</dt>
                  <dd>
                    <strong className={m.dus.aPayer > 0 ? 'gs-a-payer' : undefined}>{formaterPrix(m.dus.aPayer)}</strong>
                    {m.dus.aVenir > 0 ? <span className="gs-discret">{tradf('+ {0} pour des passages pas encore faits', formaterPrix(m.dus.aVenir))}</span> : null}
                    {m.dus.finDeMois > 0 ? <span className="gs-discret">{tradf('dont {0} sur le paiement du mois', formaterPrix(m.dus.finDeMois))}</span> : null}
                  </dd>
                </div>
              ) : null}
              {m.formule === 'MENSUELLE' && m.moisAbonnement?.length ? (
                <div>
                  <dt>{trad('Mois d’abonnement')}</dt>
                  <dd className="gs-mois-abonnement">
                    {m.moisAbonnement.map((x) => (
                      <span key={x.mois} className={`gs-etat gs-etat--${x.etat === 'PAYE' ? 'ok' : x.etat === 'EN_COURS' ? 'attente' : 'neutre'}`}>
                        {moisFr(x.mois)} · {x.etat === 'PAYE' ? trad('payé') : x.etat === 'EN_COURS' ? trad('en cours') : trad('à payer')}
                      </span>
                    ))}
                  </dd>
                </div>
              ) : null}
              {m.formule === 'PAR_PASSAGE' && montants ? <div><dt>{trad('Crédit collecte')}</dt><dd>{formaterPrix(m.credit)}</dd></div> : null}
              <div><dt>{trad('Alertes')}</dt><dd>{[m.alerteSms && canalOuvert(canaux, 'SMS') ? 'SMS' : null, m.alerteWa && canalOuvert(canaux, 'WHATSAPP') ? trad('WhatsApp') : null, m._count?.appareils && canalOuvert(canaux, 'PUSH') ? tradf('push ({0} téléphone(s))', m._count.appareils) : null].filter(Boolean).join(' + ') || trad('Aucune')} · {m.langue === 'EN' ? trad('English') : trad('Français')}</dd></div>
              <div><dt>{trad('Inscrit le')}</dt><dd>{dateFr(m.creeLe)}{m.inscritPar ? ` · ${tradf('sur le terrain par {0}', m.inscritPar.nom)}` : ''}</dd></div>
            </dl>
            {ctx.peut('abonnes.gerer') ? (
              <div className="gs-actions-ligne gs-fiche-actions">
                <button type="button" className="gs-bouton" onClick={() => setInfos(true)}>
                  {trad('Modifier les informations')}
                </button>
                {m.statut !== 'A_VALIDER' ? (
                  <button type="button" className="gs-bouton" onClick={() => setAbonnement(true)}>
                    {trad('Modifier l’abonnement')}
                  </button>
                ) : null}

            <PositionAbonne ctx={ctx} m={m} onChange={recharger} />

            {m.statut === 'A_VALIDER' ? (
              <ValidationCompte
                m={m}
                equipes={equipes ?? []}
                occupe={occupe}
                peut={ctx.peut('abonnes.gerer')}
                onValider={(equipe) =>
                  void agir(
                    () => g(`/menages/${m.id}/valider`, { corps: equipe ? { equipeId: equipe } : {} }),
                    trad('Compte validé : l’abonné a été prévenu par SMS.'),
                    () => {
                      recharger();
                      onMaj();
                    },
                  )
                }
                onRefuser={(motif) =>
                  void agir(
                    () => g(`/menages/${m.id}/refuser`, { corps: motif ? { motif } : {} }),
                    trad('Inscription refusée : l’abonné a été prévenu.'),
                    () => {
                      recharger();
                      onMaj();
                    },
                  )
                }
              />
            ) : ctx.peut('abonnes.gerer') ? (
              <form
                className="gs-formulaire gs-formulaire--ligne"
                onSubmit={(e) => {
                  e.preventDefault();
                  void agir(
                    () => g(`/menages/${m.id}`, { methode: 'PATCH', corps: { statut: statutActuel, equipeId: equipeActuelle || null } }),
                    trad('Fiche mise à jour.'),
                    () => {
                      recharger();
                      onMaj();
                    },
                  );
                }}
              >
                <label>
                  {trad('État')}
                  <select className="gs-champ" value={statutActuel} onChange={(e) => setStatut(e.target.value)}>
                    {Object.entries(STATUT_MENAGE)
                      .filter(([k]) => k !== 'A_VALIDER')
                      .map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                  </select>
                </label>
                <label>
                  {trad('Équipe de collecte')}
                  <select className="gs-champ" value={equipeActuelle} onChange={(e) => setEquipeId(e.target.value)}>
                    <option value="">{trad('Aucune')}</option>
                    {(equipes ?? []).map((e) => (
                      <option key={e.id} value={e.id}>{e.nom}</option>
                    ))}
                  </select>
                </label>
                <button className="gs-bouton gs-bouton--plein" disabled={!modifie || occupe}>
                  {trad('Enregistrer')}
                </button>
              </form>
            ) : null}

                <SupprimerAbonne
                  ctx={ctx}
                  m={m}
                  onSupprime={() => {
                    onMaj();
                    onFermer();
                  }}
                  onResilie={() => {
                    recharger();
                    onMaj();
                  }}
                />
              </div>
            ) : null}
            {infos ? (
              <ModaleInfosAbonne
                ctx={ctx}
                m={m}
                onFermer={() => setInfos(false)}
                onFini={() => {
                  setInfos(false);
                  recharger();
                  onMaj();
                }}
              />
            ) : null}
            {ctx.estAdmin && !ctx.agent.incarnation ? (
              <button
                type="button"
                className="gs-bouton"
                disabled={occupe}
                onClick={() =>
                  void agir(async () => {
                    const r = await g<{ jeton: string; espace: EspaceIncarne }>('/incarner', { corps: { menageId: m.id } });
                    ouvrirEnTantQue(r.jeton, r.espace, langueGestion());
                  }, '')
                }
              >
                {trad('Ouvrir son espace')}
              </button>
            ) : null}
            {abonnement ? (
              <ModaleAbonnement
                ctx={ctx}
                m={m}
                onFermer={() => setAbonnement(false)}
                onFini={() => {
                  setAbonnement(false);
                  recharger();
                  onMaj();
                }}
              />
            ) : null}

            <h3>{trad('Demandes')}</h3>
            {m.demandes.length === 0 ? <Vide>{trad('Aucune demande.')}</Vide> : (
              <ul className="gs-liste">
                {m.demandes.map((d) => (
                  <li key={d.id}>
                    {d.reference} · {TYPE_DEMANDE[d.type]} <Etat statut={d.statut} libelle={STATUT_DEMANDE[d.statut] ?? d.statut} />
                    <span className="gs-discret">{dateFr(d.creeLe)}</span>
                  </li>
                ))}
              </ul>
            )}

            <h3>{trad('Paiements')}</h3>
            {m.paiements.length === 0 ? <Vide>{trad('Aucun paiement.')}</Vide> : (
              <ul className="gs-liste">
                {m.paiements.map((p) => (
                  <li key={p.id}>
                    {montants ? `${formaterPrix(p.montant)} · ` : ''}{MODES[p.mode] ?? p.mode} <Etat statut={p.statut} libelle={STATUT_PAIEMENT[p.statut] ?? p.statut} />
                    <span className="gs-discret">{p.reference} · {dateFr(p.creeLe)}</span>
                  </li>
                ))}
              </ul>
            )}

            <h3>{trad('Passages')}</h3>
            {m.passages.length === 0 ? <Vide>{trad('Aucun passage.')}</Vide> : (
              <ul className="gs-liste">
                {m.passages.map((p) => (
                  <li key={p.id}>
                    {dateFr(p.date)} <Etat statut={p.statut} libelle={STATUT_PASSAGE[p.statut] ?? p.statut} />
                  </li>
                ))}
              </ul>
            )}

            <h3>{trad('Derniers messages envoyés')}</h3>
            {m.notifications.length === 0 ? <Vide>{trad('Aucun message.')}</Vide> : (
              <ul className="gs-liste">
                {m.notifications.map((n) => (
                  <li key={n.id}>
                    {n.contenu}
                    <span className="gs-discret">{n.canal === 'WHATSAPP' ? trad('WhatsApp') : n.canal === 'PUSH' ? trad('Push') : 'SMS'} · {dateHeureFr(n.creeLe)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

/** Vérification d'un compte créé par l'abonné : adresse, commune, équipe de collecte. */
function ValidationCompte({
  m,
  equipes,
  occupe,
  peut,
  onValider,
  onRefuser,
}: {
  m: DetailMenage;
  equipes: EquipeGestion[];
  occupe: boolean;
  peut: boolean;
  onValider: (equipeId: string) => void;
  onRefuser: (motif: string) => void;
}) {
  const desservie = m.commune.statut === 'OUVERTE';
  const [equipeId, setEquipeId] = useState('');
  const [motif, setMotif] = useState('');

  return (
    <section className="gs-validation" aria-label={trad('Validation du compte')}>
      <h3>{trad('Compte à valider')}</h3>
      <p>
        {m.nom} {trad('s’est inscrit·e le')}{' '}{dateFr(m.creeLe)}{trad('. Vérifiez que l’adresse existe :')}{' '}
        <strong>
          {m.avenue}{trad(', parcelle')}{' '}{m.parcelle}
          {m.repere ? ` (${m.repere})` : ''} · {m.commune.nom}
        </strong>
        .
      </p>
      {!desservie ? (
        <p className="gs-validation__note">
          {m.commune.nom} {trad('n’est pas encore desservie. Vous pouvez valider le compte : l’abonné est prévenu que le service démarrera à l’ouverture de la commune.')}
        </p>
      ) : null}
      {peut ? (
        <>
          {desservie ? (
            <label>
              {trad('Équipe de collecte (facultatif)')}
              <select className="gs-champ" value={equipeId} onChange={(e) => setEquipeId(e.target.value)}>
                <option value="">{trad('À choisir plus tard')}</option>
                {equipes.map((e) => (
                  <option key={e.id} value={e.id}>{e.nom}</option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="gs-actions-ligne">
            <button className="gs-bouton gs-bouton--plein" disabled={occupe} onClick={() => onValider(desservie ? equipeId : '')}>
              {trad('Valider le compte')}
            </button>
          </div>
          <details className="gs-validation__refus">
            <summary>{trad('Refuser l’inscription')}</summary>
            <label>
              {trad('Motif envoyé à l’abonné (facultatif)')}
              <input className="gs-champ" value={motif} maxLength={160} onChange={(e) => setMotif(e.target.value)} placeholder={trad('Adresse introuvable')} />
            </label>
            <button className="gs-bouton gs-bouton--danger-plein" disabled={occupe} onClick={() => onRefuser(motif.trim())}>
              {trad('Refuser et prévenir')}
            </button>
          </details>
        </>
      ) : (
        <p className="gs-discret">{trad('La validation est faite par un superviseur ou la direction.')}</p>
      )}
    </section>
  );
}

/** Formule, type d'abonné, prix et rythme de passage d'un abonné existant. */
function ModaleAbonnement({ ctx, m, onFermer, onFini }: { ctx: ContexteGestion; m: DetailMenage; onFermer: () => void; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const { devises } = useDevises(ctx);
  const grille = useGrille();
  const [quartier, setQuartier] = useState(m.quartier ?? '');
  const [abo, setAbo] = useState<SaisieAbonnement>({
    formule: m.formule,
    tarifId: m.tarifId ?? '',
    prix: m.prix !== null ? String(m.prix).replace('.', ',') : '',
    prixDevise: m.prixDevise ?? 'CDF',
    evacuations: String(m.evacuationsParSemaine ?? (m.joursPassage.length || 2)),
    jours: m.joursPassage,
  });
  const incoherence = erreurAbonnement(abo);
  return (
    <ModaleFormulaire
      titre={tradf('Abonnement de {0}', m.nom)}
      aide={trad('Le prix et les jours enregistrés ici sont ceux convenus avec l’abonné.')}
      large
      occupe={occupe}
      desactive={Boolean(incoherence)}
      onFermer={onFermer}
      onEnvoyer={() =>
        void agir(() => g(`/menages/${m.id}`, { methode: 'PATCH', corps: { ...corpsAbonnement(abo), quartier: quartier || null } }), trad('Abonnement mis à jour.'), onFini)
      }
    >
      <label>
        {trad('Quartier de l’abonné (secteur de passage)')}
        <input className="gs-champ" value={quartier} onChange={(e) => setQuartier(e.target.value)} maxLength={80} placeholder={trad('Bon Marché')} />
        <span className="gs-discret">{trad('Le quartier où habite l’abonné : il le rattache à l’équipe qui passe dans ce secteur. Il ne change pas le prix.')}</span>
      </label>
      <ChampsAbonnement s={abo} onChange={setAbo} devises={devises} grille={grille} />
      {incoherence ? <p className="gs-modale__note">{incoherence}</p> : null}
      {m.statut !== 'RESILIE' ? (
        <div className="gs-modale__danger">
          <p className="gs-discret">{trad('L’abonné ne veut plus du service : résiliez son abonnement. Les passages s’arrêtent ; son historique et ses paiements restent.')}</p>
          <Confirmer
            libelle={trad('Résilier l’abonnement')}
            question={tradf('Résilier l’abonnement de {0} ?', m.nom)}
            occupe={occupe}
            onConfirme={() => void agir(() => g(`/menages/${m.id}`, { methode: 'PATCH', corps: { statut: 'RESILIE' } }), trad('Abonnement résilié.'), onFini)}
          />
        </div>
      ) : null}
    </ModaleFormulaire>
  );
}

/**
 * Le montant du contrat dans sa devise (CDF ou USD), avec dessous l'équivalent dans l'autre
 * devise au taux du jour : francs pour un contrat en dollars, dollars pour un contrat en francs.
 */
function MontantContrat({
  prix,
  devise,
  formule,
  devises,
  detail,
}: {
  prix: number | null;
  devise: string | null;
  formule: LigneMenage['formule'];
  devises: DeviseGestion[];
  detail?: boolean;
}) {
  if (prix === null) return <span className="gs-discret">—</span>;
  const code = devise || 'CDF';
  const nb = (n: number, dec = 0) =>
    n.toLocaleString(localeDates(), { minimumFractionDigits: 0, maximumFractionDigits: dec }).replace(/ | /g, ' ');
  const texte = (n: number, c: string) => `${nb(n, c === 'CDF' ? 0 : 2)} ${c === 'CDF' ? 'FC' : c}`;
  const taux = (c: string) => devises.find((d) => d.code === c)?.taux ?? 0;
  let equivalent: string | null = null;
  if (code !== 'CDF' && taux(code) > 0) equivalent = texte(prix * taux(code), 'CDF');
  else if (code === 'CDF' && taux('USD') > 0) equivalent = texte(prix / taux('USD'), 'USD');
  const periode = formule === 'MENSUELLE' ? trad(' par mois') : trad(' par passage');
  return (
    <>
      <strong style={{ whiteSpace: 'nowrap' }}>{texte(prix, code)}</strong>
      {detail ? periode : null}
      {equivalent ? <span className="gs-discret" style={{ whiteSpace: 'nowrap' }}>≈ {equivalent}</span> : null}
    </>
  );
}
