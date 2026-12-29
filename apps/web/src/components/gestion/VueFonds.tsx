'use client';

import { useMemo, useState } from 'react';
import { cliquable, Lignes, Tiroir } from './Fiche';
import { g, type MembrePersonnel } from '@/lib/gestion-api';
import type { CategorieFonds, DemandeFonds } from '@/lib/terrain-api';
import { formaterPrix } from '@/lib/format';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateHeureFr } from './libelles';
import { lireNombre } from './ChampMontant';
import { BoutonAjout, Chargement, Chiffres, Etat, ModaleFormulaire, Onglets, Personne, Vide } from './Petits';
import { trad, tradf } from '@/lib/i18n-gestion';

const CATEGORIES: Record<CategorieFonds, string> = {
  CARBURANT: trad('Carburant'),
  REPARATION: trad('Réparation'),
  MATERIEL: trad('Achat de matériel'),
  AVANCE_SALAIRE: trad('Avance sur salaire'),
  PRIME: trad('Prime'),
  TRANSPORT: trad('Transport'),
  AUTRE: trad('Autre'),
};

const STATUTS: Record<DemandeFonds['statut'], string> = {
  DEMANDEE: trad('À traiter'),
  ACCORDEE: trad('Accordée'),
  PAYEE: trad('Payée'),
  REFUSEE: trad('Refusée'),
  ANNULEE: trad('Annulée'),
};
const TON: Record<DemandeFonds['statut'], string> = { DEMANDEE: 'EN_ATTENTE', ACCORDEE: 'EN_ATTENTE', PAYEE: 'RECU', REFUSEE: 'ECHEC', ANNULEE: 'NEUTRE' };

interface DonneesFonds {
  elements: DemandeFonds[];
  aTraiter: number;
  accordees: number;
}

/** Ce que la ligne attend : décider, repayer après un échec, ou rien (versement en cours, payée…). */
const enCours = (d: DemandeFonds) => d.versement && (d.versement.statut === 'EN_ATTENTE' || d.versement.statut === 'INCERTAIN');
const aDecider = (d: DemandeFonds) => d.statut === 'DEMANDEE' || (d.statut === 'ACCORDEE' && d.versement?.statut === 'ECHEC');

/**
 * Fonds de l'équipe : les demandes faites depuis l'application terrain, et les paiements que la
 * direction décide elle-même. Payer en espèces (noté tout de suite) ou par Mobile Money (FlexPay).
 */
