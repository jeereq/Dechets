'use client';

import { useEffect, useState } from 'react';
import { appeler } from '@/lib/espace-api';
import type { Locale } from '@/lib/i18n';
import { ChampMotDePasse, motDePasseValide, ReglesMotDePasse } from './champs';
import { EcranAuth } from './EcranAuth';
import type { TextesAuth } from './textes';

type Ecran = 'mdp' | 'smsTel' | 'smsCode' | 'oubliTel' | 'oubliCode';
type Methode = 'mdp' | 'sms';

interface ReponseCode {
  codeDeTest?: string;
}
interface ReponseSession {
  jeton: string;
  type: 'MENAGE' | 'PERSONNEL' | 'VISITEUR';
  nouveau: boolean;
}

const CLE_METHODE = 'benime_methode_connexion';
const INDICATIF = '+243'; // République démocratique du Congo

/** Garde les chiffres du numéro local : « 081 234 5678 », « 81 234 5678 » ou « +243 81… » donnent la même chose. */
function chiffresLocaux(saisie: string): string {
  let d = saisie.replace(/\D/g, '');
  if (d.startsWith('243')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 9);
}

/** « 812345678 » -> « 81 234 5678 », pendant la frappe aussi. */
const grouper = (d: string) => [d.slice(0, 2), d.slice(2, 5), d.slice(5)].filter(Boolean).join(' ');

const remplir = (texte: string, valeurs: Record<string, string>) =>
  texte.replace(/\{(\w+)\}/g, (_, cle: string) => valeurs[cle] ?? '');

function methodeMemorisee(parDefaut: Methode): Methode {
  try {
    const v = window.localStorage.getItem(CLE_METHODE);
    return v === 'mdp' || v === 'sms' ? v : parDefaut;
  } catch {
    return parDefaut;
  }
}

/**
 * Déroulé de connexion commun aux abonnés et à l'équipe :
 * mot de passe (par défaut pour l'équipe) ou code SMS, et « mot de passe oublié » par code SMS.
 * Un nouvel abonné passe par le code SMS, qui crée son compte.
 */
