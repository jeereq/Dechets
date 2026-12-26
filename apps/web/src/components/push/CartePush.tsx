'use client';

import { useEffect, useState } from 'react';
import { activerPush, desactiverPush, essaiPush, lireEtatPush, type Appel, type EtatPush } from '@/lib/push';

export interface TextesPush {
  titre: string;
  aide: string;
  activer: string;
  desactiver: string;
  essai: string;
  essaiEnvoye: string;
  actif: string;
  refuse: string;
  indisponible: string;
  erreur: string;
}

/**
 * « Notifications sur ce téléphone » : l'espace abonné et l'application terrain s'en servent.
 * Rien n'apparaît si la direction n'utilise pas les notifications push pour ce public.
 */
export function CartePush({ appel, textes, cible }: { appel: Appel; textes: TextesPush; cible: 'abonnes' | 'equipes' }) {
  const [etat, setEtat] = useState<EtatPush | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  useEffect(() => {
    void lireEtatPush(appel, cible)
      .then(setEtat)
      .catch(() => setEtat('indisponible'));
  }, [appel, cible]);

  if (etat === null || etat === 'coupe') return null;

  const agir = async (action: () => Promise<unknown>, ok?: string) => {
    setOccupe(true);
    setMessage(null);
    try {
      const r = await action();
      if (typeof r === 'string') setEtat(r as EtatPush);
      if (ok) setMessage({ ok: true, texte: ok });
    } catch {
      setMessage({ ok: false, texte: textes.erreur });
    } finally {
      setOccupe(false);
    }
  };

  return (
    <section className="app-carte carte-push" data-visite="notifications">
      <h2 className="app-titre">{textes.titre}</h2>
      <p className="champ__aide">{etat === 'indisponible' ? textes.indisponible : etat === 'refuse' ? textes.refuse : etat === 'actif' ? textes.actif : textes.aide}</p>
      {etat === 'inactif' ? (
        <button type="button" className="bouton bouton--principal" disabled={occupe} onClick={() => void agir(() => activerPush(appel))}>
          {textes.activer}
        </button>
      ) : null}
      {etat === 'actif' ? (
        <div className="carte-push__actions">
          <button type="button" className="bouton bouton--secondaire" disabled={occupe} onClick={() => void agir(() => essaiPush(appel), textes.essaiEnvoye)}>
            {textes.essai}
          </button>
          <button type="button" className="app-lien" disabled={occupe} onClick={() => void agir(() => desactiverPush(appel))}>
            {textes.desactiver}
          </button>
        </div>
      ) : null}
      {message ? (
        <p className={message.ok ? 'app-succes' : 'app-erreur'} role={message.ok ? 'status' : 'alert'}>
          {message.texte}
        </p>
      ) : null}
    </section>
  );
}
