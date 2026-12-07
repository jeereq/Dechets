'use client';

import { useEffect, useState } from 'react';
import {
  g,
  type DetailMenage,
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
import { BoutonAjout, Chargement, Chiffres, EnTete, Etat, ModaleFormulaire, Onglets, Pagination, Personne, Vide } from './Petits';

export function VueAbonnes({ ctx }: { ctx: ContexteGestion }) {
  const [q, setQ] = useState('');
  const [recherche, setRecherche] = useState('');
  const [statut, setStatut] = useState(ctx.filtre?.valeur ?? '');
  const [page, setPage] = useState(1);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [ajout, setAjout] = useState(false);
  const [zone, setZone] = useState('');
  // Un raccourci du tableau de bord (« comptes à valider ») choisit l'onglet à l'arrivée.
  useEffect(() => {
    if (ctx.filtre) {
      setStatut(ctx.filtre.valeur);
      setPage(1);
    }
  }, [ctx.filtre]);

  const chemin = `/menages?page=${page}&taille=15${recherche ? `&q=${encodeURIComponent(recherche)}` : ''}${statut ? `&statut=${statut}` : ''}${zone ? `&communeSlug=${zone}` : ''}`;
  const { donnees, erreur, chargement, recharger } = useCharge<Page<LigneMenage> & { aValider: number }>(chemin, ctx);

  return (
    <>
      <EnTete
        titre="Abonnés"
        aide="Cherchez par nom, numéro d’abonné, téléphone ou avenue."
        actions={<BoutonAjout onClick={() => setAjout(true)}>Ajouter un abonné</BoutonAjout>}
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
        etiquette="État des abonnés"
        actif={statut || 'TOUS'}
        onChange={(id) => {
          setStatut(id === 'TOUS' ? '' : id);
          setPage(1);
        }}
        onglets={[
          { id: 'TOUS', libelle: 'Tous' },
          ...Object.entries(STATUT_MENAGE).map(([id, libelle]) => ({ id, libelle, compte: id === 'A_VALIDER' ? donnees?.aValider : undefined })),
        ]}
      />

      {donnees ? (
        <Chiffres
          elements={[
            { libelle: statut ? STATUT_MENAGE[statut] ?? 'Abonnés' : 'Abonnés', valeur: donnees.total },
            { libelle: 'Inscriptions à valider', valeur: donnees.aValider, ton: donnees.aValider ? 'attention' : undefined },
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
          placeholder="Rechercher un abonné…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Rechercher un abonné"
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
        <button className="gs-bouton gs-bouton--plein">Chercher</button>
      </form>

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.elements.length === 0 ? (
        <Vide icone="abonnes">{zone ? 'Aucun abonné ne correspond dans cette zone.' : 'Aucun abonné ne correspond.'}</Vide>
      ) : (
        <div className={`gs-tableau-boite${chargement ? ' gs-charge' : ''}`}>
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>N°</th>
                <th>Abonné</th>
                <th>Adresse</th>
                <th>Formule</th>
                <th className="gs-droite">Crédit</th>
                <th>État</th>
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
                  <td><Personne nom={m.nom} detail={m.telephone} /></td>
                  <td>
                    {m.avenue}, {m.parcelle}{m.quartier ? ` · ${m.quartier}` : ''} · {m.commune.nom}
                  </td>
                  <td>{FORMULE[m.formule]}{m.typeAbonne ? <span className="gs-discret">{m.typeAbonne}</span> : null}</td>
                  <td className="gs-droite">{formaterPrix(m.credit)}</td>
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
  const { donnees: m, erreur, recharger } = useCharge<DetailMenage>(`/menages/${id}`, ctx);
  const { donnees: equipes } = useCharge<EquipeGestion[]>(ctx.peut('abonnes.gerer') ? '/equipes' : null, ctx);
  const { occupe, agir } = useAction(ctx);
  const [statut, setStatut] = useState<string | null>(null);
  const [equipeId, setEquipeId] = useState<string | null>(null);
  const [abonnement, setAbonnement] = useState(false);

  const statutActuel = statut ?? m?.statut ?? 'ACTIF';
  const equipeActuelle = equipeId ?? m?.equipe?.id ?? '';
  const modifie = m && (statutActuel !== m.statut || equipeActuelle !== (m.equipe?.id ?? ''));

  return (
    <div className="gs-tiroir" role="dialog" aria-modal="true" aria-label="Fiche abonné">
      <button className="gs-tiroir__fond" onClick={onFermer} aria-label="Fermer" />
      <aside className="gs-tiroir__corps">
        <div className="gs-tiroir__tete">
          <h2>{m ? m.nom : 'Abonné'}</h2>
          <button className="gs-bouton" onClick={onFermer}>
            Fermer
          </button>
        </div>

        {!m ? (
          <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
        ) : (
          <>
            <dl className="gs-fiche">
              <div><dt>N° d’abonné</dt><dd>{m.code}</dd></div>
              <div><dt>Téléphone</dt><dd><a href={`tel:${m.telephone}`}>{m.telephone}</a></dd></div>
              <div><dt>Adresse</dt><dd>{m.avenue}, parcelle {m.parcelle}{m.quartier ? ` · ${m.quartier}` : ''} · {m.commune.nom}</dd></div>
              {m.repere ? <div><dt>Repère</dt><dd>{m.repere}</dd></div> : null}
              <div><dt>Formule</dt><dd>{FORMULE[m.formule]}{m.typeAbonne ? ` · ${m.typeAbonne}` : ''}</dd></div>
              <div><dt>Prix à payer</dt><dd>{m.prix !== null ? `${m.prix.toLocaleString('fr-FR').replace(/ | /g, ' ')} ${m.prixDevise === 'CDF' || !m.prixDevise ? 'FC' : m.prixDevise}${m.formule === 'MENSUELLE' ? ' par mois' : ' par passage'}` : <span className="gs-discret">Non renseigné</span>}</dd></div>
              {m.formule === 'MENSUELLE' ? <div><dt>Évacuations</dt><dd>{rythme(m.evacuationsParSemaine, m.joursPassage) ?? <span className="gs-discret">Non renseignées</span>}</dd></div> : null}
              <div><dt>Crédit</dt><dd>{formaterPrix(m.credit)}</dd></div>
              <div><dt>Alertes</dt><dd>{[m.alerteSms ? 'SMS' : null, m.alerteWa ? 'WhatsApp' : null].filter(Boolean).join(' + ') || 'Aucune'} · {m.langue === 'EN' ? 'English' : 'Français'}</dd></div>
              <div><dt>Inscrit le</dt><dd>{dateFr(m.creeLe)}</dd></div>
            </dl>

            {m.statut === 'A_VALIDER' ? (
              <ValidationCompte
                m={m}
                equipes={equipes ?? []}
                occupe={occupe}
                peut={ctx.peut('abonnes.gerer')}
                onValider={(equipe) =>
                  void agir(
                    () => g(`/menages/${m.id}/valider`, { corps: equipe ? { equipeId: equipe } : {} }),
                    'Compte validé : l’abonné a été prévenu par SMS.',
                    () => {
                      recharger();
                      onMaj();
                    },
                  )
                }
                onRefuser={(motif) =>
                  void agir(
                    () => g(`/menages/${m.id}/refuser`, { corps: motif ? { motif } : {} }),
                    'Inscription refusée : l’abonné a été prévenu.',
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
                    'Fiche mise à jour.',
                    () => {
                      recharger();
                      onMaj();
                    },
                  );
                }}
              >
                <label>
                  État
                  <select className="gs-champ" value={statutActuel} onChange={(e) => setStatut(e.target.value)}>
                    {Object.entries(STATUT_MENAGE)
                      .filter(([k]) => k !== 'A_VALIDER')
                      .map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                  </select>
                </label>
                <label>
                  Équipe de collecte
                  <select className="gs-champ" value={equipeActuelle} onChange={(e) => setEquipeId(e.target.value)}>
                    <option value="">Aucune</option>
                    {(equipes ?? []).map((e) => (
                      <option key={e.id} value={e.id}>{e.nom}</option>
                    ))}
                  </select>
                </label>
                <button className="gs-bouton gs-bouton--plein" disabled={!modifie || occupe}>
                  Enregistrer
                </button>
              </form>
            ) : null}

            {ctx.peut('abonnes.gerer') && m.statut !== 'A_VALIDER' ? (
              <button type="button" className="gs-bouton" onClick={() => setAbonnement(true)}>
                Modifier l’abonnement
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

            <h3>Demandes</h3>
            {m.demandes.length === 0 ? <Vide>Aucune demande.</Vide> : (
              <ul className="gs-liste">
                {m.demandes.map((d) => (
                  <li key={d.id}>
                    {d.reference} · {TYPE_DEMANDE[d.type]} <Etat statut={d.statut} libelle={STATUT_DEMANDE[d.statut] ?? d.statut} />
                    <span className="gs-discret">{dateFr(d.creeLe)}</span>
                  </li>
                ))}
              </ul>
            )}

            <h3>Paiements</h3>
            {m.paiements.length === 0 ? <Vide>Aucun paiement.</Vide> : (
              <ul className="gs-liste">
                {m.paiements.map((p) => (
                  <li key={p.id}>
                    {formaterPrix(p.montant)} · {MODES[p.mode] ?? p.mode} <Etat statut={p.statut} libelle={STATUT_PAIEMENT[p.statut] ?? p.statut} />
                    <span className="gs-discret">{p.reference} · {dateFr(p.creeLe)}</span>
                  </li>
                ))}
              </ul>
            )}

            <h3>Passages</h3>
            {m.passages.length === 0 ? <Vide>Aucun passage.</Vide> : (
              <ul className="gs-liste">
                {m.passages.map((p) => (
                  <li key={p.id}>
                    {dateFr(p.date)} <Etat statut={p.statut} libelle={STATUT_PASSAGE[p.statut] ?? p.statut} />
                  </li>
                ))}
              </ul>
            )}

            <h3>Derniers messages envoyés</h3>
            {m.notifications.length === 0 ? <Vide>Aucun message.</Vide> : (
              <ul className="gs-liste">
                {m.notifications.map((n) => (
                  <li key={n.id}>
                    {n.contenu}
                    <span className="gs-discret">{n.canal === 'WHATSAPP' ? 'WhatsApp' : 'SMS'} · {dateHeureFr(n.creeLe)}</span>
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
    <section className="gs-validation" aria-label="Validation du compte">
      <h3>Compte à valider</h3>
      <p>
        {m.nom} s’est inscrit·e le {dateFr(m.creeLe)}. Vérifiez que l’adresse existe :{' '}
        <strong>
          {m.avenue}, parcelle {m.parcelle}
          {m.repere ? ` (${m.repere})` : ''} · {m.commune.nom}
        </strong>
        .
      </p>
      {!desservie ? (
        <p className="gs-validation__note">
          {m.commune.nom} n’est pas encore desservie. Vous pouvez valider le compte : l’abonné est prévenu que le
          service démarrera à l’ouverture de la commune.
        </p>
      ) : null}
      {peut ? (
        <>
          {desservie ? (
            <label>
              Équipe de collecte (facultatif)
              <select className="gs-champ" value={equipeId} onChange={(e) => setEquipeId(e.target.value)}>
                <option value="">À choisir plus tard</option>
                {equipes.map((e) => (
                  <option key={e.id} value={e.id}>{e.nom}</option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="gs-actions-ligne">
            <button className="gs-bouton gs-bouton--plein" disabled={occupe} onClick={() => onValider(desservie ? equipeId : '')}>
              Valider le compte
            </button>
          </div>
          <details className="gs-validation__refus">
            <summary>Refuser l’inscription</summary>
            <label>
              Motif envoyé à l’abonné (facultatif)
              <input className="gs-champ" value={motif} maxLength={160} onChange={(e) => setMotif(e.target.value)} placeholder="Adresse introuvable" />
            </label>
            <button className="gs-bouton gs-bouton--danger-plein" disabled={occupe} onClick={() => onRefuser(motif.trim())}>
              Refuser et prévenir
            </button>
          </details>
        </>
      ) : (
        <p className="gs-discret">La validation est faite par un superviseur ou la direction.</p>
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
      titre={`Abonnement de ${m.nom}`}
      aide="Le prix et les jours enregistrés ici sont ceux convenus avec l’abonné."
      large
      occupe={occupe}
      desactive={Boolean(incoherence)}
      onFermer={onFermer}
      onEnvoyer={() =>
        void agir(() => g(`/menages/${m.id}`, { methode: 'PATCH', corps: { ...corpsAbonnement(abo), quartier: quartier || null } }), 'Abonnement mis à jour.', onFini)
      }
    >
      <label>
        Quartier
        <input className="gs-champ" value={quartier} onChange={(e) => setQuartier(e.target.value)} maxLength={80} placeholder="Bon Marché" />
      </label>
      <ChampsAbonnement s={abo} onChange={setAbo} devises={devises} grille={grille} />
      {incoherence ? <p className="gs-modale__note">{incoherence}</p> : null}
    </ModaleFormulaire>
  );
}
