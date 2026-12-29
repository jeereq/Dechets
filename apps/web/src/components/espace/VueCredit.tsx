'use client';

import { Chargeur, SqueletteListe } from '@/components/Squelette';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  appeler,
  type DeviseRecharge,
  type EtatAbonnement,
  MONTANT_MAX,
  MONTANT_MIN,
  type Paiement,
  type Recu,
} from '@/lib/espace-api';
import { formaterPrix } from '@/lib/format';
import { estSessionExpiree, texteErreur, type Contexte } from './contexte';
import { IconeApp } from './IconesApp';
import { NoteValidation } from './NoteValidation';
import { dateHeure, dateLongue, remplir } from './utilitaires';

type ModeEnLigne = 'AIRTEL_MONEY' | 'ORANGE_MONEY' | 'M_PESA' | 'AFRIMONEY' | 'CARTE';
const MODES: ModeEnLigne[] = ['AIRTEL_MONEY', 'ORANGE_MONEY', 'M_PESA', 'AFRIMONEY', 'CARTE'];

type Etape =
  | { nom: 'liste' }
  | { nom: 'recharge' }
  | { nom: 'attente'; reference: string; montant: number; devise?: string }
  | { nom: 'resultat'; reussi: boolean };

interface ReponsePaiement extends Paiement {
  etape: 'CONFIRMER_SUR_TELEPHONE' | 'REDIRIGER';
  url?: string;
  message?: string;
}

const DELAI_SONDAGE = 3000;
const SONDAGES_MAX = 60;

