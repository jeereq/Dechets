'use client';

import { useEffect, useState } from 'react';
import { cliquable, Lignes, Tiroir } from './Fiche';
import { appelerSimple, g, sessionExpiree, type LigneMenage, type Page, type PaiementGestion, type TotalDevise } from '@/lib/gestion-api';
import { formaterPrix } from '@/lib/format';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateHeureFr, FORMULE, listeMois, MODES, moisCourant, moisFr, OBJETS, objetPaiement, STATUT_PAIEMENT } from './libelles';
import { ChampMontant, lireNombre, useDevises } from './ChampMontant';
import { BoutonAjout, Personne, Chargement, Chiffres, Confirmer, EnTete, Etat, ModaleFormulaire, Onglets, Pagination, Vide } from './Petits';
import { localeDates, trad, tradf } from '@/lib/i18n-gestion';
import { VueVersements } from './VueVersements';
import { VueFonds } from './VueFonds';

export function VuePaiements({ ctx }: { ctx: ContexteGestion }) {
  // Deux sens : l'argent qui entre (paiements) et celui qui sort par FlexPay (versements, droit à part).
  const [sens, setSens] = useState<'recus' | 'versements' | 'fonds'>('recus');
  const verser = ctx.peut('paiements.verser');
  const onglets = verser ? (
    <Onglets
      etiquette={trad('Sens des paiements')}
      actif={sens}
      onChange={(id) => setSens(id as 'recus' | 'versements' | 'fonds')}
      onglets={[
        { id: 'recus', libelle: trad('Paiements reçus') },
        { id: 'fonds', libelle: trad('Fonds de l’équipe') },
        { id: 'versements', libelle: trad('Versements') },
      ]}
    />
  ) : null;
  if (verser && sens === 'fonds') {
    return (
      <>
        <EnTete titre={trad('Paiements')} aide={trad('Fonds de l’équipe : demandes faites sur le terrain et paiements décidés par la direction.')} />
        {onglets}
        <VueFonds ctx={ctx} />
      </>
    );
  }
  if (verser && sens === 'versements') {
    return (
      <>
        <EnTete titre={trad('Paiements')} aide={trad('Versements FlexPay : remboursements et paiements envoyés sur Mobile Money.')} />
        {onglets}
        <VueVersements ctx={ctx} />
      </>
    );
  }
  return <PaiementsRecus ctx={ctx} onglets={onglets} />;
}

