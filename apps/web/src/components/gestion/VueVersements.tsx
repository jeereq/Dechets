'use client';

import { useMemo, useState } from 'react';
import { cliquable, Lignes, Tiroir } from './Fiche';
import { g, type LigneMenage, type MembrePersonnel, type Versement } from '@/lib/gestion-api';
import { formaterPrix } from '@/lib/format';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateHeureFr, STATUT_VERSEMENT } from './libelles';
import { lireNombre } from './ChampMontant';
import { BoutonAjout, Chargement, Chiffres, Confirmer, Etat, ModaleFormulaire, Onglets, Personne, Vide } from './Petits';
import { ChercherAbonne } from './VuePaiements';
import { trad, tradf } from '@/lib/i18n-gestion';

interface DonneesVersements {
  reel: boolean;
  solde: Array<{ devise: string; montant: number }> | null;
  elements: Versement[];
}

const BENEFICIAIRE: Record<Versement['beneficiaire'], string> = {
  ABONNE: trad('Abonné'),
  PERSONNEL: trad('Membre du personnel'),
  AUTRE: trad('Autre personne'),
};

/**
 * Versements FlexPay (payout) : rembourser un abonné, payer un membre du personnel ou un tiers sur
 * son Mobile Money. Un versement « incertain » n'est jamais renvoyé : on vérifie chez FlexPay, puis on le clôt.
 */
