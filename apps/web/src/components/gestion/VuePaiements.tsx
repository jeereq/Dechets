'use client';

import { useEffect, useState } from 'react';
import { appelerSimple, g, sessionExpiree, type LigneMenage, type Page, type PaiementGestion } from '@/lib/gestion-api';
import { formaterPrix } from '@/lib/format';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateHeureFr, FORMULE, listeMois, MODES, moisCourant, moisFr, OBJETS, objetPaiement, STATUT_PAIEMENT } from './libelles';
import { ChampMontant, lireNombre, useDevises } from './ChampMontant';
import { BoutonAjout, Personne, Chargement, Chiffres, Confirmer, EnTete, Etat, ModaleFormulaire, Onglets, Pagination, Vide } from './Petits';

export function VuePaiements({ ctx }: { ctx: ContexteGestion }) {
  const [statut, setStatut] = useState('');
  const [mode, setMode] = useState('');
  const [q, setQ] = useState('');
  const [recherche, setRecherche] = useState('');
  const [page, setPage] = useState(1);
  const [encaisser, setEncaisser] = useState(false);

  const chemin = `/paiements?page=${page}&taille=15${statut ? `&statut=${statut}` : ''}${mode ? `&mode=${mode}` : ''}${recherche ? `&q=${encodeURIComponent(recherche)}` : ''}`;
  const { donnees, erreur, recharger } = useCharge<Page<PaiementGestion> & { somme: number }>(chemin, ctx);
  const { occupe, agir } = useAction(ctx);

  return (
    <>
      <EnTete
        titre="Paiements"
        aide="Mobile money et carte sont confirmés par FlexPay. Les virements se rapprochent ici, avec le relevé bancaire."
        actions={
          <BoutonAjout onClick={() => setEncaisser(true)}>Encaisser</BoutonAjout>
        }
      />

      {encaisser ? <FormulaireEncaissement ctx={ctx} onFermer={() => setEncaisser(false)} onFini={() => { setEncaisser(false); recharger(); }} /> : null}

      <Onglets
        etiquette="État des paiements"
        actif={statut || 'TOUS'}
        onChange={(id) => {
          setStatut(id === 'TOUS' ? '' : id);
          setPage(1);
        }}
        onglets={[{ id: 'TOUS', libelle: 'Tous' }, ...Object.entries(STATUT_PAIEMENT).map(([id, libelle]) => ({ id, libelle }))]}
      />

      <form
        className="gs-filtres gs-filtres--panneau"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setRecherche(q.trim());
        }}
      >
        <input className="gs-champ" type="search" placeholder="Référence, nom ou n° d’abonné" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un paiement" />
        <select className="gs-champ" value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }} aria-label="Mode">
          <option value="">Tous les modes</option>
          {Object.entries(MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="gs-bouton gs-bouton--plein">Chercher</button>
      </form>

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.elements.length === 0 ? (
        <Vide icone="paiements">Aucun paiement ne correspond.</Vide>
      ) : (
        <>
          <Chiffres
            elements={[
              { libelle: `Total ${statut ? STATUT_PAIEMENT[statut]!.toLowerCase() : 'reçu'}`, valeur: formaterPrix(donnees.somme), ton: 'ok' },
              { libelle: 'Paiements', valeur: donnees.total },
            ]}
          />
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr>
                  <th>Référence</th>
                  <th>Abonné</th>
                  <th>Date</th>
                  <th>Mode</th>
                  <th className="gs-droite">Montant</th>
                  <th>État</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {donnees.elements.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong className="gs-code">{p.reference}</strong>
                      <span className="gs-discret">{objetPaiement(p.objet, p.moisCouvert)}</span>
                    </td>
                    <td><Personne nom={p.menage.nom} detail={p.menage.code} /></td>
                    <td>
                      {dateHeureFr(p.creeLe)}
                      {p.agent ? <span className="gs-discret">par {p.agent}</span> : null}
                    </td>
                    <td>{MODES[p.mode] ?? p.mode}</td>
                    <td className="gs-droite">
                      <span className="gs-montant">{formaterPrix(p.montant)}</span>
                      {p.montantDevise !== null ? <span className="gs-discret">reçu {p.montantDevise.toLocaleString('fr-FR')} {p.devise}</span> : null}
                    </td>
                    <td><Etat statut={p.statut} libelle={STATUT_PAIEMENT[p.statut]} /></td>
                    <td className="gs-droite">
                      {ctx.peut('paiements.rapprocher') && ['VIREMENT', 'CASH'].includes(p.mode) && p.statut !== 'RECU' && p.statut !== 'ECHEC' ? (
                        <span className="gs-actions-ligne">
                          <button
                            className="gs-bouton gs-bouton--plein"
                            disabled={occupe}
                            onClick={() => void agir(() => g(`/paiements/${p.id}/confirmer`, { corps: {} }), 'Paiement confirmé, crédit ajouté.', recharger)}
                          >
                            Confirmer
                          </button>
                          <Confirmer
                            libelle="Rejeter"
                            question="Rejeter ce paiement ? Le crédit de l’abonné ne sera pas modifié."
                            occupe={occupe}
                            onConfirme={() => void agir(() => g(`/paiements/${p.id}/rejeter`, { corps: {} }), 'Paiement rejeté.', recharger)}
                          />
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={donnees.page} taille={donnees.taille} total={donnees.total} onChange={setPage} />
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

  const manque = !abonne ? 'Choisissez l’abonné.' : objet === 'ABONNEMENT' && !mois ? 'Indiquez le mois couvert.' : null;
  return (
    <ModaleFormulaire
      titre="Encaisser un paiement"
      aide="Les espèces créditent l’abonné tout de suite. Un virement reste « à rapprocher » jusqu’à ce que vous le retrouviez sur le relevé."
      occupe={a.occupe}
      desactive={Boolean(manque)}
      onFermer={onFermer}
      onEnvoyer={() =>
        void a.agir(
          () =>
            appelerSimple('/encaissements', {
              corps: { menageCode: abonne!.code, montant: lireNombre(montant), devise, mode: modeEnc, objet, moisCouvert: objet === 'ABONNEMENT' ? mois : null },
            }),
          `${modeEnc === 'CASH' ? 'Encaissement enregistré, crédit ajouté' : 'Virement enregistré, à rapprocher avec le relevé'} : ${objetPaiement(objet, objet === 'ABONNEMENT' ? mois : null)}, ${abonne!.nom}.`,
          onFini,
        )
      }
    >
      <ChercherAbonne ctx={c} choisi={abonne} onChoisir={choisir} />
      <div className="gs-modale__deux">
        <label>
          Le paiement couvre
          <select className="gs-champ" value={objet} onChange={(e) => setObjet(e.target.value)}>
            {Object.entries(OBJETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {objet === 'ABONNEMENT' ? (
          <label>
            Mois d’abonnement
            <select className="gs-champ" value={mois} onChange={(e) => setMois(e.target.value)} required>
              {listeMois().map((m) => (
                <option key={m} value={m}>
                  {moisFr(m)}{m === moisCourant() ? ' (ce mois-ci)' : ''}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <ChampMontant
        libelle="Montant reçu"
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
            ? `Prix convenu : ${abonne.prix.toLocaleString('fr-FR')} ${abonne.prixDevise === 'CDF' || !abonne.prixDevise ? 'FC' : abonne.prixDevise} par mois. Le crédit est tenu en francs.`
            : 'Le crédit de l’abonné est tenu en francs.'
        }
      />
      <fieldset className="gs-choix">
        <legend>Mode</legend>
        {(['CASH', 'VIREMENT'] as const).map((m) => (
          <label key={m} className={`gs-choix__option${modeEnc === m ? ' gs-choix__option--actif' : ''}`}>
            <input type="radio" name="mode" checked={modeEnc === m} onChange={() => setModeEnc(m)} />
            {m === 'CASH' ? 'Espèces' : 'Virement'}
          </label>
        ))}
      </fieldset>
      {manque && abonne ? <p className="gs-modale__note">{manque}</p> : null}
    </ModaleFormulaire>
  );
}

/** Recherche au fil de la frappe (nom, téléphone, numéro, avenue) ; une fois choisi, l'abonné s'affiche en carte. */
function ChercherAbonne({ ctx, choisi, onChoisir }: { ctx: ContexteGestion; choisi: LigneMenage | null; onChoisir: (m: LigneMenage | null) => void }) {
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
          detail={`${choisi.code} · ${choisi.avenue}, ${choisi.parcelle}${choisi.quartier ? ` · ${choisi.quartier}` : ''} · ${choisi.commune.nom} — ${FORMULE[choisi.formule]}${choisi.typeAbonne ? ` · ${choisi.typeAbonne}` : ''} — crédit ${formaterPrix(choisi.credit)}`}
        />
        <button type="button" className="gs-bouton" onClick={() => onChoisir(null)}>
          Changer
        </button>
      </div>
    );
  }

  return (
    <div className="gs-recherche-abonne">
      <label>
        Abonné
        <input
          className="gs-champ"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nom, téléphone ou n° d’abonné"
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
        <p className="gs-discret">Tapez au moins deux lettres du nom, ou quelques chiffres du téléphone.</p>
      ) : res.length === 0 ? (
        <p className="gs-discret">Aucun abonné trouvé.</p>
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
