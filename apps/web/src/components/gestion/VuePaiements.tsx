'use client';

import { useState } from 'react';
import { appelerSimple, g, type Page, type PaiementGestion } from '@/lib/gestion-api';
import { formaterPrix } from '@/lib/format';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateHeureFr, MODES, OBJETS, STATUT_PAIEMENT } from './libelles';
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
                      <span className="gs-discret">{OBJETS[p.objet] ?? p.objet}</span>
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
                      {ctx.estChef && ['VIREMENT', 'CASH'].includes(p.mode) && p.statut !== 'RECU' && p.statut !== 'ECHEC' ? (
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

function FormulaireEncaissement({ ctx: c, onFermer, onFini }: { ctx: ContexteGestion; onFermer: () => void; onFini: () => void }) {
  const [code, setCode] = useState('');
  const [montant, setMontant] = useState('');
  const { devises, parDefaut } = useDevises(c);
  const [devise, setDevise] = useState('CDF');
  const [modeEnc, setModeEnc] = useState<'CASH' | 'VIREMENT'>('CASH');
  const [objet, setObjet] = useState('RECHARGE_CREDIT');
  const a = useAction(c);
  return (
    <ModaleFormulaire
      titre="Encaisser un paiement"
      aide="Les espèces créditent l’abonné tout de suite. Un virement reste « à rapprocher » jusqu’à ce que vous le retrouviez sur le relevé."
      occupe={a.occupe}
      onFermer={onFermer}
      onEnvoyer={() =>
        void a.agir(
          () => appelerSimple('/encaissements', { corps: { menageCode: code, montant: lireNombre(montant), devise, mode: modeEnc, objet } }),
          modeEnc === 'CASH' ? 'Encaissement enregistré, crédit ajouté.' : 'Virement enregistré, à rapprocher avec le relevé.',
          onFini,
        )
      }
    >
      <fieldset className="gs-choix">
        <legend>Mode</legend>
        {(['CASH', 'VIREMENT'] as const).map((m) => (
          <label key={m} className={`gs-choix__option${modeEnc === m ? ' gs-choix__option--actif' : ''}`}>
            <input type="radio" name="mode" checked={modeEnc === m} onChange={() => setModeEnc(m)} />
            {m === 'CASH' ? 'Espèces' : 'Virement'}
          </label>
        ))}
      </fieldset>
      <div className="gs-modale__deux">
        <label>
          N° d’abonné
          <input className="gs-champ" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MN-0001" required minLength={3} autoFocus />
        </label>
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
        aide="Le crédit de l’abonné est tenu en francs."
      />
      <label>
        Objet
        <select className="gs-champ" value={objet} onChange={(e) => setObjet(e.target.value)}>
          {Object.entries(OBJETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
    </ModaleFormulaire>
  );
}