export function VueFonds({ ctx }: { ctx: ContexteGestion }) {
  const [statut, setStatut] = useState('DEMANDEE');
  const [detail, setDetail] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ demande: DemandeFonds; refus: boolean } | null>(null);
  const [nouveau, setNouveau] = useState(false);
  const { donnees, erreur, recharger } = useCharge<DonneesFonds>(`/fonds${statut ? `?statut=${statut}` : ''}`, ctx);
  const vue = detail ? donnees?.elements.find((d) => d.id === detail) : undefined;
  const moi = ctx.agent.id;

  const actions = (d: DemandeFonds) =>
    aDecider(d) && !enCours(d) && d.personnel.id !== moi ? (
      <span className="gs-actions-ligne">
        <button
          className="gs-bouton gs-bouton--plein"
          onClick={(e) => {
            e.stopPropagation();
            setDecision({ demande: d, refus: false });
          }}
        >
          {d.statut === 'ACCORDEE' ? trad('Repayer') : trad('Accorder')}
        </button>
        <button
          className="gs-bouton"
          onClick={(e) => {
            e.stopPropagation();
            setDecision({ demande: d, refus: true });
          }}
        >
          {trad('Refuser')}
        </button>
      </span>
    ) : null;

  return (
    <>
      <div className="gs-entete-section">
        <p className="gs-aide">
          {trad('Les demandes d’argent de l’équipe (carburant, réparation, avance…) et les paiements que vous décidez. Payez en espèces ou par Mobile Money.')}
        </p>
        <BoutonAjout onClick={() => setNouveau(true)}>{trad('Payer un membre de l’équipe')}</BoutonAjout>
      </div>

      {nouveau ? (
        <FormulairePaiementDirect
          ctx={ctx}
          onFermer={() => setNouveau(false)}
          onFini={() => {
            setNouveau(false);
            setStatut('');
            recharger();
          }}
        />
      ) : null}
      {decision ? (
        <FormulaireDecision
          ctx={ctx}
          demande={decision.demande}
          refus={decision.refus}
          onFermer={() => setDecision(null)}
          onFini={() => {
            setDecision(null);
            recharger();
          }}
        />
      ) : null}

      <Onglets
        etiquette={trad('État des demandes de fonds')}
        actif={statut || 'TOUTES'}
        onChange={(id) => setStatut(id === 'TOUTES' ? '' : id)}
        onglets={[
          { id: 'DEMANDEE', libelle: donnees?.aTraiter ? tradf('À traiter ({0})', donnees.aTraiter) : trad('À traiter') },
          { id: 'ACCORDEE', libelle: trad('Accordées') },
          { id: 'PAYEE', libelle: trad('Payées') },
          { id: 'REFUSEE', libelle: trad('Refusées') },
          { id: 'TOUTES', libelle: trad('Toutes') },
        ]}
      />

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.elements.length === 0 ? (
        <Vide icone="paiements">{statut === 'DEMANDEE' ? trad('Aucune demande de fonds à traiter.') : trad('Aucune demande de fonds ici.')}</Vide>
      ) : (
        <>
          <Chiffres
            elements={[
              { libelle: trad('À traiter'), valeur: donnees.aTraiter, ton: donnees.aTraiter ? ('attention' as const) : undefined },
              { libelle: trad('Accordées, paiement en cours'), valeur: donnees.accordees },
            ]}
          />
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr>
                  <th>{trad('Référence')}</th>
                  <th>{trad('Membre de l’équipe')}</th>
                  <th>{trad('Pour')}</th>
                  <th className="gs-droite">{trad('Montant')}</th>
                  <th>{trad('État')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {donnees.elements.map((d) => (
                  <tr key={d.id} className="gs-cliquable" {...cliquable(() => setDetail(d.id), trad('Voir le détail de la demande'))}>
                    <td>
                      <strong className="gs-code">{d.reference}</strong>
                      <span className="gs-discret">{dateHeureFr(d.creeLe)}</span>
                    </td>
                    <td>
                      <Personne nom={d.personnel.nom} detail={d.personnel.telephone} />
                    </td>
                    <td>
                      {CATEGORIES[d.categorie]}
                      {d.origine === 'GESTION' ? ` · ${trad('décidé par la direction')}` : ''}
                      <span className="gs-discret">{d.motif}</span>
                    </td>
                    <td className="gs-droite">
                      <span className="gs-montant">{formaterPrix(d.montant, d.devise)}</span>
                      {d.modePaiement ? <span className="gs-discret">{d.modePaiement === 'ESPECES' ? trad('espèces') : trad('Mobile Money')}</span> : null}
                    </td>
                    <td>
                      <Etat statut={TON[d.statut]} libelle={STATUTS[d.statut]} />
                      {d.statut === 'ACCORDEE' && d.versement ? (
                        <span className="gs-discret">{d.versement.statut === 'ECHEC' ? trad('versement échoué') : d.versement.statut === 'INCERTAIN' ? trad('versement incertain') : trad('versement en cours')}</span>
                      ) : null}
                    </td>
                    <td className="gs-droite">{actions(d)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {vue ? (
            <Tiroir
              etiquette={trad('Détail de la demande de fonds')}
              titre={vue.reference}
              sousTitre={CATEGORIES[vue.categorie]}
              etat={<Etat statut={TON[vue.statut]} libelle={STATUTS[vue.statut]} />}
              onFermer={() => setDetail(null)}
              actions={actions(vue)}
            >
              <Lignes
                lignes={[
                  [trad('Membre de l’équipe'), `${vue.personnel.nom} · ${vue.personnel.telephone}`],
                  [trad('Montant'), formaterPrix(vue.montant, vue.devise)],
                  [trad('Motif'), vue.motif],
                  [trad('Origine'), vue.origine === 'GESTION' ? trad('Décidé par la direction') : trad('Demandé depuis l’application terrain')],
                  [trad('Demandé le'), dateHeureFr(vue.creeLe)],
                  vue.decidePar ? [trad('Décidé par'), `${vue.decidePar}${vue.decideLe ? ` · ${dateHeureFr(vue.decideLe)}` : ''}`] : null,
                  vue.modePaiement ? [trad('Paiement'), vue.modePaiement === 'ESPECES' ? trad('Espèces') : trad('Mobile Money (FlexPay)')] : null,
                  vue.versement ? [trad('Versement'), `${vue.versement.reference} · ${vue.versement.statut}${vue.versement.message ? ` · ${vue.versement.message}` : ''}`] : null,
                  vue.payeeLe ? [trad('Payée le'), dateHeureFr(vue.payeeLe)] : null,
                  vue.reponse ? [trad('Réponse'), vue.reponse] : null,
                ]}
              />
              {vue.personnel.id === moi && aDecider(vue) ? <p className="gs-modale__note">{trad('Une autre personne autorisée doit décider de votre propre demande.')}</p> : null}
            </Tiroir>
          ) : null}
        </>
      )}
    </>
  );
}

function FormulaireDecision({ ctx, demande, refus, onFermer, onFini }: { ctx: ContexteGestion; demande: DemandeFonds; refus: boolean; onFermer: () => void; onFini: () => void }) {
  const [mode, setMode] = useState<'ESPECES' | 'MOBILE_MONEY'>('MOBILE_MONEY');
  const [montant, setMontant] = useState(String(demande.montant).replace('.', ','));
  const [reponse, setReponse] = useState('');
  const a = useAction(ctx);
  const valeur = lireNombre(montant);
  const corrigeable = demande.statut === 'DEMANDEE';
  const manque = refus
    ? reponse.trim().length < 3
      ? trad('Donnez le motif du refus.')
      : null
    : !(valeur > 0)
      ? trad('Indiquez le montant.')
      : null;

  return (
    <ModaleFormulaire
      titre={refus ? tradf('Refuser la demande {0}', demande.reference) : tradf('Accorder et payer {0}', demande.reference)}
      aide={tradf('{0} demande {1} : {2}', demande.personnel.nom, formaterPrix(demande.montant, demande.devise), demande.motif)}
      libelle={refus ? trad('Refuser') : mode === 'ESPECES' ? trad('Noter comme payé en espèces') : trad('Envoyer sur son Mobile Money')}
      occupe={a.occupe}
      desactive={Boolean(manque)}
      onFermer={onFermer}
      onEnvoyer={() =>
        void a.agir(
          () =>
            refus
              ? g(`/fonds/${demande.id}/refuser`, { corps: { reponse: reponse.trim() } })
              : g(`/fonds/${demande.id}/accorder`, {
                  corps: { mode, ...(corrigeable && valeur !== demande.montant ? { montant: valeur } : {}), ...(reponse.trim() ? { reponse: reponse.trim() } : {}) },
                }),
          refus
            ? tradf('Demande {0} refusée. {1} est prévenu.', demande.reference, demande.personnel.nom)
            : mode === 'ESPECES'
              ? tradf('Demande {0} payée en espèces.', demande.reference)
              : tradf('Demande {0} accordée : versement envoyé à FlexPay.', demande.reference),
          onFini,
        )
      }
    >
      {refus ? null : (
        <>
          <fieldset className="gs-choix">
            <legend>{trad('Comment payer ?')}</legend>
            {(['MOBILE_MONEY', 'ESPECES'] as const).map((m) => (
              <label key={m} className={`gs-choix__option${mode === m ? ' gs-choix__option--actif' : ''}`}>
                <input type="radio" name="mode-fonds" checked={mode === m} onChange={() => setMode(m)} />
                {m === 'ESPECES' ? trad('Espèces remises en main propre') : tradf('Mobile Money ({0})', demande.personnel.telephone)}
              </label>
            ))}
          </fieldset>
          <label>
            {tradf('Montant accordé ({0})', demande.devise === 'CDF' ? 'FC' : demande.devise)}
            <input className="gs-champ" inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} disabled={!corrigeable} />
          </label>
        </>
      )}
      <label>
        {refus ? trad('Motif du refus (l’agent le verra)') : trad('Message à l’agent (facultatif)')}
        <input className="gs-champ" value={reponse} onChange={(e) => setReponse(e.target.value)} maxLength={200} />
      </label>
      {!refus && mode === 'MOBILE_MONEY' ? (
        <p className="gs-modale__note">{trad('L’argent part sur le numéro enregistré de l’agent. Un numéro modifié depuis moins de 48 heures est refusé.')}</p>
      ) : null}
    </ModaleFormulaire>
  );
}

function FormulairePaiementDirect({ ctx, onFermer, onFini }: { ctx: ContexteGestion; onFermer: () => void; onFini: () => void }) {
  const { donnees: personnel } = useCharge<MembrePersonnel[]>('/personnel', ctx);
  const [personnelId, setPersonnelId] = useState('');
  const [categorie, setCategorie] = useState<CategorieFonds>('PRIME');
  const [montant, setMontant] = useState('');
  const [devise, setDevise] = useState<'CDF' | 'USD'>('CDF');
  const [motif, setMotif] = useState('');
  const [mode, setMode] = useState<'ESPECES' | 'MOBILE_MONEY'>('MOBILE_MONEY');
  const a = useAction(ctx);
  const valeur = lireNombre(montant);
  const autres = useMemo(() => (personnel ?? []).filter((p) => p.id !== ctx.agent.id), [personnel, ctx.agent.id]);
  const membre = autres.find((p) => p.id === personnelId);
  const manque = !personnelId
    ? trad('Choisissez la personne.')
    : !(valeur > 0)
      ? trad('Indiquez le montant.')
      : devise === 'CDF' && !Number.isInteger(valeur)
        ? trad('Un montant en francs est un nombre entier.')
        : motif.trim().length < 3
          ? trad('Indiquez le motif.')
          : null;

  return (
    <ModaleFormulaire
      titre={trad('Payer un membre de l’équipe')}
      aide={trad('Une prime, une avance, un achat à rembourser… Le paiement est enregistré avec les demandes de fonds.')}
      libelle={mode === 'ESPECES' ? trad('Noter comme payé en espèces') : trad('Envoyer sur son Mobile Money')}
      occupe={a.occupe}
      desactive={Boolean(manque)}
      onFermer={onFermer}
      onEnvoyer={() =>
        void a.agir(
          () => g('/fonds', { corps: { personnelId, categorie, montant: valeur, devise, motif: motif.trim(), mode } }),
          tradf('Paiement de {0} à {1} enregistré.', formaterPrix(valeur, devise), membre?.nom ?? ''),
          onFini,
        )
      }
    >
      <label>
        {trad('Membre de l’équipe')}
        <select className="gs-champ" value={personnelId} onChange={(e) => setPersonnelId(e.target.value)} required>
          <option value="">{trad('Choisir…')}</option>
          {autres.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nom} · {p.telephone}
            </option>
          ))}
        </select>
      </label>
      <div className="gs-modale__deux">
        <label>
          {trad('Pour')}
          <select className="gs-champ" value={categorie} onChange={(e) => setCategorie(e.target.value as CategorieFonds)}>
            {Object.entries(CATEGORIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          {trad('Montant')}
          <span className="gs-champ-groupe">
            <input className="gs-champ" inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} required />
            <select className="gs-champ" value={devise} onChange={(e) => setDevise(e.target.value as 'CDF' | 'USD')} aria-label={trad('Devise')}>
              <option value="CDF">FC</option>
              <option value="USD">USD</option>
            </select>
          </span>
        </label>
      </div>
      <label>
        {trad('Motif')}
        <input className="gs-champ" value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={300} placeholder={trad('Ex. prime de fin d’année')} required />
      </label>
      <fieldset className="gs-choix">
        <legend>{trad('Comment payer ?')}</legend>
        {(['MOBILE_MONEY', 'ESPECES'] as const).map((m) => (
          <label key={m} className={`gs-choix__option${mode === m ? ' gs-choix__option--actif' : ''}`}>
            <input type="radio" name="mode-direct" checked={mode === m} onChange={() => setMode(m)} />
            {m === 'ESPECES' ? trad('Espèces remises en main propre') : trad('Mobile Money (numéro enregistré)')}
          </label>
        ))}
      </fieldset>
      {manque && personnelId ? <p className="gs-modale__note">{manque}</p> : null}
    </ModaleFormulaire>
  );
}
