'use client';

import { Chargeur, SqueletteListe } from '@/components/Squelette';
import { useCallback, useEffect, useState } from 'react';
import {
  appeler,
  ErreurApi,
  type ApercuDemande, type ReglementDemande,
  type Demande,
} from '@/lib/espace-api';
import { formaterPrix } from '@/lib/format';
import { estSessionExpiree, texteErreur, type Contexte } from './contexte';
import { IconeApp } from './IconesApp';
import { NoteValidation } from './NoteValidation';
import { ChoixModeEnLigne, PayerPassage, type ModeEnLigne } from './PayerPassage';
import { dateCourte, joursA, remplir } from './utilitaires';

type TypeDemande = Demande['type'];

export function VuePassages({ ctx }: { ctx: Contexte }) {
  const { t, locale, menage } = ctx;
  const [demandes, setDemandes] = useState<Demande[] | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [type, setType] = useState<TypeDemande>('DES_QUE_POSSIBLE');
  const [date, setDate] = useState(joursA(1));
  const [apercu, setApercu] = useState<ApercuDemande | null>(null);
  const [reglement, setReglement] = useState<ReglementDemande>('CREDIT');
  const [natures, setNatures] = useState<string[]>([]);
  const nomNature = (n: { nomFr: string; nomEn: string | null }) => (locale === 'en' && n.nomEn ? n.nomEn : n.nomFr);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);
  const [aAnnuler, setAAnnuler] = useState<string | null>(null);
  // « Payer maintenant » : moyen choisi dans le formulaire ; puis le paiement d'un passage suivi dans la liste.
  const [modePaiement, setModePaiement] = useState<ModeEnLigne>('AIRTEL_MONEY');
  const [numeroPaiement, setNumeroPaiement] = useState('');
  const [aPayer, setAPayer] = useState<{ id: string; reference?: string } | null>(null);

  const gerer = useCallback(
    (e: unknown) => {
      if (estSessionExpiree(e)) ctx.expirer();
      else setErreur(texteErreur(e, t));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t],
  );

  const charger = useCallback(async () => {
    try {
      setDemandes(await appeler<Demande[]>('/demandes'));
    } catch (e) {
      setDemandes([]);
      gerer(e);
    }
  }, [gerer]);

  useEffect(() => {
    void charger();
  }, [charger]);

  async function ouvrir() {
    setOuvert(true);
    setErreur(null);
    setSucces(null);
    try {
      const a = await appeler<ApercuDemande>('/demandes/apercu');
      setApercu(a);
      // Crédit suffisant : on le prend ; sinon, le premier autre mode ouvert.
      const modes = a.reglements ?? ['CREDIT'];
      setReglement(a.suffisant || modes.length === 1 ? 'CREDIT' : (modes.find((m) => m !== 'CREDIT') ?? 'CREDIT'));
    } catch (e) {
      gerer(e);
    }
  }

  async function confirmer(event: React.FormEvent) {
    event.preventDefault();
    setOccupe(true);
    setErreur(null);
    try {
      const d = await appeler<Demande & { credit: number; paiement?: { reference?: string; etape?: string; url?: string | null; erreur?: string } }>('/demandes', {
        corps: {
          type,
          reglement,
          natures,
          dateSouhaitee: type === 'JOUR_PRECIS' ? new Date(`${date}T08:00:00`).toISOString() : undefined,
          ...(reglement === 'EN_LIGNE'
            ? { paiement: { mode: modePaiement, ...(modePaiement !== 'CARTE' && numeroPaiement.trim() ? { telephone: numeroPaiement.trim() } : {}) } }
            : {}),
        },
      });
      ctx.majMenage({ ...menage, credit: d.credit });
      // Carte : la page de paiement FlexPay ; Mobile Money : on suit la confirmation dans la liste.
      if (d.paiement?.url) {
        window.location.href = d.paiement.url;
        return;
      }
      if (d.paiement?.reference) setAPayer({ id: d.id, reference: d.paiement.reference });
      setSucces(
        d.paiement?.erreur
          ? remplir(t.passages.paiementPasParti, { erreur: d.paiement.erreur })
          : remplir(t.passages.succes, { reference: d.reference }),
      );
      setOuvert(false);
      setNatures([]);
      await charger();
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 402) setErreur(t.passages.insuffisant);
      else gerer(e);
    } finally {
      setOccupe(false);
    }
  }

  async function annuler(id: string) {
    setOccupe(true);
    setErreur(null);
    try {
      const d = await appeler<Demande & { credit: number }>(`/demandes/${id}/annuler`, { corps: {} });
      ctx.majMenage({ ...menage, credit: d.credit });
      setSucces(t.passages.annulee);
      setAAnnuler(null);
      await charger();
    } catch (e) {
      gerer(e);
    } finally {
      setOccupe(false);
    }
  }

  const options: Array<[TypeDemande, string, string]> = [
    ['DES_QUE_POSSIBLE', t.passages.desQuePossible, t.passages.desQuePossibleAide],
    ['JOUR_PRECIS', t.passages.jourPrecis, t.passages.jourPrecisAide],
    ['PROCHAIN_PASSAGE', t.passages.prochainPassage, t.passages.prochainPassageAide],
  ];

  return (
    <div className="app-page">
      <h1 className="app-page__titre">{t.passages.titre}</h1>

      {succes ? (
        <p className="app-succes" role="status">
          <IconeApp nom="verifie" />
          {succes}
        </p>
      ) : null}

      <NoteValidation menage={menage} t={t} />

      {!ouvert ? (
        <button className="bouton bouton--principal bouton--grand" onClick={ouvrir} disabled={menage.statut !== 'ACTIF'}>
          <IconeApp nom="plus" />
          {t.passages.nouvelle}
        </button>
      ) : (
        <form className="app-carte app-formulaire" onSubmit={confirmer}>
          <fieldset className="app-choix">
            <legend>{t.passages.quand}</legend>
            {options.map(([valeur, titre, aide]) => (
              <label key={valeur} className={`app-option${type === valeur ? ' app-option--active' : ''}`}>
                <input
                  type="radio"
                  name="type"
                  value={valeur}
                  checked={type === valeur}
                  onChange={() => setType(valeur)}
                />
                <span className="app-option__texte">
                  <strong>{titre}</strong>
                  <span>{aide}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {type === 'JOUR_PRECIS' ? (
            <div className="champ">
              <label htmlFor="dem-date">{t.passages.date}</label>
              <input
                id="dem-date"
                type="date"
                value={date}
                min={joursA(1)}
                max={joursA(30)}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
          ) : null}

          {apercu ? (
            <dl className="app-recap">
              <div>
                <dt>{t.passages.cout}</dt>
                <dd>{formaterPrix(apercu.cout)}</dd>
              </div>
              <div>
                <dt>{t.passages.credit}</dt>
                <dd>{formaterPrix(menage.credit)}</dd>
              </div>
              {apercu.suffisant && reglement === 'CREDIT' ? (
                <div className="app-recap__fin">
                  <dt>{t.passages.reste}</dt>
                  <dd>{formaterPrix(apercu.resteApres)}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          {apercu?.natures?.length ? (
            <fieldset className="app-choix">
              <legend>{t.passages.natures}</legend>
              <p className="discret">{t.passages.naturesAide}</p>
              <div className="app-natures">
                {apercu.natures.map((n) => {
                  const coche = natures.includes(n.id);
                  const description = locale === 'en' && n.descriptionEn ? n.descriptionEn : n.descriptionFr;
                  return (
                    <label key={n.id} className={`app-nature${coche ? ' app-nature--active' : ''}`} title={description ?? undefined}>
                      <input type="checkbox" checked={coche} onChange={() => setNatures(coche ? natures.filter((x) => x !== n.id) : [...natures, n.id])} />
                      {nomNature(n)}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : null}

          {apercu && (apercu.reglements ?? ['CREDIT']).length > 1 ? (
            <fieldset className="app-choix">
              <legend>{t.passages.payer}</legend>
              {(apercu.reglements ?? ['CREDIT']).map((m) => {
                const bloque = m === 'CREDIT' && !apercu.suffisant;
                return (
                  <label key={m} className={`app-option${reglement === m ? ' app-option--active' : ''}${bloque ? ' app-option--inactive' : ''}`}>
                    <input type="radio" name="reglement" value={m} checked={reglement === m} disabled={bloque} onChange={() => setReglement(m)} />
                    <span className="app-option__texte">
                      <strong>{t.passages.reglements[m]}</strong>
                      <span>{bloque ? t.passages.reglementsAide.CREDIT_INSUFFISANT : t.passages.reglementsAide[m]}</span>
                    </span>
                  </label>
                );
              })}
              {apercu.aPayer ? <p className="discret">{remplir(t.passages.dejaAPayer, { montant: formaterPrix(apercu.aPayer) })}</p> : null}
            </fieldset>
          ) : null}

          {reglement === 'EN_LIGNE' ? (
            <ChoixModeEnLigne ctx={ctx} mode={modePaiement} onMode={setModePaiement} numero={numeroPaiement} onNumero={setNumeroPaiement} nom="dem-paiement" />
          ) : null}

          {apercu && !apercu.suffisant && reglement === 'CREDIT' ? (
            <p className="app-erreur" role="alert">
              {t.passages.insuffisant}
            </p>
          ) : erreur ? (
            <p className="app-erreur" role="alert">
              {erreur}
            </p>
          ) : null}

          {apercu && !apercu.suffisant && reglement === 'CREDIT' ? (
            <button type="button" className="bouton bouton--soleil bouton--grand" onClick={() => ctx.aller('credit')}>
              {t.passages.recharger}
            </button>
          ) : (
            <button className="bouton bouton--principal bouton--grand" disabled={occupe || !apercu}>
              {occupe ? t.passages.envoi : reglement === 'EN_LIGNE' && apercu ? remplir(t.credit.payer, { montant: formaterPrix(apercu.cout) }) : t.passages.confirmer}
            </button>
          )}
          <button type="button" className="app-lien app-lien--centre" onClick={() => setOuvert(false)}>
            {t.profil.fermer}
          </button>
        </form>
      )}

      {!ouvert && erreur ? (
        <p className="app-erreur" role="alert">
          {erreur}
        </p>
      ) : null}

      <section className="app-carte">
        <h2 className="app-titre">{t.passages.historique}</h2>
        {demandes === null ? (
          <Chargeur libelle={t.chargement}><SqueletteListe n={2} /></Chargeur>
        ) : demandes.length === 0 ? (
          <p className="discret">{t.passages.aucune}</p>
        ) : (
          <ul className="app-liste">
            {demandes.map((d) => {
              const ouverte = d.statut === 'RECUE' || d.statut === 'PLANIFIEE';
              return (
                <li key={d.id} className="app-demande">
                  <div className="app-ligne">
                    <span className="app-ligne__texte">
                      <strong>{d.reference}</strong>
                      <span>
                        {t.passages.types[d.type]}
                        {d.dateSouhaitee ? ` · ${dateCourte(d.dateSouhaitee, locale)}` : ''}
                      </span>
                      {d.naturesNoms?.length ? <span>{d.naturesNoms.map(nomNature).join(', ')}</span> : null}
                      {d.reglement && d.reglement !== 'CREDIT' && d.statut !== 'ANNULEE' ? (
                        <span className={d.regleeLe ? 'app-paye' : 'app-a-payer'}>
                          {formaterPrix(d.cout)} ·{' '}
                          {d.regleeLe
                            ? t.passages.payee
                            : d.reglement === 'FIN_DE_MOIS'
                              ? t.passages.finDeMois
                              : d.reglement === 'EN_LIGNE'
                                ? t.passages.enLigneAttente
                                : t.passages.apresPassage}
                        </span>
                      ) : null}
                      {d.datePlanifiee ? (
                        <span>{remplir(t.passages.pour, { date: dateCourte(d.datePlanifiee, locale) })}</span>
                      ) : null}
                    </span>
                    <span
                      className={`etat ${
                        d.statut === 'PLANIFIEE' || d.statut === 'TERMINEE'
                          ? 'etat--ok'
                          : d.statut === 'ANNULEE'
                            ? 'etat--ko'
                            : 'etat--attente'
                      }`}
                    >
                      {t.passages.statuts[d.statut]}
                    </span>
                  </div>
                  {aPayer?.id === d.id ? (
                    <PayerPassage
                      ctx={ctx}
                      demande={{ id: d.id, reference: d.reference, cout: d.cout }}
                      reference={aPayer.reference}
                      onFini={() => void charger()}
                      onFermer={() => {
                        setAPayer(null);
                        void charger();
                      }}
                    />
                  ) : d.reglement && d.reglement !== 'CREDIT' && !d.regleeLe && d.statut !== 'ANNULEE' && menage.statut === 'ACTIF' ? (
                    <button
                      className="bouton bouton--principal bouton--petit app-payer-passage"
                      onClick={() => {
                        setSucces(null);
                        setAPayer({ id: d.id });
                      }}
                    >
                      {remplir(t.credit.payer, { montant: formaterPrix(d.cout) })}
                    </button>
                  ) : null}
                  {ouverte ? (
                    aAnnuler === d.id ? (
                      <div className="app-confirmer">
                        <p>
                          {d.reglement && d.reglement !== 'CREDIT' && !d.regleeLe
                            ? t.passages.annulerQuestionSansCredit
                            : remplir(t.passages.annulerQuestion, { montant: formaterPrix(d.cout) })}
                        </p>
                        <div className="app-confirmer__boutons">
                          <button className="bouton bouton--secondaire" onClick={() => setAAnnuler(null)}>
                            {t.passages.annulerNon}
                          </button>
                          <button className="bouton bouton--danger" disabled={occupe} onClick={() => annuler(d.id)}>
                            {t.passages.annulerOui}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button className="app-lien" onClick={() => setAAnnuler(d.id)}>
                        {t.passages.annuler}
                      </button>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