export function VueVersements({ ctx }: { ctx: ContexteGestion }) {
  const [statut, setStatut] = useState('');
  const [nouveau, setNouveau] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const { donnees, erreur, recharger } = useCharge<DonneesVersements>(`/versements${statut ? `?statut=${statut}` : ''}`, ctx);
  const { occupe, agir } = useAction(ctx);
  const vue = detail ? donnees?.elements.find((v) => v.id === detail) : undefined;

  const actions = (v: Versement) =>
    v.statut === 'EN_ATTENTE' || v.statut === 'INCERTAIN' ? (
      <span className="gs-actions-ligne">
        <button
          className="gs-bouton"
          disabled={occupe}
          onClick={(e) => {
            e.stopPropagation();
            void agir(() => g(`/versements/${v.id}/verifier`, { corps: {} }), trad('État demandé à FlexPay.'), recharger);
          }}
        >
          {trad('Vérifier')}
        </button>
        {v.statut === 'INCERTAIN' ? (
          <>
            <Confirmer
              libelle={trad('Versé')}
              question={trad('Vous avez vérifié chez FlexPay que l’argent est bien parti ?')}
              occupe={occupe}
              onConfirme={() => void agir(() => g(`/versements/${v.id}/cloturer`, { corps: { statut: 'VERSE' } }), trad('Versement clôturé : versé.'), recharger)}
            />
            <Confirmer
              libelle={trad('Non versé')}
              question={trad('Vous avez vérifié chez FlexPay que rien n’est parti ? Un crédit remboursé sera rendu à l’abonné.')}
              occupe={occupe}
              onConfirme={() => void agir(() => g(`/versements/${v.id}/cloturer`, { corps: { statut: 'ECHEC' } }), trad('Versement clôturé : non versé.'), recharger)}
            />
          </>
        ) : null}
      </span>
    ) : null;

  return (
    <>
      <div className="gs-entete-section">
        <p className="gs-aide">
          {trad('Remboursements et paiements envoyés sur Mobile Money par FlexPay. Un versement incertain n’est jamais renvoyé : vérifiez-le d’abord.')}
        </p>
        <BoutonAjout onClick={() => setNouveau(true)}>{trad('Nouveau versement')}</BoutonAjout>
      </div>

      {nouveau ? (
        <FormulaireVersement
          ctx={ctx}
          onFermer={() => setNouveau(false)}
          onFini={() => {
            setNouveau(false);
            recharger();
          }}
        />
      ) : null}

      <Onglets
        etiquette={trad('État des versements')}
        actif={statut || 'TOUS'}
        onChange={(id) => setStatut(id === 'TOUS' ? '' : id)}
        onglets={[{ id: 'TOUS', libelle: trad('Tous') }, ...Object.entries(STATUT_VERSEMENT).map(([id, libelle]) => ({ id, libelle }))]}
      />

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : (
        <>
          {!donnees.reel ? (
            <p className="gs-modale__note">{trad('FlexPay payout n’est pas encore configuré : les versements sont simulés, aucun argent ne part.')}</p>
          ) : null}
          {donnees.solde ? (
            <Chiffres elements={donnees.solde.map((s) => ({ libelle: tradf('Solde FlexPay {0}', s.devise), valeur: formaterPrix(s.montant, s.devise) }))} />
          ) : null}
          {donnees.elements.length === 0 ? (
            <Vide icone="paiements">{trad('Aucun versement pour le moment.')}</Vide>
          ) : (
            <div className="gs-tableau-boite">
              <table className="gs-tableau">
                <thead>
                  <tr>
                    <th>{trad('Référence')}</th>
                    <th>{trad('Bénéficiaire')}</th>
                    <th>{trad('Date')}</th>
                    <th className="gs-droite">{trad('Montant')}</th>
                    <th>{trad('État')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {donnees.elements.map((v) => (
                    <tr key={v.id} className="gs-cliquable" {...cliquable(() => setDetail(v.id), trad('Voir le détail du versement'))}>
                      <td>
                        <strong className="gs-code">{v.reference}</strong>
                        <span className="gs-discret">{v.motif}</span>
                      </td>
                      <td>
                        <Personne nom={v.nom} detail={v.code ?? `${BENEFICIAIRE[v.beneficiaire]} · ${v.telephone}`} />
                      </td>
                      <td>
                        {dateHeureFr(v.creeLe)}
                        {v.demandePar ? <span className="gs-discret">{trad('par')} {v.demandePar}</span> : null}
                      </td>
                      <td className="gs-droite">
                        <span className="gs-montant">{formaterPrix(v.montant, v.devise)}</span>
                        {v.rembourseCredit ? <span className="gs-discret">{trad('crédit remboursé')}</span> : null}
                      </td>
                      <td>
                        <Etat statut={v.statut} libelle={STATUT_VERSEMENT[v.statut] ?? v.statut} />
                      </td>
                      <td className="gs-droite">{actions(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {vue ? (
            <Tiroir
              etiquette={trad('Détail du versement')}
              titre={vue.reference}
              sousTitre={vue.motif}
              etat={<Etat statut={vue.statut} libelle={STATUT_VERSEMENT[vue.statut] ?? vue.statut} />}
              onFermer={() => setDetail(null)}
              actions={actions(vue)}
            >
              <Lignes
                lignes={[
                  [trad('Bénéficiaire'), `${vue.nom}${vue.code ? ` · ${vue.code}` : ''} (${BENEFICIAIRE[vue.beneficiaire]})`],
                  [trad('Numéro Mobile Money'), vue.telephone],
                  [trad('Montant'), formaterPrix(vue.montant, vue.devise)],
                  vue.devise !== 'CDF' ? [trad('Contre-valeur en francs'), formaterPrix(vue.francs)] : null,
                  vue.rembourseCredit ? [trad('Crédit de l’abonné'), trad('Débité du montant (rendu si le versement échoue)')] : null,
                  [trad('Demandé par'), vue.demandePar],
                  [trad('Date'), dateHeureFr(vue.creeLe)],
                  vue.message ? [trad('Réponse de FlexPay'), vue.message] : null,
                ]}
              />
            </Tiroir>
          ) : null}
        </>
      )}
    </>
  );
}

function FormulaireVersement({ ctx, onFermer, onFini }: { ctx: ContexteGestion; onFermer: () => void; onFini: () => void }) {
  // Clé tirée une fois à l'ouverture : un double clic ou un second envoi ne paie pas deux fois.
  const source = useMemo(() => `vs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, []);
  const [type, setType] = useState<Versement['beneficiaire']>('ABONNE');
  const [abonne, setAbonne] = useState<LigneMenage | null>(null);
  const [personnelId, setPersonnelId] = useState('');
  const [nom, setNom] = useState('');
  const [telephone, setTelephone] = useState('+243');
  const [montant, setMontant] = useState('');
  const [devise, setDevise] = useState<'CDF' | 'USD'>('CDF');
  const [motif, setMotif] = useState('');
  const [rembourse, setRembourse] = useState(true);
  const { donnees: personnel } = useCharge<MembrePersonnel[]>(type === 'PERSONNEL' ? '/personnel' : null, ctx);
  const a = useAction(ctx);

  const valeur = lireNombre(montant);
  const membre = personnel?.find((p) => p.id === personnelId);
  const manque =
    type === 'ABONNE' && !abonne
      ? trad('Choisissez l’abonné.')
      : type === 'PERSONNEL' && !personnelId
        ? trad('Choisissez la personne.')
        : type === 'AUTRE' && (nom.trim().length < 2 || !/^\+243\d{9}$/.test(telephone.trim()))
          ? trad('Indiquez le nom et le numéro (+243 suivi de 9 chiffres).')
          : !(valeur > 0)
            ? trad('Indiquez le montant.')
            : devise === 'CDF' && !Number.isInteger(valeur)
              ? trad('Un montant en francs est un nombre entier.')
              : motif.trim().length < 3
                ? trad('Indiquez le motif.')
                : null;
  const destinataire = type === 'ABONNE' ? abonne?.nom : type === 'PERSONNEL' ? membre?.nom : nom.trim();

  return (
    <ModaleFormulaire
      titre={trad('Nouveau versement')}
      aide={trad('L’argent part sur le numéro enregistré du bénéficiaire. Un numéro modifié depuis moins de 48 heures est refusé.')}
      libelle={trad('Verser')}
      occupe={a.occupe}
      desactive={Boolean(manque)}
      onFermer={onFermer}
      onEnvoyer={() =>
        void a.agir(
          () =>
            g('/versements', {
              corps: {
                source,
                beneficiaire: type,
                menageId: type === 'ABONNE' ? abonne?.id : undefined,
                personnelId: type === 'PERSONNEL' ? personnelId : undefined,
                nom: type === 'AUTRE' ? nom.trim() : undefined,
                telephone: type === 'AUTRE' ? telephone.trim() : undefined,
                montant: valeur,
                devise,
                motif: motif.trim(),
                rembourseCredit: type === 'ABONNE' ? rembourse : undefined,
              },
            }),
          tradf('Versement de {0} à {1} envoyé à FlexPay.', formaterPrix(valeur, devise), destinataire ?? ''),
          onFini,
        )
      }
    >
      <fieldset className="gs-choix">
        <legend>{trad('Bénéficiaire')}</legend>
        {(['ABONNE', 'PERSONNEL', 'AUTRE'] as const).map((t) => (
          <label key={t} className={`gs-choix__option${type === t ? ' gs-choix__option--actif' : ''}`}>
            <input type="radio" name="beneficiaire" checked={type === t} onChange={() => setType(t)} />
            {BENEFICIAIRE[t]}
          </label>
        ))}
      </fieldset>

      {type === 'ABONNE' ? (
        <>
          <ChercherAbonne ctx={ctx} choisi={abonne} onChoisir={setAbonne} />
          {abonne ? (
            <label className="gs-case">
              <input type="checkbox" checked={rembourse} onChange={(e) => setRembourse(e.target.checked)} />
              {trad('Rembourser son crédit (le montant est retiré de son crédit, rendu si le versement échoue)')}
            </label>
          ) : null}
        </>
      ) : type === 'PERSONNEL' ? (
        <label>
          {trad('Personne')}
          <select className="gs-champ" value={personnelId} onChange={(e) => setPersonnelId(e.target.value)} required>
            <option value="">{trad('Choisir…')}</option>
            {(personnel ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom} · {p.telephone}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="gs-modale__deux">
          <label>
            {trad('Nom')}
            <input className="gs-champ" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={80} required />
          </label>
          <label>
            {trad('Numéro Mobile Money')}
            <input className="gs-champ" type="tel" value={telephone} onChange={(e) => setTelephone(e.target.value.replace(/[^\d+]/g, ''))} required />
          </label>
        </div>
      )}

      <div className="gs-modale__deux">
        <label>
          {trad('Montant')}
          <input className="gs-champ" inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} required />
        </label>
        <label>
          {trad('Devise')}
          <select className="gs-champ" value={devise} onChange={(e) => setDevise(e.target.value as 'CDF' | 'USD')}>
            <option value="CDF">{trad('Francs (CDF)')}</option>
            <option value="USD">{trad('Dollars (USD)')}</option>
          </select>
        </label>
      </div>
      <label>
        {trad('Motif')}
        <input className="gs-champ" value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={120} placeholder={trad('Ex. remboursement, prime de décembre')} required />
      </label>
      {manque && (abonne || type !== 'ABONNE') ? <p className="gs-modale__note">{manque}</p> : null}
    </ModaleFormulaire>
  );
}