export function VueCredit({ ctx }: { ctx: Contexte }) {
  const { t, locale, menage, prix } = ctx;
  const [etape, setEtape] = useState<Etape>({ nom: 'liste' });
  const [paiements, setPaiements] = useState<Paiement[] | null>(null);
  const [montant, setMontant] = useState<number>(prix.passage * 2);
  // Devise de la recharge : francs par défaut ; dollars si la direction les a activés.
  const [devises, setDevises] = useState<DeviseRecharge[]>([]);
  const [devise, setDevise] = useState<'CDF' | 'USD'>('CDF');
  const [montantUsd, setMontantUsd] = useState<number>(5);
  // Abonné mensuel : payer un mois d'abonnement (au prix convenu) au lieu de recharger le crédit.
  const [abonnement, setAbonnement] = useState<EtatAbonnement | null>(null);
  const [moisAPayer, setMoisAPayer] = useState<string | null>(null);
  const [dernierObjet, setDernierObjet] = useState<'RECHARGE_CREDIT' | 'ABONNEMENT'>('RECHARGE_CREDIT');
  const [autre, setAutre] = useState('');
  const [mode, setMode] = useState<ModeEnLigne>('AIRTEL_MONEY');
  const [numero, setNumero] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recu, setRecu] = useState<Recu | 'indisponible' | null>(null);
  const sondage = useRef<number | null>(null);

  const arreterSondage = () => {
    if (sondage.current) window.clearTimeout(sondage.current);
    sondage.current = null;
  };
  useEffect(() => arreterSondage, []);

  const gerer = useCallback(
    (e: unknown) => {
      if (estSessionExpiree(e)) ctx.expirer();
      else setErreur(texteErreur(e, t));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t],
  );

  const [dus, setDus] = useState<{
    aPayer: number;
    aVenir: number;
    finDeMois: number;
  } | null>(null);

  const charger = useCallback(async () => {
    void appeler<{ aPayer: number; aVenir: number; finDeMois: number }>('/demandes/a-payer')
      .then(setDus)
      .catch(() => setDus(null));
    if (menage.formule === 'MENSUELLE') {
      void appeler<EtatAbonnement>('/paiements/abonnement')
        .then(setAbonnement)
        .catch(() => setAbonnement(null));
    }
    try {
      setPaiements(await appeler<Paiement[]>('/paiements'));
    } catch (e) {
      setPaiements([]);
      gerer(e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gerer, menage.formule]);

  useEffect(() => {
    void charger();
    void appeler<DeviseRecharge[]>('/paiements/devises')
      .then(setDevises)
      .catch(() => setDevises([]));
  }, [charger]);

  // Retour de la page de paiement par carte : …/espace?paiement=PM-0001&statut=ok#credit.
  // On suit le paiement jusqu'au bout (seule la vérification auprès de FlexPay fait foi), puis on nettoie l'adresse.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get('paiement');
    if (!reference || !/^PM-\d+$/.test(reference)) return;
    const statut = params.get('statut');
    params.delete('paiement');
    params.delete('statut');
    const reste = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${reste ? `?${reste}` : ''}${window.location.hash}`,
    );
    if (statut === 'annule' || statut === 'refuse') {
      setErreur(t.credit.retourCarte);
      return;
    }
    setEtape({ nom: 'attente', reference, montant: 0 });
    suivre(reference);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const usd = devises.find((d) => d.code === 'USD');
  const enDollars = devise === 'USD' && Boolean(usd);
  const montantChoisi = enDollars
    ? autre
      ? Math.round(Number.parseFloat(autre.replace(',', '.')) * 100) / 100
      : montantUsd
    : autre
      ? Number.parseInt(autre, 10)
      : montant;
  // Le crédit se compte en francs : les bornes s'appliquent à la contre-valeur.
  const francsChoisis = enDollars && usd ? Math.round(montantChoisi * usd.taux) : montantChoisi;
  const montantValide =
    Number.isFinite(montantChoisi) && montantChoisi > 0 && francsChoisis >= MONTANT_MIN && francsChoisis <= MONTANT_MAX;
  const deviseChoisie = enDollars ? 'USD' : 'CDF';

  function suivre(reference: string, essai = 0) {
    arreterSondage();
    sondage.current = window.setTimeout(async () => {
      try {
        const p = await appeler<Paiement & { credit: number }>(`/paiements/${reference}`);
        if (p.statut === 'RECU') {
          if (typeof p.credit === 'number') ctx.majMenage({ ...menage, credit: p.credit });
          setEtape({ nom: 'resultat', reussi: true });
          void charger();
          return;
        }
        if (p.statut === 'ECHEC') {
          setEtape({ nom: 'resultat', reussi: false });
          void charger();
          return;
        }
      } catch (e) {
        if (estSessionExpiree(e)) return ctx.expirer();
        // une coupure passagère ne doit pas arrêter le suivi
      }
      if (essai + 1 >= SONDAGES_MAX) {
        setEtape({ nom: 'liste' });
        void charger();
        return;
      }
      suivre(reference, essai + 1);
    }, DELAI_SONDAGE);
  }

  async function payer(event: React.FormEvent) {
    event.preventDefault();
    const mois = moisAPayer;
    if (!mois && !montantValide) return;
    setOccupe(true);
    setErreur(null);
    try {
      // Un mois d'abonnement : le serveur fixe le montant (prix convenu) ; une recharge : le montant choisi.
      const quoi = mois
        ? { objet: 'ABONNEMENT', moisCouvert: mois }
        : {
            objet: 'RECHARGE_CREDIT',
            montant: montantChoisi,
            devise: deviseChoisie,
          };
      setDernierObjet(mois ? 'ABONNEMENT' : 'RECHARGE_CREDIT');
      const reponse = await appeler<ReponsePaiement>('/paiements', {
        corps: mode === 'CARTE' ? { mode, ...quoi } : { mode, ...quoi, telephone: numero.trim() || undefined },
      });
      if (reponse.etape === 'REDIRIGER' && reponse.url) {
        window.location.href = reponse.url;
        return;
      }
      setEtape(
        mois && abonnement?.prix
          ? {
              nom: 'attente',
              reference: reponse.reference,
              montant: abonnement.prix.montant,
              devise: abonnement.prix.devise,
            }
          : {
              nom: 'attente',
              reference: reponse.reference,
              montant: montantChoisi,
              devise: deviseChoisie,
            },
      );
      suivre(reponse.reference);
    } catch (e) {
      gerer(e);
    } finally {
      setOccupe(false);
    }
  }

  async function voirRecu(reference: string) {
    setRecu('indisponible');
    try {
      setRecu(await appeler<Recu>(`/paiements/${reference}/recu`));
    } catch (e) {
      if (estSessionExpiree(e)) ctx.expirer();
    }
  }

  function terminer() {
    arreterSondage();
    setMoisAPayer(null);
    setEtape({ nom: 'liste' });
    setAutre('');
    setErreur(null);
  }

  if (etape.nom === 'attente') {
    return (
      <div className="app-page app-page--centre">
        <div className="app-attente" role="status" aria-live="polite">
          <span className="app-attente__rond" aria-hidden="true" />
          {etape.montant > 0 ? (
            <>
              <h1>{t.credit.attente}</h1>
              <p>
                {remplir(t.credit.attenteTexte, {
                  montant: formaterPrix(etape.montant, etape.devise),
                })}
              </p>
            </>
          ) : null}
          <p className="discret">{t.credit.verifie}</p>
        </div>
        <button className="app-lien app-lien--centre" onClick={terminer}>
          {t.profil.fermer}
        </button>
      </div>
    );
  }

  if (etape.nom === 'resultat') {
    return (
      <div className="app-page app-page--centre">
        <div className={`app-resultat ${etape.reussi ? 'app-resultat--ok' : 'app-resultat--ko'}`} role="status">
          <span className="app-resultat__icone">
            <IconeApp nom={etape.reussi ? 'verifie' : 'croix'} taille={40} />
          </span>
          <h1>{etape.reussi ? t.credit.reussi : t.credit.echec}</h1>
          <p>
            {etape.reussi
              ? dernierObjet === 'ABONNEMENT'
                ? t.credit.abonnementReussiTexte
                : t.credit.reussiTexte
              : t.credit.echecTexte}
          </p>
          {etape.reussi && dernierObjet !== 'ABONNEMENT' ? (
            <p className="app-resultat__solde">{formaterPrix(menage.credit)}</p>
          ) : null}
        </div>
        {etape.reussi ? (
          <button className="bouton bouton--principal bouton--grand" onClick={terminer}>
            {t.credit.termine}
          </button>
        ) : (
          <button className="bouton bouton--principal bouton--grand" onClick={() => setEtape({ nom: 'recharge' })}>
            {t.credit.reessayer}
          </button>
        )}
      </div>
    );
  }

  if (etape.nom === 'recharge') {
    const presets = enDollars ? [2, 5, 10, 20] : [1, 2, 3, 5].map((n) => prix.passage * n);
    const choisi = (m: number) => !autre && (enDollars ? montantUsd === m : montant === m);
    return (
      <div className="app-page">
        <button className="app-retour" onClick={terminer}>
          <IconeApp nom="retour" />
          {t.credit.titre}
        </button>
        <h1 className="app-page__titre">{moisAPayer ? t.credit.payerAbonnement : t.credit.recharger}</h1>

        <form className="app-carte app-formulaire" onSubmit={payer}>
          {moisAPayer && abonnement?.prix ? (
            <dl className="app-recap">
              <div className="app-recap__fin">
                <dt>
                  {remplir(t.credit.abonnementDe, {
                    mois: moisLocal(moisAPayer, locale),
                  })}
                </dt>
                <dd>{formaterPrix(abonnement.prix.montant, abonnement.prix.devise)}</dd>
              </div>
            </dl>
          ) : null}
          {!moisAPayer && usd ? (
            <fieldset className="app-choix">
              <legend>{t.credit.devise}</legend>
              <div className="app-montants">
                {(['CDF', 'USD'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`app-montant${devise === d ? ' app-montant--actif' : ''}`}
                    aria-pressed={devise === d}
                    onClick={() => {
                      setDevise(d);
                      setAutre('');
                    }}
                  >
                    {d === 'CDF' ? 'Francs (FC)' : 'Dollars ($)'}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {moisAPayer ? null : (
            <fieldset className="app-choix">
              <legend>{t.credit.montant}</legend>
              <div className="app-montants">
                {presets.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`app-montant${choisi(m) ? ' app-montant--actif' : ''}`}
                    onClick={() => {
                      if (enDollars) setMontantUsd(m);
                      else setMontant(m);
                      setAutre('');
                    }}
                  >
                    {formaterPrix(m, deviseChoisie)}
                  </button>
                ))}
              </div>
              <div className="champ">
                <label htmlFor="cr-autre">{t.credit.autre}</label>
                <input
                  id="cr-autre"
                  inputMode={enDollars ? 'decimal' : 'numeric'}
                  value={autre}
                  onChange={(e) =>
                    setAutre(enDollars ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="0"
                />
                <span className="champ__aide">
                  {remplir(t.credit.autreAide, {
                    min: formaterPrix(MONTANT_MIN),
                    max: formaterPrix(MONTANT_MAX),
                  })}
                </span>
              </div>
              {enDollars && usd && montantValide ? (
                <p className="app-info">
                  {remplir(t.credit.equivalent, {
                    francs: formaterPrix(francsChoisis),
                    taux: formaterPrix(usd.taux),
                  })}
                </p>
              ) : null}
            </fieldset>
          )}

          <fieldset className="app-choix">
            <legend>{t.credit.mode}</legend>
            {MODES.map((m) => (
              <label key={m} className={`app-option${mode === m ? ' app-option--active' : ''}`}>
                <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} />
                <span className="app-option__texte">
                  <strong>{t.credit.modes[m]}</strong>
                </span>
              </label>
            ))}
          </fieldset>

          {mode === 'CARTE' ? (
            <p className="app-info">{t.credit.carte}</p>
          ) : (
            <div className="champ">
              <label htmlFor="cr-numero">{t.credit.numero}</label>
              <input
                id="cr-numero"
                type="tel"
                inputMode="tel"
                placeholder={menage.telephone}
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
              />
              <span className="champ__aide">{t.credit.numeroAide}</span>
            </div>
          )}

          {erreur ? (
            <p className="app-erreur" role="alert">
              {erreur}
            </p>
          ) : null}

          <button
            className="bouton bouton--principal bouton--grand"
            disabled={occupe || (!moisAPayer && !montantValide)}
          >
            {occupe
              ? t.credit.envoi
              : remplir(t.credit.payer, {
                  montant:
                    moisAPayer && abonnement?.prix
                      ? formaterPrix(abonnement.prix.montant, abonnement.prix.devise)
                      : montantValide
                        ? formaterPrix(montantChoisi, deviseChoisie)
                        : '…',
                })}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="app-page">
      <h1 className="app-page__titre">{t.credit.titre}</h1>

      <NoteValidation menage={menage} t={t} />

      {abonnement?.mensuel ? (
        <section className="app-carte app-abonnement">
          <h2 className="app-titre">{t.credit.abonnementTitre}</h2>
          {abonnement.prix ? (
            <p className="app-abonnement__prix">
              {remplir(t.credit.abonnementPrix, {
                montant: formaterPrix(abonnement.prix.montant, abonnement.prix.devise),
              })}
            </p>
          ) : (
            <p className="discret">{t.credit.abonnementSansPrix}</p>
          )}
          <ul className="app-liste">
            {abonnement.mois.map((x) => (
              <li key={x.mois} className="app-ligne">
                <span className="app-ligne__texte">
                  <strong>{moisLocal(x.mois, locale)}</strong>
                </span>
                {x.etat === 'A_PAYER' && abonnement.prix && menage.statut === 'ACTIF' ? (
                  <button
                    className="bouton bouton--principal bouton--petit"
                    onClick={() => {
                      setErreur(null);
                      setMoisAPayer(x.mois);
                      setEtape({ nom: 'recharge' });
                    }}
                  >
                    {remplir(t.credit.payerMois, {
                      mois: moisLocal(x.mois, locale).split(' ')[0] ?? '',
                    })}
                  </button>
                ) : (
                  <span
                    className={`etat ${x.etat === 'PAYE' ? 'etat--ok' : x.etat === 'EN_COURS' ? 'etat--attente' : 'etat--ko'}`}
                  >
                    {x.etat === 'PAYE'
                      ? t.credit.moisPaye
                      : x.etat === 'EN_COURS'
                        ? t.credit.moisEnCours
                        : t.credit.moisAPayer}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="discret">{t.credit.abonnementAide}</p>
        </section>
      ) : null}

      <section className="app-solde">
        <p className="app-solde__libelle">{t.credit.solde}</p>
        <p className="app-solde__montant">{formaterPrix(menage.credit)}</p>
        <button
          className="bouton bouton--soleil"
          onClick={() => {
            setMoisAPayer(null);
            setEtape({ nom: 'recharge' });
          }}
          disabled={menage.statut !== 'ACTIF'}
        >
          <IconeApp nom="plus" taille={20} />
          {t.credit.recharger}
        </button>
      </section>

      {dus && (dus.aPayer > 0 || dus.aVenir > 0) ? (
        <section className="app-carte app-carte--a-payer">
          <h2 className="app-titre">{t.credit.dusTitre}</h2>
          <dl className="app-recap">
            {dus.aPayer > 0 ? (
              <div>
                <dt>{t.credit.dusFaits}</dt>
                <dd className="app-a-payer">{formaterPrix(dus.aPayer)}</dd>
              </div>
            ) : null}
            {dus.aVenir > 0 ? (
              <div>
                <dt>{t.credit.dusAVenir}</dt>
                <dd>{formaterPrix(dus.aVenir)}</dd>
              </div>
            ) : null}
            {dus.finDeMois > 0 ? (
              <div>
                <dt>{t.credit.dusFinDeMois}</dt>
                <dd>{formaterPrix(dus.finDeMois)}</dd>
              </div>
            ) : null}
          </dl>
          <p className="discret">{t.credit.dusAide}</p>
          {dus.aPayer > 0 ? (
            <button
              className="bouton bouton--principal"
              disabled={menage.statut !== 'ACTIF'}
              onClick={() => {
                setMoisAPayer(null);
                setAutre(String(Math.max(dus.aPayer - menage.credit, MONTANT_MIN)));
                setEtape({ nom: 'recharge' });
              }}
            >
              {remplir(t.credit.dusPayer, {
                montant: formaterPrix(Math.max(dus.aPayer - menage.credit, MONTANT_MIN)),
              })}
            </button>
          ) : null}
        </section>
      ) : null}

      {erreur ? (
        <p className="app-erreur" role="alert">
          {erreur}
        </p>
      ) : null}

      <section className="app-carte">
        <h2 className="app-titre">{t.credit.historique}</h2>
        {paiements === null ? (
          <Chargeur libelle={t.chargement}>
            <SqueletteListe n={2} />
          </Chargeur>
        ) : paiements.length === 0 ? (
          <p className="discret">{t.credit.aucun}</p>
        ) : (
          <ul className="app-liste">
            {paiements.map((p) => (
              <li key={p.id} className="app-demande">
                <div className="app-ligne">
                  <span className="app-ligne__texte">
                    <strong>
                      {p.devise && p.devise !== 'CDF' && p.montantDevise != null
                        ? `${formaterPrix(p.montantDevise, p.devise)} · ${formaterPrix(p.montant)}`
                        : formaterPrix(p.montant)}
                    </strong>
                    <span>
                      {t.credit.modes[p.mode as keyof typeof t.credit.modes] ?? p.mode} ·{' '}
                      {t.credit.objets[p.objet as keyof typeof t.credit.objets] ?? p.objet}
                      {p.moisCouvert ? ` · ${moisLocal(p.moisCouvert, locale)}` : ''}
                    </span>
                    <span>{dateHeure(p.creeLe, locale)}</span>
                  </span>
                  <span
                    className={`etat ${p.statut === 'RECU' ? 'etat--ok' : p.statut === 'ECHEC' ? 'etat--ko' : 'etat--attente'}`}
                  >
                    {t.credit.statuts[p.statut]}
                  </span>
                </div>
                {p.statut === 'RECU' ? (
                  <button className="app-lien" onClick={() => voirRecu(p.reference)}>
                    <IconeApp nom="recu" taille={18} /> {t.credit.voirRecu}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {recu ? (
        <div className="app-feuille" role="dialog" aria-modal="true" aria-label={t.credit.recu.titre}>
          <div className="app-recu">
            <h2>{t.credit.recu.titre}</h2>
            {recu === 'indisponible' ? (
              <p className="discret">{t.credit.recu.indisponible}</p>
            ) : (
              <>
                <p className="app-recu__emetteur">{recu.emetteur}</p>
                <dl className="app-recap">
                  <div>
                    <dt>{t.credit.recu.numero}</dt>
                    <dd>{recu.numero}</dd>
                  </div>
                  <div>
                    <dt>{t.credit.recu.date}</dt>
                    <dd>{dateLongue(recu.date, locale)}</dd>
                  </div>
                  <div>
                    <dt>{t.credit.recu.abonne}</dt>
                    <dd>
                      {recu.abonne.nom} ({recu.abonne.code})
                    </dd>
                  </div>
                  <div>
                    <dt>{t.credit.recu.objet}</dt>
                    <dd>
                      {t.credit.objets[recu.objet as keyof typeof t.credit.objets] ?? recu.objet}
                      {recu.moisCouvert ? ` · ${moisLocal(recu.moisCouvert, locale)}` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt>{t.credit.recu.mode}</dt>
                    <dd>{t.credit.modes[recu.mode as keyof typeof t.credit.modes] ?? recu.mode}</dd>
                  </div>
                  <div className="app-recap__fin">
                    <dt>{t.credit.recu.montant}</dt>
                    <dd>
                      {recu.devisePaiement && recu.devisePaiement !== 'CDF' && recu.montantDevise != null
                        ? `${formaterPrix(recu.montantDevise, recu.devisePaiement)} (${formaterPrix(recu.montant, recu.devise)})`
                        : formaterPrix(recu.montant, recu.devise)}
                    </dd>
                  </div>
                </dl>
              </>
            )}
            <div className="app-recu__actions">
              {recu !== 'indisponible' ? (
                <button className="bouton bouton--principal" onClick={() => window.print()}>
                  {t.credit.recu.imprimer}
                </button>
              ) : null}
              <button className="bouton bouton--secondaire" onClick={() => setRecu(null)}>
                {t.credit.recu.fermer}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** « 2026-11 » → « novembre 2026 » / « November 2026 ». */
function moisLocal(mois: string, locale: string) {
  const [a, m] = mois.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString(locale === 'en' ? 'en-GB' : 'fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