export function ConnexionFlux({
  textes,
  locale,
  espace,
  message,
  parDefaut,
  texteErreur,
  onConnecte,
}: {
  textes: TextesAuth;
  locale: Locale;
  /** Espace demandé à l'API ; absent pour les abonnés (qui peuvent aussi être du personnel). */
  espace?: 'MENAGE' | 'PERSONNEL';
  message?: string | null;
  parDefaut: Methode;
  texteErreur: (e: unknown) => string;
  onConnecte: (jeton: string, nouveau: boolean) => void;
}) {
  const [ecran, setEcran] = useState<Ecran>(() => (methodeMemorisee(parDefaut) === 'mdp' ? 'mdp' : 'smsTel'));
  const [local, setLocal] = useState('');
  const telephone = `${INDICATIF}${local}`;
  const [motDePasse, setMotDePasse] = useState('');
  const [nouveauMdp, setNouveauMdp] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [codeTest, setCodeTest] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(message ?? null);
  const [info, setInfo] = useState<string | null>(null);
  const [attente, setAttente] = useState(0);

  // Délai avant de pouvoir redemander un code.
  useEffect(() => {
    if (attente <= 0) return;
    const id = window.setTimeout(() => setAttente((n) => n - 1), 1000);
    return () => window.clearTimeout(id);
  }, [attente]);

  const aller = (e: Ecran) => {
    setEcran(e);
    setErreur(null);
    setInfo(null);
    setCode('');
  };

  const choisirMethode = (m: Methode) => {
    try {
      window.localStorage.setItem(CLE_METHODE, m);
    } catch {
      /* mode privé : on ne retient rien */
    }
    aller(m === 'mdp' ? 'mdp' : 'smsTel');
  };

  async function agir(travail: () => Promise<void>) {
    if (local.length !== 9) {
      setErreur(textes.numeroInvalide);
      return;
    }
    setOccupe(true);
    setErreur(null);
    try {
      await travail();
    } catch (e) {
      setErreur(texteErreur(e));
    } finally {
      setOccupe(false);
    }
  }

  const seConnecter = (event: React.FormEvent) => {
    event.preventDefault();
    void agir(async () => {
      const r = await appeler<ReponseSession>('/auth/connexion', { corps: { telephone, motDePasse, espace }, jeton: null });
      onConnecte(r.jeton, false);
    });
  };

  const envoyerCode = (pour: 'sms' | 'oubli') => (event?: React.FormEvent) => {
    event?.preventDefault();
    void agir(async () => {
      const chemin = pour === 'sms' ? '/auth/code' : '/auth/mot-de-passe/oublie';
      const r = await appeler<ReponseCode>(chemin, { corps: { telephone }, jeton: null });
      setCodeTest(r.codeDeTest ?? null);
      setCode('');
      setAttente(30);
      setEcran(pour === 'sms' ? 'smsCode' : 'oubliCode');
    });
  };

  const verifier = (event: React.FormEvent) => {
    event.preventDefault();
    void agir(async () => {
      const r = await appeler<ReponseSession>('/auth/verifier', { corps: { telephone, code, espace }, jeton: null });
      onConnecte(r.jeton, r.nouveau || r.type === 'VISITEUR');
    });
  };

  const reinitialiser = (event: React.FormEvent) => {
    event.preventDefault();
    if (nouveauMdp !== confirmation) {
      setErreur(textes.erreurIdentiques);
      return;
    }
    void agir(async () => {
      await appeler('/auth/mot-de-passe/reinitialiser', { corps: { telephone, code, motDePasse: nouveauMdp }, jeton: null });
      // Le mot de passe vient d'être prouvé par le code : on ouvre directement la session.
      try {
        const r = await appeler<ReponseSession>('/auth/connexion', { corps: { telephone, motDePasse: nouveauMdp, espace }, jeton: null });
        onConnecte(r.jeton, false);
      } catch {
        setMotDePasse('');
        setNouveauMdp('');
        setConfirmation('');
        setEcran('mdp');
        setInfo(textes.reinitialise);
      }
    });
  };

  const t = textes.ecrans[ecran];
  const texte = remplir(t.texte, { telephone: `${INDICATIF} ${grouper(local)}` });
  const surCode = ecran === 'smsCode' || ecran === 'oubliCode';

  const alertes = (
    <>
      {info ? <p className="app-succes" role="status">{info}</p> : null}
      {codeTest && surCode ? <p className="app-info">{remplir(textes.codeTest, { code: codeTest })}</p> : null}
      {erreur ? <p className="app-erreur" role="alert">{erreur}</p> : null}
    </>
  );

  const champTelephone = (
    <div className="champ">
      <label htmlFor="auth-tel">{textes.telephone}</label>
      <div className="champ__tel">
        <span className="champ__indicatif" aria-hidden="true">{INDICATIF}</span>
        <input
          id="auth-tel"
          type="tel"
          inputMode="tel"
          autoComplete="username"
          placeholder={textes.exemple}
          value={grouper(local)}
          onChange={(e) => setLocal(chiffresLocaux(e.target.value))}
          required
          pattern="[0-9 ]{11}"
          title={textes.numeroInvalide}
          aria-label={`${textes.telephone} (${INDICATIF})`}
          autoFocus={!surCode}
        />
      </div>
    </div>
  );

  const champCode = (
    <div className="champ">
      <label htmlFor="auth-code">{textes.code}</label>
      <input
        id="auth-code"
        className="app-code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        required
        autoFocus
      />
    </div>
  );

  const renvoyer = (pour: 'sms' | 'oubli') => (
    <div className="app-liens">
      <button type="button" className="app-lien" onClick={() => aller(pour === 'sms' ? 'smsTel' : 'oubliTel')}>
        {textes.liens.changerNumero}
      </button>
      <button type="button" className="app-lien" disabled={occupe || attente > 0} onClick={() => envoyerCode(pour)()}>
        {textes.liens.renvoyer}
        {attente > 0 ? ` (${attente})` : ''}
      </button>
    </div>
  );

  return (
    <EcranAuth textes={textes} locale={locale} titre={t.titre} texte={texte}>
      {ecran === 'mdp' || ecran === 'smsTel' ? (
        <div className="auth__onglets" role="tablist" aria-label={textes.onglets.nom}>
          <button type="button" role="tab" aria-selected={ecran === 'mdp'} onClick={() => choisirMethode('mdp')}>
            {textes.onglets.motDePasse}
          </button>
          <button type="button" role="tab" aria-selected={ecran === 'smsTel'} onClick={() => choisirMethode('sms')}>
            {textes.onglets.sms}
          </button>
        </div>
      ) : null}

      {ecran === 'mdp' ? (
        <form className="app-formulaire" onSubmit={seConnecter}>
          {champTelephone}
          <ChampMotDePasse libelle={textes.motDePasse} valeur={motDePasse} onChange={setMotDePasse} textes={textes} />
          {alertes}
          <button className="bouton bouton--principal bouton--grand" disabled={occupe}>
            {occupe ? textes.actions.connexion : textes.actions.seConnecter}
          </button>
          <button type="button" className="app-lien app-lien--centre" onClick={() => aller('oubliTel')}>
            {textes.liens.oublie}
          </button>
          <p className="auth__aide">{textes.liens.premiereVisite}</p>
        </form>
      ) : null}

      {ecran === 'smsTel' ? (
        <form className="app-formulaire" onSubmit={envoyerCode('sms')}>
          {champTelephone}
          {alertes}
          <button className="bouton bouton--principal bouton--grand" disabled={occupe}>
            {occupe ? textes.actions.envoi : textes.actions.recevoirCode}
          </button>
        </form>
      ) : null}

      {ecran === 'smsCode' ? (
        <form className="app-formulaire" onSubmit={verifier}>
          {champCode}
          {alertes}
          <button className="bouton bouton--principal bouton--grand" disabled={occupe || code.length !== 6}>
            {occupe ? textes.actions.verification : textes.actions.valider}
          </button>
          {renvoyer('sms')}
        </form>
      ) : null}

      {ecran === 'oubliTel' ? (
        <form className="app-formulaire" onSubmit={envoyerCode('oubli')}>
          {champTelephone}
          {alertes}
          <button className="bouton bouton--principal bouton--grand" disabled={occupe}>
            {occupe ? textes.actions.envoi : textes.actions.recevoirCode}
          </button>
          <button type="button" className="app-lien app-lien--centre" onClick={() => aller('mdp')}>
            {textes.liens.retourConnexion}
          </button>
        </form>
      ) : null}

      {ecran === 'oubliCode' ? (
        <form className="app-formulaire" onSubmit={reinitialiser}>
          {champCode}
          <ChampMotDePasse libelle={textes.nouveauMotDePasse} valeur={nouveauMdp} onChange={setNouveauMdp} textes={textes} nouveau />
          <ChampMotDePasse libelle={textes.confirmer} valeur={confirmation} onChange={setConfirmation} textes={textes} nouveau />
          <ReglesMotDePasse valeur={nouveauMdp} confirmation={confirmation} textes={textes} />
          {alertes}
          <button
            className="bouton bouton--principal bouton--grand"
            disabled={occupe || code.length !== 6 || !motDePasseValide(nouveauMdp) || nouveauMdp !== confirmation}
          >
            {occupe ? textes.actions.enregistrement : textes.actions.changerMotDePasse}
          </button>
          {renvoyer('oubli')}
        </form>
      ) : null}
    </EcranAuth>
  );
}
