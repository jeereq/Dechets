'use client';

import { PhotoAbonne } from './PhotoAbonne';
import { FairePayer } from './FairePayer';
import { avenueLisible } from '@/lib/adresse';
import { Chargeur, SqueletteListe } from '@/components/Squelette';
import { useCallback, useEffect, useState } from 'react';
import { appeler, ErreurApi, HORS_RESEAU } from '@/lib/espace-api';
import { formaterPrix } from '@/lib/format';
import {
  appelerPersonnel,
  terrain,
  texteErreurTerrain,
  type AbonneTrouve,
  type Caisse,
  type EncaissementFait,
} from '@/lib/terrain-api';
import { IconeApp } from '../espace/IconesApp';
import { Etat } from '../gestion/Petits';
import { listeMois, MODES, moisCourant, moisFr, OBJETS, objetPaiement, STATUT_PAIEMENT } from '../gestion/libelles';
import { heureCourte, type ContexteTerrain } from './contexte';

const MONTANT_MIN = 500;
const MONTANT_MAX = 500_000;

type ModeSaisi = 'CASH' | 'VIREMENT';
type Objet = 'RECHARGE_CREDIT' | 'PASSAGE' | 'ABONNEMENT';

/** Une devise de la liste du back-office (Réglages › Devises). */
interface DeviseTerrain {
  code: string;
  nom: string;
  symbole: string;
  taux: number;
  decimales: number;
}
const FRANC: DeviseTerrain = { code: 'CDF', nom: 'Franc congolais', symbole: 'FC', taux: 1, decimales: 0 };

/** Montant dans sa devise ; hors francs, avec l'équivalent en francs. */
const enDevise = (montant: number, d: DeviseTerrain) =>
  d.code === 'CDF'
    ? formaterPrix(montant)
    : `${montant.toLocaleString('fr-FR', { maximumFractionDigits: d.decimales })} ${d.symbole} (≈ ${formaterPrix(Math.round(montant * d.taux))})`;

function useDevises() {
  const [devises, setDevises] = useState<DeviseTerrain[]>([FRANC]);
  useEffect(() => {
    terrain<DeviseTerrain[]>('/devises')
      .then((l) => l.length && setDevises(l.some((d) => d.code === 'CDF') ? l : [FRANC, ...l]))
      .catch(() => undefined);
  }, []);
  return devises;
}

type Etape =
  | { nom: 'recherche' }
  | { nom: 'saisie'; abonne: AbonneTrouve }
  | { nom: 'confirmation'; abonne: AbonneTrouve; montant: number; devise: DeviseTerrain; mode: ModeSaisi; objet: Objet; mois: string | null }
  | { nom: 'fait'; abonne: AbonneTrouve; paiement: EncaissementFait }
  // Mobile Money : une demande part sur le téléphone de l'abonné, qui confirme lui-même.
  | { nom: 'mobile'; abonne: AbonneTrouve; montant: number };

