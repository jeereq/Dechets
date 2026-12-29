'use client';

import { useEffect, useRef, useState } from 'react';
import { appeler, type Paiement } from '@/lib/espace-api';
import { formaterPrix } from '@/lib/format';
import { estSessionExpiree, texteErreur, type Contexte } from './contexte';
import { remplir } from './utilitaires';

export type ModeEnLigne = 'AIRTEL_MONEY' | 'ORANGE_MONEY' | 'M_PESA' | 'AFRIMONEY' | 'CARTE';
export const MODES_EN_LIGNE: ModeEnLigne[] = ['AIRTEL_MONEY', 'ORANGE_MONEY', 'M_PESA', 'AFRIMONEY', 'CARTE'];

const DELAI = 3000;
const ESSAIS = 60;

/** Choix du moyen de paiement en ligne (Mobile Money avec le numéro qui paie, ou carte). */
export function ChoixModeEnLigne({
  ctx,
  mode,
  onMode,
  numero,
  onNumero,
  nom,
}: {
  ctx: Contexte;
  mode: ModeEnLigne;
  onMode: (m: ModeEnLigne) => void;
  numero: string;
  onNumero: (n: string) => void;
  nom: string;
}) {
  const { t, menage } = ctx;
  return (
    <>
      <fieldset className="app-choix">
        <legend>{t.passages.commentPayer}</legend>
        <div className="app-modes">
          {MODES_EN_LIGNE.map((m) => (
            <label key={m} className={`app-option app-option--compacte${mode === m ? ' app-option--active' : ''}`}>
              <input type="radio" name={nom} value={m} checked={mode === m} onChange={() => onMode(m)} />
              <span className="app-option__texte">
                <strong>{t.credit.modes[m]}</strong>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {mode === 'CARTE' ? (
        <p className="app-info">{t.credit.carte}</p>
      ) : (
        <div className="champ">
          <label htmlFor={`${nom}-numero`}>{t.credit.numero}</label>
          <input id={`${nom}-numero`} type="tel" inputMode="tel" placeholder={menage.telephone} value={numero} onChange={(e) => onNumero(e.target.value)} />
          <span className="champ__aide">{t.credit.numeroAide}</span>
        </div>
      )}
    </>
  );
}

/**
 * Payer un passage précis (à l'avance ou après) : choix du moyen, puis suivi jusqu'à la réponse.
 * `reference` déjà donnée : le paiement est parti (demande « payer maintenant »), on suit seulement.
 */
export function PayerPassage({
  ctx,
  demande,
  reference,
  onFini,
  onFermer,
}: {
  ctx: Contexte;
  demande: { id: string; reference: string; cout: number };
  reference?: string;
  onFini: (paye: boolean) => void;
  onFermer: () => void;
}) {
  const { t } = ctx;
  const [etat, setEtat] = useState<'choix' | 'attente' | 'paye' | 'echec'>(reference ? 'attente' : 'choix');
  const [mode, setMode] = useState<ModeEnLigne>('AIRTEL_MONEY');
  const [numero, setNumero] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const minuterie = useRef<number | null>(null);

  const arreter = () => {
    if (minuterie.current) window.clearTimeout(minuterie.current);
    minuterie.current = null;
  };
  useEffect(() => {
    if (reference) suivre(reference);
    return arreter;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function suivre(ref: string, essai = 0) {
    arreter();
    minuterie.current = window.setTimeout(async () => {
      try {
        const p = await appeler<Paiement>(`/paiements/${ref}`);
        if (p.statut === 'RECU') {
          setEtat('paye');
          onFini(true);
          return;
        }
        if (p.statut === 'ECHEC') {
          setEtat('echec');
          onFini(false);
          return;
        }
      } catch (e) {
        if (estSessionExpiree(e)) return ctx.expirer();
      }
      // Pas de réponse après 3 minutes : on rend la main ; le paiement continue d'être suivi par le serveur.
      if (essai + 1 >= ESSAIS) return onFermer();
      suivre(ref, essai + 1);
    }, DELAI);
  }

  async function payer(event: React.FormEvent) {
    event.preventDefault();
    setOccupe(true);
    setErreur(null);
    try {
      const r = await appeler<Paiement & { etape: string; url?: string }>('/paiements', {
        corps: { objet: 'PASSAGE', demandeId: demande.id, mode, ...(mode !== 'CARTE' && numero.trim() ? { telephone: numero.trim() } : {}) },
      });
      if (r.etape === 'REDIRIGER' && r.url) {
        window.location.href = r.url;
        return;
      }
      setEtat('attente');
      suivre(r.reference);
    } catch (e) {
      if (estSessionExpiree(e)) ctx.expirer();
      else setErreur(texteErreur(e, t));
    } finally {
      setOccupe(false);
    }
  }

  if (etat === 'attente') {
    return (
      <div className="app-paiement-passage" role="status" aria-live="polite">
        <span className="app-attente__rond" aria-hidden="true" />
        <strong>{t.credit.attente}</strong>
        <p>{remplir(t.credit.attenteTexte, { montant: formaterPrix(demande.cout) })}</p>
        <button type="button" className="app-lien" onClick={onFermer}>
          {t.profil.fermer}
        </button>
      </div>
    );
  }
  if (etat === 'paye' || etat === 'echec') {
    return (
      <div className={`app-paiement-passage ${etat === 'paye' ? 'app-paiement-passage--ok' : 'app-paiement-passage--ko'}`} role="status">
        <p>{etat === 'paye' ? t.passages.passagePaye : t.passages.passageNonPaye}</p>
        <button type="button" className="app-lien" onClick={etat === 'paye' ? onFermer : () => setEtat('choix')}>
          {etat === 'paye' ? t.profil.fermer : t.credit.reessayer}
        </button>
      </div>
    );
  }
  return (
    <form className="app-paiement-passage app-formulaire" onSubmit={payer}>
      <strong>{remplir(t.passages.payerPassageTitre, { reference: demande.reference })}</strong>
      <ChoixModeEnLigne ctx={ctx} mode={mode} onMode={setMode} numero={numero} onNumero={setNumero} nom={`pp-${demande.id}`} />
      {erreur ? (
        <p className="app-erreur" role="alert">
          {erreur}
        </p>
      ) : null}
      <button className="bouton bouton--principal bouton--grand" disabled={occupe}>
        {occupe ? t.credit.envoi : remplir(t.credit.payer, { montant: formaterPrix(demande.cout) })}
      </button>
      <button type="button" className="app-lien app-lien--centre" onClick={onFermer}>
        {t.profil.fermer}
      </button>
    </form>
  );
}