function PaiementsRecus({ ctx, onglets }: { ctx: ContexteGestion; onglets: React.ReactNode }) {
  const [statut, setStatut] = useState('');
  const [mode, setMode] = useState('');
  const [q, setQ] = useState('');
  const [recherche, setRecherche] = useState('');
  const [page, setPage] = useState(1);
  const [encaisser, setEncaisser] = useState(false);

  const chemin = `/paiements?page=${page}&taille=15${statut ? `&statut=${statut}` : ''}${mode ? `&mode=${mode}` : ''}${recherche ? `&q=${encodeURIComponent(recherche)}` : ''}`;
  const { donnees, erreur, recharger } = useCharge<Page<PaiementGestion> & { somme: number | null; parDevise?: TotalDevise[] | null }>(chemin, ctx);
  const { occupe, agir } = useAction(ctx);

  const [detail, setDetail] = useState<string | null>(null);
  const actionsPaiement = (p: PaiementGestion) =>
    // Virements et espèces se rapprochent ici ; un paiement en ligne seulement s'il est « à vérifier »
    // (FlexPay dit payé, mais le montant, la devise ou la référence ne correspondent pas).
    ctx.peut('paiements.rapprocher') && (['VIREMENT', 'CASH'].includes(p.mode) || p.statut === 'A_VERIFIER') && p.statut !== 'RECU' && p.statut !== 'ECHEC' ? (
                        <span className="gs-actions-ligne">
                          <button
                            className="gs-bouton gs-bouton--plein"
                            disabled={occupe}
                            onClick={() => void agir(() => g(`/paiements/${p.id}/confirmer`, { corps: {} }), trad('Paiement confirmé, crédit ajouté.'), recharger)}
                          >
                            {trad('Confirmer')}
                          </button>
                          <Confirmer
                            libelle={trad('Rejeter')}
                            question={trad('Rejeter ce paiement ? Le crédit de l’abonné ne sera pas modifié.')}
                            occupe={occupe}
                            onConfirme={() => void agir(() => g(`/paiements/${p.id}/rejeter`, { corps: {} }), trad('Paiement rejeté.'), recharger)}
                          />
                        </span>
                      ) : null;
  const vue = detail ? donnees?.elements.find((p) => p.id === detail) : undefined;

  return (
    <>
      <EnTete
        titre={trad('Paiements')}
        aide={trad('Mobile money et carte sont confirmés par FlexPay. Les virements se rapprochent ici, avec le relevé bancaire.')}
        actions={
          <BoutonAjout onClick={() => setEncaisser(true)}>{trad('Encaisser')}</BoutonAjout>
        }
      />

      {onglets}

      {encaisser ? <FormulaireEncaissement ctx={ctx} onFermer={() => setEncaisser(false)} onFini={() => { setEncaisser(false); recharger(); }} /> : null}

      <Onglets
        etiquette={trad('État des paiements')}
        actif={statut || 'TOUS'}
        onChange={(id) => {
          setStatut(id === 'TOUS' ? '' : id);
          setPage(1);
        }}
        onglets={[{ id: 'TOUS', libelle: trad('Tous') }, ...Object.entries(STATUT_PAIEMENT).map(([id, libelle]) => ({ id, libelle }))]}
      />

      <form
        className="gs-filtres gs-filtres--panneau"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setRecherche(q.trim());
        }}
      >
        <input className="gs-champ" type="search" placeholder={trad('Référence, nom ou n° d’abonné')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={trad('Rechercher un paiement')} />
        <select className="gs-champ" value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }} aria-label={trad('Mode')}>
          <option value="">{trad('Tous les modes')}</option>
          {Object.entries(MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="gs-bouton gs-bouton--plein">{trad('Chercher')}</button>
      </form>

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.elements.length === 0 ? (
        <Vide icone="paiements">{trad('Aucun paiement ne correspond.')}</Vide>
      ) : (
        <>
          <Chiffres
            elements={[
              // Les totaux sont des montants globaux : seulement avec le droit « finances.voir ».
              ...(donnees.somme !== null ? [{ libelle: tradf('Total {0}', statut ? STATUT_PAIEMENT[statut]!.toLowerCase() : trad('reçu')), valeur: formaterPrix(donnees.somme), ton: 'ok' as const }] : []),
              // Un total par monnaie de perception, quand il y en a plusieurs (comptabilité par devise).
              ...((donnees.parDevise ?? []).length > 1
                ? (donnees.parDevise ?? []).map((t) => ({
                    libelle: tradf('Perçu en {0}', t.devise === 'CDF' ? trad('francs') : t.devise),
                    valeur: formaterPrix(t.montant, t.devise),
                  }))
                : []),
              { libelle: trad('Paiements'), valeur: donnees.total },
            ]}
          />
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr>
                  <th>{trad('Référence')}</th>
                  <th>{trad('Abonné')}</th>
                  <th>{trad('Date')}</th>
                  <th>{trad('Mode')}</th>
                  <th className="gs-droite">{trad('Montant')}</th>
                  <th>{trad('État')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {donnees.elements.map((p) => (
                  <tr key={p.id} className="gs-cliquable" {...cliquable(() => setDetail(p.id), trad('Voir le détail du paiement'))}>
                    <td>
                      <strong className="gs-code">{p.reference}</strong>
                      <span className="gs-discret">{objetPaiement(p.objet, p.moisCouvert)}</span>
                    </td>
                    <td><Personne nom={p.menage.nom} detail={p.menage.code} /></td>
                    <td>
                      {dateHeureFr(p.creeLe)}
                      {p.agent ? <span className="gs-discret">{trad('par')}{' '}{p.agent}</span> : null}
                    </td>
                    <td>{MODES[p.mode] ?? p.mode}</td>
                    <td className="gs-droite">
                      <span className="gs-montant">{formaterPrix(p.montantPercu ?? p.montantDevise ?? p.montant, p.devise)}</span>
                      {p.devise !== 'CDF' ? <span className="gs-discret">≈ {formaterPrix(p.montant)}</span> : null}
                    </td>
                    <td><Etat statut={p.statut} libelle={STATUT_PAIEMENT[p.statut]} /></td>
                    <td className="gs-droite">
                      {actionsPaiement(p)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={donnees.page} taille={donnees.taille} total={donnees.total} onChange={setPage} />
          {vue ? (
            <Tiroir
              etiquette={trad('Détail du paiement')}
              titre={vue.reference}
              sousTitre={objetPaiement(vue.objet, vue.moisCouvert)}
              etat={<Etat statut={vue.statut} libelle={STATUT_PAIEMENT[vue.statut]} />}
              onFermer={() => setDetail(null)}
              actions={actionsPaiement(vue)}
            >
              <Lignes
                lignes={[
                  [trad('Abonné'), `${vue.menage.nom} · ${vue.menage.code}`],
                  [trad('Montant perçu'), formaterPrix(vue.montantPercu ?? vue.montantDevise ?? vue.montant, vue.devise)],
                  [trad('Devise de perception'), vue.devise === 'CDF' ? trad('Franc congolais') : vue.devise],
                  vue.devise !== 'CDF' ? [trad('Contre-valeur en francs'), formaterPrix(vue.montant)] : null,
                  [trad('Mode'), MODES[vue.mode] ?? vue.mode],
                  [trad('Objet'), objetPaiement(vue.objet, vue.moisCouvert)],
                  [trad('Date'), dateHeureFr(vue.creeLe)],
                  [trad('Encaissé par'), vue.agent],
                  vue.statut === 'A_VERIFIER' ? [trad('Écart signalé par la vérification'), vue.flexpayMessage ?? trad('Montant, devise ou référence différents')] : null,
                ]}
              />
            </Tiroir>
          ) : null}
        </>
      )}
    </>
  );
}

/** Retrouver l'abonné par son nom, son téléphone ou son numéro, puis encaisser pour lui. */
function FormulaireEncaissement({ ctx: c, onFermer, onFini }: { ctx: ContexteGestion; onFermer: () => void; onFini: () => void }) {
  const [abonne, setAbonne] = useState<LigneMenage | null>(null);
  const [montant, setMontant] = useState('');
  const { devises, parDefaut } = useDevises(c);
  const [devise, setDevise] = useState('CDF');
  const [modeEnc, setModeEnc] = useState<'CASH' | 'VIREMENT'>('CASH');
  const [objet, setObjet] = useState('RECHARGE_CREDIT');
  const [mois, setMois] = useState(moisCourant());
  const a = useAction(c);

  function choisir(m: LigneMenage | null) {
    setAbonne(m);
    if (!m) return;
    // Un abonné mensuel paie en général son mois : objet et prix convenu proposés d'office.
    if (m.formule === 'MENSUELLE') {
      setObjet('ABONNEMENT');
      if (m.prix != null) {
        setDevise(m.prixDevise ?? 'CDF');
        setMontant(String(m.prix).replace('.', ','));
      }
    } else setObjet('RECHARGE_CREDIT');
  }

  const manque = !abonne ? trad('Choisissez l’abonné.') : objet === 'ABONNEMENT' && !mois ? trad('Indiquez le mois couvert.') : null;
  return (
    <ModaleFormulaire
      titre={trad('Encaisser un paiement')}
      aide={trad('Les espèces sont prises en compte tout de suite : une recharge s’ajoute au crédit, un abonnement règle son mois (sans toucher au crédit). Un virement reste « à rapprocher » jusqu’à ce que vous le retrouviez sur le relevé.')}
      occupe={a.occupe}
      desactive={Boolean(manque)}
      onFermer={onFermer}
      onEnvoyer={() =>
        void a.agir(
          () =>
            appelerSimple('/encaissements', {
              corps: { menageCode: abonne!.code, montant: lireNombre(montant), devise, mode: modeEnc, objet, moisCouvert: objet === 'ABONNEMENT' ? mois : null },
            }),
          `${modeEnc === 'CASH' ? (objet === 'ABONNEMENT' ? trad('Encaissement enregistré, mois payé') : trad('Encaissement enregistré, crédit ajouté')) : trad('Virement enregistré, à rapprocher avec le relevé')} : ${objetPaiement(objet, objet === 'ABONNEMENT' ? mois : null)}, ${abonne!.nom}.`,
          onFini,
        )
      }
    >
      <ChercherAbonne ctx={c} choisi={abonne} onChoisir={choisir} />
      <div className="gs-modale__deux">
        <label>
          {trad('Le paiement couvre')}
          <select className="gs-champ" value={objet} onChange={(e) => setObjet(e.target.value)}>
            {Object.entries(OBJETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {objet === 'ABONNEMENT' ? (
          <label>
            {trad('Mois d’abonnement')}
            <select className="gs-champ" value={mois} onChange={(e) => setMois(e.target.value)} required>
              {listeMois().map((m) => (
                <option key={m} value={m}>
                  {moisFr(m)}{m === moisCourant() ? trad(' (ce mois-ci)') : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <ChampMontant
        libelle={trad('Montant reçu')}
        montant={montant}
        devise={devise}
        devises={devises.length ? devises : parDefaut ? [parDefaut] : []}
        onMontant={setMontant}
        onDevise={(d) => {
          setDevise(d);
          setMontant('');
        }}
        requis
        aide={
          abonne?.formule === 'MENSUELLE' && abonne.prix != null
            ? tradf('Prix convenu : {0} {1} par mois. Le crédit est tenu en francs.', abonne.prix.toLocaleString(localeDates()), abonne.prixDevise === 'CDF' || !abonne.prixDevise ? 'FC' : abonne.prixDevise)
            : trad('Le crédit de l’abonné est tenu en francs.')
        }
      />
      <fieldset className="gs-choix">
        <legend>{trad('Mode')}</legend>
        {(['CASH', 'VIREMENT'] as const).map((m) => (
          <label key={m} className={`gs-choix__option${modeEnc === m ? ' gs-choix__option--actif' : ''}`}>
            <input type="radio" name="mode" checked={modeEnc === m} onChange={() => setModeEnc(m)} />
            {m === 'CASH' ? trad('Espèces') : trad('Virement')}
          </label>
        ))}
      </fieldset>
      {manque && abonne ? <p className="gs-modale__note">{manque}</p> : null}
    </ModaleFormulaire>
  );
}

/** Recherche au fil de la frappe (nom, téléphone, numéro, avenue) ; une fois choisi, l'abonné s'affiche en carte. */
export function ChercherAbonne({ ctx, choisi, onChoisir }: { ctx: ContexteGestion; choisi: LigneMenage | null; onChoisir: (m: LigneMenage | null) => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<LigneMenage[] | null>(null);
  const [actif, setActif] = useState(0);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) return setRes(null);
    let annule = false;
    const minuterie = window.setTimeout(() => {
      g<Page<LigneMenage>>(`/menages?taille=6&q=${encodeURIComponent(t)}`)
        .then((p) => {
          if (!annule) {
            setRes(p.elements.filter((m) => m.statut !== 'RESILIE'));
            setActif(0);
          }
        })
        .catch((e) => {
          if (!annule) {
            setRes([]);
            if (sessionExpiree(e)) ctx.expirer();
          }
        });
    }, 250);
    return () => {
      annule = true;
      window.clearTimeout(minuterie);
    };
  }, [q, ctx]);

  if (choisi) {
    return (
      <div className="gs-abonne-choisi">
        <Personne
          nom={choisi.nom}
          detail={tradf('{0} · {1}, {2}{3} · {4} — {5}{6} — crédit {7}', choisi.code, choisi.avenue, choisi.parcelle, choisi.quartier ? ` · ${choisi.quartier}` : '', choisi.commune.nom, FORMULE[choisi.formule], choisi.typeAbonne ? ` · ${trad(choisi.typeAbonne)}` : '', formaterPrix(choisi.credit))}
        />
        <button type="button" className="gs-bouton" onClick={() => onChoisir(null)}>
          {trad('Changer')}
        </button>
      </div>
    );
  }

  return (
    <div className="gs-recherche-abonne">
      <label>
        {trad('Abonné')}
        <input
          className="gs-champ"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={trad('Nom, téléphone ou n° d’abonné')}
          autoFocus
          autoComplete="off"
          role="combobox"
          aria-expanded={Boolean(res?.length)}
          aria-controls="gs-resultats-abonnes"
          onKeyDown={(e) => {
            if (!res?.length) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setActif((actif + 1) % res.length); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActif((actif - 1 + res.length) % res.length); }
            if (e.key === 'Enter') { e.preventDefault(); onChoisir(res[actif]!); }
          }}
        />
      </label>
      {res === null ? (
        <p className="gs-discret">{trad('Tapez au moins deux lettres du nom, ou quelques chiffres du téléphone.')}</p>
      ) : res.length === 0 ? (
        <p className="gs-discret">{trad('Aucun abonné trouvé.')}</p>
      ) : (
        <ul className="gs-resultats" id="gs-resultats-abonnes" role="listbox">
          {res.map((m, n) => (
            <li key={m.id} role="option" aria-selected={n === actif}>
              <button type="button" className={n === actif ? 'gs-resultat gs-resultat--actif' : 'gs-resultat'} onClick={() => onChoisir(m)} onMouseEnter={() => setActif(n)}>
                <strong>{m.nom}</strong>
                <span className="gs-discret">
                  {m.telephone} · {m.avenue}{m.quartier ? `, ${m.quartier}` : ''} · {m.commune.nom}
                </span>
                <span className="gs-code">{m.code}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