export function VueEncaisser({ ctx }: { ctx: ContexteTerrain }) {
  const [etape, setEtape] = useState<Etape>({ nom: 'recherche' });
  const [caisse, setCaisse] = useState<Caisse | null>(null);
  const [erreurCaisse, setErreurCaisse] = useState<string | null>(null);
  const { expirer } = ctx;

  const chargerCaisse = useCallback(async () => {
    try {
      setCaisse(await terrain<Caisse>('/encaissements'));
      setErreurCaisse(null);
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 401) expirer();
      else setErreurCaisse(texteErreurTerrain(e));
    }
  }, [expirer]);

  useEffect(() => {
    void chargerCaisse();
  }, [chargerCaisse]);

  if (etape.nom === 'saisie') {
    return (
      <Saisie
        abonne={etape.abonne}
        onRetour={() => setEtape({ nom: 'recherche' })}
        onContinuer={(montant, devise, mode, objet, mois) => setEtape({ nom: 'confirmation', abonne: etape.abonne, montant, devise, mode, objet, mois })}
        onMobile={(montant) => setEtape({ nom: 'mobile', abonne: etape.abonne, montant })}
      />
    );
  }

  if (etape.nom === 'mobile') {
    return (
      <div className="app-page">
        <button className="app-retour" onClick={() => setEtape({ nom: 'saisie', abonne: etape.abonne })}>
          <IconeApp nom="retour" />
          {etape.abonne.nom}
        </button>
        <section className="app-carte">
          <FairePayer
            abonne={etape.abonne}
            montant={etape.montant}
            onFini={() => void chargerCaisse()}
            onFermer={() => {
              setEtape({ nom: 'recherche' });
              void chargerCaisse();
            }}
          />
        </section>
      </div>
    );
  }

  if (etape.nom === 'confirmation') {
    return (
      <Confirmation
        ctx={ctx}
        {...etape}
        onModifier={() => setEtape({ nom: 'saisie', abonne: etape.abonne })}
        onFait={(paiement) => {
          setEtape({ nom: 'fait', abonne: etape.abonne, paiement });
          void chargerCaisse();
        }}
        onVerifier={() => {
          setEtape({ nom: 'recherche' });
          void chargerCaisse();
        }}
      />
    );
  }

  if (etape.nom === 'fait') {
    const { paiement, abonne } = etape;
    const cash = paiement.mode === 'CASH';
    return (
      <div className="app-page app-page--centre">
        <div className="app-resultat app-resultat--ok" role="status">
          <span className="app-resultat__icone">
            <IconeApp nom="verifie" taille={40} />
          </span>
          <h1>{cash ? 'Encaissé' : 'Virement noté'}</h1>
          <p className="app-resultat__solde">{formaterPrix(paiement.montant)}</p>
          <p>
            {abonne.nom} · {abonne.code}
          </p>
          <p className="discret">
            {cash
              ? 'Le crédit est ajouté et l’abonné reçoit son reçu par SMS.'
              : 'Le superviseur le confirmera après avoir vu le virement sur le relevé.'}
          </p>
          <p className="tr-reference">Référence {paiement.reference}</p>
        </div>
        <button className="bouton bouton--principal bouton--grand" onClick={() => setEtape({ nom: 'recherche' })}>
          Encaisser un autre abonné
        </button>
      </div>
    );
  }

  return (
    <Recherche
      ctx={ctx}
      caisse={caisse}
      erreurCaisse={erreurCaisse}
      onChoisir={(abonne) => setEtape({ nom: 'saisie', abonne })}
    />
  );
}

// --- étape 1 : retrouver l'abonné ------------------------------------------------

