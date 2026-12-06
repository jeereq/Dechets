'use client';

import { useState } from 'react';
import { ChampMotDePasse, motDePasseValide, ReglesMotDePasse } from './champs';
import type { TextesAuth } from './textes';

/**
 * Créer ou changer son mot de passe, une fois connecté. `envoyer` fait l'appel avec le bon jeton
 * (espace abonnés ou équipe) et lève une erreur dont `texteErreur` donne le message.
 */
export function FormulaireMotDePasse({
  textes,
  defini,
  envoyer,
  texteErreur,
}: {
  textes: TextesAuth;
  defini: boolean;
  envoyer: (corps: { motDePasse: string; ancien?: string }) => Promise<void>;
  texteErreur: (e: unknown) => string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [aUnMotDePasse, setAUnMotDePasse] = useState(defini);
  const [ancien, setAncien] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const fermer = () => {
    setOuvert(false);
    setAncien('');
    setNouveau('');
    setConfirmation('');
  };

  async function enregistrer(event: React.FormEvent) {
    event.preventDefault();
    if (nouveau !== confirmation) {
      setMessage({ ok: false, texte: textes.erreurIdentiques });
      return;
    }
    setOccupe(true);
    setMessage(null);
    try {
      await envoyer({ motDePasse: nouveau, ...(aUnMotDePasse ? { ancien } : {}) });
      setAUnMotDePasse(true);
      fermer();
      setMessage({ ok: true, texte: textes.compte.ok });
    } catch (e) {
      setMessage({ ok: false, texte: texteErreur(e) });
    } finally {
      setOccupe(false);
    }
  }

  return (
    <div className="auth-compte">
      <p>{aUnMotDePasse ? textes.compte.texteDefini : textes.compte.texteAucun}</p>
      {message ? (
        <p className={message.ok ? 'app-succes' : 'app-erreur'} role={message.ok ? 'status' : 'alert'}>
          {message.texte}
        </p>
      ) : null}
      {!ouvert ? (
        <button type="button" className="bouton bouton--secondaire" onClick={() => { setOuvert(true); setMessage(null); }}>
          {aUnMotDePasse ? textes.compte.changer : textes.compte.creer}
        </button>
      ) : (
        <form className="app-formulaire" onSubmit={enregistrer}>
          {aUnMotDePasse ? (
            <ChampMotDePasse libelle={textes.compte.ancien} valeur={ancien} onChange={setAncien} textes={textes} autoFocus />
          ) : null}
          <ChampMotDePasse libelle={textes.nouveauMotDePasse} valeur={nouveau} onChange={setNouveau} textes={textes} nouveau autoFocus={!aUnMotDePasse} />
          <ChampMotDePasse libelle={textes.confirmer} valeur={confirmation} onChange={setConfirmation} textes={textes} nouveau />
          <ReglesMotDePasse valeur={nouveau} confirmation={confirmation} textes={textes} />
          <div className="auth-compte__boutons">
            <button className="bouton bouton--principal" disabled={occupe || !motDePasseValide(nouveau) || nouveau !== confirmation}>
              {occupe ? textes.compte.enregistrement : textes.compte.enregistrer}
            </button>
            <button type="button" className="bouton bouton--secondaire" onClick={fermer}>
              {textes.compte.annuler}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