function Recherche({
  ctx,
  caisse,
  erreurCaisse,
  onChoisir,
}: {
  ctx: ContexteTerrain;
  caisse: Caisse | null;
  erreurCaisse: string | null;
  onChoisir: (abonne: AbonneTrouve) => void;
}) {
  const [q, setQ] = useState('');
  const [resultats, setResultats] = useState<AbonneTrouve[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const { expirer } = ctx;

  useEffect(() => {
    const terme = q.trim();
    if (terme.length < 2) {
      setResultats(null);
      setErreur(null);
      return;
    }
    let actif = true;
    // On attend la fin de la frappe avant d'interroger le serveur.
    const minuterie = window.setTimeout(() => {
      setOccupe(true);
      terrain<AbonneTrouve[]>(`/abonnes?${new URLSearchParams({ q: terme })}`)
        .then((r) => {
          if (!actif) return;
          setResultats(r);
          setErreur(null);
        })
        .catch((e) => {
          if (!actif) return;
          if (e instanceof ErreurApi && e.statut === 401) return expirer();
          setErreur(texteErreurTerrain(e));
        })
        .finally(() => actif && setOccupe(false));
    }, 350);
    return () => {
      actif = false;
      window.clearTimeout(minuterie);
    };
  }, [q, expirer]);

  return (
    <div className="app-page">
      <h1 className="app-page__titre">Encaisser</h1>

      <div className="champ tr-recherche">
        <label htmlFor="tr-q">Numéro, nom ou téléphone de l’abonné</label>
        <div className="tr-recherche__champ">
          <IconeApp nom="rechercher" taille={22} />
          <input
            id="tr-q"
            type="search"
            inputMode="search"
            autoComplete="off"
            placeholder="MN-0012, Marie, 0812…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      {erreur ? (
        <p className="app-erreur" role="alert">
          {erreur}
        </p>
      ) : null}

      {occupe && !resultats ? <p className="app-vide">Recherche…</p> : null}

      {resultats && resultats.length === 0 ? (
        <p className="app-vide">Aucun abonné trouvé. Vérifiez le numéro ou essayez le nom.</p>
      ) : null}

      {resultats && resultats.length > 0 ? (
        <ul className="tr-liste" aria-label="Abonnés trouvés">
          {resultats.map((a) => (
            <li key={a.code}>
              <button className="tr-abonne" onClick={() => onChoisir(a)}>
                <PhotoAbonne nom={a.nom} photo={a.photo} />
                <span className="tr-abonne__texte">
                  <strong>{a.nom}</strong>
                  <span>
                    {a.code} · {avenueLisible(a.avenue)}, n° {a.parcelle}
                  </span>
                  <span>{a.commune.nom}</span>
                </span>
                <span className="tr-abonne__credit">
                  {a.aPayer ? (
                    <>
                      <span className="app-a-payer">{formaterPrix(a.aPayer)}</span>
                      <small>à payer</small>
                    </>
                  ) : (
                    <>
                      {formaterPrix(a.credit)}
                      <small>crédit</small>
                    </>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <section className="app-carte tr-caisse" aria-label="Ma caisse du jour">
        <div className="app-carte__tete">
          <h2 className="app-titre">Ma caisse du jour</h2>
        </div>
        {erreurCaisse ? <p className="app-erreur">{erreurCaisse}</p> : null}
        {caisse ? (
          <>
            <dl className="tr-caisse__chiffres">
              <div>
                <dt>Espèces à remettre</dt>
                <dd>{formaterPrix(caisse.especes)}</dd>
              </div>
              <div>
                <dt>Virements à rapprocher</dt>
                <dd>{formaterPrix(caisse.virements)}</dd>
              </div>
            </dl>
            {caisse.elements.length === 0 ? (
              <p className="app-vide">Rien d’encaissé aujourd’hui.</p>
            ) : (
              <ul className="app-liste">
                {caisse.elements.map((l) => (
                  <li key={l.id} className="tr-ligne">
                    <span className="tr-ligne__texte">
                      <strong>{l.menage.nom}</strong>
                      <span>
                        {l.menage.code} · {MODES[l.mode] ?? l.mode} · {heureCourte(l.creeLe)}
                      </span>
                    </span>
                    <span className="tr-ligne__montant">
                      {formaterPrix(l.montant)}
                      {l.statut !== 'RECU' ? <Etat statut={l.statut} libelle={STATUT_PAIEMENT[l.statut] ?? l.statut} /> : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : !erreurCaisse ? (
          <Chargeur><SqueletteListe n={3} /></Chargeur>
        ) : null}
      </section>
    </div>
  );
}

// --- étape 2 : montant, mode, objet ------------------------------------------------

function useTarifs() {
  const [passage, setPassage] = useState(0);
  useEffect(() => {
    appeler<Record<string, string>>('/reglages/publics', { jeton: null })
      .then((r) => setPassage(Number.parseInt(r.prix_par_passage ?? '', 10) || 0))
      .catch(() => undefined);
  }, []);
  // Sans les prix du serveur, on propose des montants ronds courants.
  return (passage > 0 ? [1, 2, 3, 5].map((n) => passage * n) : [1000, 2000, 5000, 10000]).filter(
    (m) => m >= MONTANT_MIN && m <= MONTANT_MAX,
  );
}

function Saisie({
  abonne,
  onRetour,
  onContinuer,
  onMobile,
}: {
  abonne: AbonneTrouve;
  onRetour: () => void;
  onContinuer: (montant: number, devise: DeviseTerrain, mode: ModeSaisi, objet: Objet, mois: string | null) => void;
  onMobile: (montant: number) => void;
}) {
  const presets = useTarifs();
  const devises = useDevises();
  const [code, setCode] = useState('CDF');
  const devise = devises.find((d) => d.code === code) ?? FRANC;
  const [montant, setMontant] = useState<number | null>(null);
  const [autre, setAutre] = useState('');
  const [mode, setMode] = useState<ModeSaisi | 'MOBILE'>('CASH');
  const [objet, setObjet] = useState<Objet>(abonne.formule === 'MENSUELLE' ? 'ABONNEMENT' : 'RECHARGE_CREDIT');
  const [mois, setMois] = useState(moisCourant());

  // Les montants rapides sont en francs ; dans une autre devise, on tape le montant reçu.
  const choisi = autre ? Number(autre.replace(',', '.')) : devise.code === 'CDF' ? montant : null;
  const enFrancs = choisi !== null ? Math.round(choisi * devise.taux) : null;
  const valide = choisi !== null && Number.isFinite(choisi) && choisi > 0 && enFrancs !== null && enFrancs >= MONTANT_MIN && enFrancs <= MONTANT_MAX;

  return (
    <div className="app-page">
      <button className="app-retour" onClick={onRetour}>
        <IconeApp nom="retour" />
        Autre abonné
      </button>

      <section className="app-carte tr-abonne-fiche">
        <div className="tr-abonne-fiche__tete">
          <PhotoAbonne nom={abonne.nom} photo={abonne.photo} taille={64} />
          <h1 className="app-titre">{abonne.nom}</h1>
        </div>
        <p className="tr-abonne-fiche__ligne">
          {abonne.code} · {avenueLisible(abonne.avenue)}, n° {abonne.parcelle} · {abonne.commune.nom}
        </p>
        <p className="tr-abonne-fiche__credit">
          Crédit actuel <strong>{formaterPrix(abonne.credit)}</strong>
        </p>
        {abonne.aPayer ? (
          <p className="app-info">
            Passages en plus faits et pas encore payés : <strong>{formaterPrix(abonne.aPayer)}</strong>. Ce que vous encaissez les paie d’abord.
          </p>
        ) : null}
        {abonne.statut === 'SUSPENDU' ? (
          <p className="app-info">Ce compte est suspendu. Vous pouvez encaisser, mais prévenez le superviseur.</p>
        ) : null}
      </section>

      <form
        className="app-carte app-formulaire"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valide || choisi === null) return;
          if (mode === 'MOBILE') onMobile(choisi);
          else onContinuer(choisi, devise, mode, objet, objet === 'ABONNEMENT' ? mois : null);
        }}
      >
        <fieldset className="app-choix">
          <legend>Montant reçu</legend>
          {devises.length > 1 && mode !== 'MOBILE' ? (
            <div className="app-segment" role="group" aria-label="Devise reçue">
              {devises.map((d) => (
                <button
                  type="button"
                  key={d.code}
                  className={`app-segment__option${code === d.code ? ' app-segment__option--actif' : ''}`}
                  aria-pressed={code === d.code}
                  onClick={() => {
                    setCode(d.code);
                    setAutre('');
                    setMontant(null);
                  }}
                >
                  {d.code === 'CDF' ? 'Francs' : `${d.code} (${d.symbole})`}
                </button>
              ))}
            </div>
          ) : null}
          {devise.code === 'CDF' ? (
          <div className="app-montants">
            {presets.map((m) => (
              <button
                type="button"
                key={m}
                className={`app-montant${!autre && montant === m ? ' app-montant--actif' : ''}`}
                onClick={() => {
                  setMontant(m);
                  setAutre('');
                }}
              >
                {formaterPrix(m)}
              </button>
            ))}
          </div>
          ) : null}
          <div className="champ">
            <label htmlFor="tr-autre">{devise.code === 'CDF' ? 'Autre montant (FC)' : `Montant reçu (${devise.symbole})`}</label>
            <input
              id="tr-autre"
              inputMode={devise.decimales > 0 ? 'decimal' : 'numeric'}
              placeholder="0"
              value={autre}
              onChange={(e) => setAutre(e.target.value.replace(devise.decimales > 0 ? /[^\d.,]/g : /\D/g, ''))}
            />
            <span className="champ__aide">
              {devise.code !== 'CDF' && enFrancs
                ? `Soit ${formaterPrix(enFrancs)} de crédit (1 ${devise.code} = ${formaterPrix(devise.taux)}).`
                : `Entre ${formaterPrix(MONTANT_MIN)} et ${formaterPrix(MONTANT_MAX)}.`}
            </span>
          </div>
        </fieldset>

        <fieldset className="app-choix">
          <legend>Comment l’abonné a payé</legend>
          <div className="app-segment" role="group">
            {(['CASH', 'VIREMENT', 'MOBILE'] as const).map((m) => (
              <button
                type="button"
                key={m}
                className={`app-segment__option${mode === m ? ' app-segment__option--actif' : ''}`}
                aria-pressed={mode === m}
                onClick={() => {
                  setMode(m);
                  // Mobile Money : en francs, sur la demande que l'abonné confirme.
                  if (m === 'MOBILE' && code !== 'CDF') {
                    setCode('CDF');
                    setAutre('');
                  }
                }}
              >
                {m === 'MOBILE' ? 'Mobile Money' : MODES[m]}
              </button>
            ))}
          </div>
          <p className="champ__aide">
            {mode === 'CASH'
              ? 'Le crédit est ajouté tout de suite.'
              : mode === 'VIREMENT'
                ? 'Le crédit sera ajouté quand le superviseur aura vu le virement sur le relevé.'
                : 'Une demande part sur le téléphone de l’abonné : il confirme avec son code secret. Le montant paie d’abord ses passages faits, le reste va sur son crédit.'}
          </p>
        </fieldset>

        {mode === 'MOBILE' ? null : (
        <fieldset className="app-choix">
          <legend>Pour quoi ?</legend>
          {(['RECHARGE_CREDIT', 'PASSAGE', 'ABONNEMENT'] as Objet[]).map((o) => (
            <label key={o} className={`app-option${objet === o ? ' app-option--active' : ''}`}>
              <input type="radio" name="objet" value={o} checked={objet === o} onChange={() => setObjet(o)} />
              <span className="app-option__texte">
                <strong>{OBJETS[o]}</strong>
              </span>
            </label>
          ))}
          {objet === 'ABONNEMENT' ? (
            <div className="champ">
              <label htmlFor="tr-mois">Mois d’abonnement payé</label>
              <select id="tr-mois" value={mois} onChange={(e) => setMois(e.target.value)}>
                {listeMois().map((m) => (
                  <option key={m} value={m}>
                    {moisFr(m)}{m === moisCourant() ? ' (ce mois-ci)' : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </fieldset>
        )}

        <button className="bouton bouton--principal bouton--grand" disabled={!valide}>
          {valide && choisi !== null ? `${mode === 'MOBILE' ? 'Envoyer la demande' : 'Continuer'} · ${formaterPrix(choisi)}` : 'Continuer'}
        </button>
      </form>
    </div>
  );
}

// --- étape 3 : vérifier avant d'enregistrer -----------------------------------

function Confirmation({
  ctx,
  abonne,
  montant,
  devise,
  mode,
  objet,
  mois,
  onModifier,
  onFait,
  onVerifier,
}: {
  ctx: ContexteTerrain;
  abonne: AbonneTrouve;
  montant: number;
  devise: DeviseTerrain;
  mode: ModeSaisi;
  objet: Objet;
  mois: string | null;
  onModifier: () => void;
  onFait: (paiement: EncaissementFait) => void;
  onVerifier: () => void;
}) {
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [incertain, setIncertain] = useState(false);

  async function enregistrer() {
    if (occupe) return;
    setOccupe(true);
    setErreur(null);
    try {
      const paiement = await appelerPersonnel<EncaissementFait>('/encaissements', {
        corps: { menageCode: abonne.code, montant, devise: devise.code, mode, objet, moisCouvert: mois },
      });
      onFait(paiement);
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 401) return ctx.expirer();
      // Une coupure peut survenir après que le serveur a enregistré : on ne laisse
      // pas recommencer à l'aveugle, sous peine d'encaisser deux fois.
      if (e instanceof ErreurApi && e.statut === HORS_RESEAU) setIncertain(true);
      setErreur(texteErreurTerrain(e));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="app-page">
      <button className="app-retour" onClick={onModifier} disabled={occupe}>
        <IconeApp nom="retour" />
        Modifier
      </button>
      <h1 className="app-page__titre">Vérifiez avant d’enregistrer</h1>

      <section className="app-carte">
        <dl className="app-recap">
          <div>
            <dt>Abonné</dt>
            <dd>
              {abonne.nom}
              <br />
              {abonne.code}
            </dd>
          </div>
          <div>
            <dt>Paiement</dt>
            <dd>{MODES[mode]}</dd>
          </div>
          <div>
            <dt>Pour</dt>
            <dd>{objetPaiement(objet, mois)}</dd>
          </div>
          <div className="app-recap__fin">
            <dt>Montant</dt>
            <dd>{enDevise(montant, devise)}</dd>
          </div>
        </dl>
      </section>

      {erreur ? (
        <p className="app-erreur" role="alert">
          {erreur}
          {incertain ? ' L’encaissement a peut-être été enregistré : regardez « Ma caisse du jour » avant de recommencer.' : ''}
        </p>
      ) : null}

      {incertain ? (
        <button className="bouton bouton--principal bouton--grand" onClick={onVerifier}>
          Voir ma caisse du jour
        </button>
      ) : (
        <button className="bouton bouton--principal bouton--grand" onClick={() => void enregistrer()} disabled={occupe}>
          {occupe ? 'Enregistrement…' : `Enregistrer ${devise.code === 'CDF' ? formaterPrix(montant) : `${montant.toLocaleString('fr-FR')} ${devise.symbole}`}`}
        </button>
      )}
    </div>
  );
}
