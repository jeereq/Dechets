'use client';

import { useState } from 'react';
import { g } from '@/lib/gestion-api';
import { useAction, type ContexteGestion } from './contexte';
import { RESULTAT_PASSAGE } from './libelles';

/**
 * Ce qu'un superviseur peut faire d'un passage : le noter à la place de l'équipe (à faire),
 * puis le valider ou le refuser (fait).
 */
export function ActionsPassage({ ctx, id, statut, onFini }: { ctx: ContexteGestion; id: string; statut: string; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const [ouvert, setOuvert] = useState(false);
  const [resultat, setResultat] = useState('COLLECTE');
  const [sacs, setSacs] = useState('');

  if (statut === 'A_FAIRE') {
    if (!ouvert) {
      return (
        <button className="gs-bouton" onClick={() => setOuvert(true)}>
          Marquer fait
        </button>
      );
    }
    return (
      <form
        className="gs-formulaire gs-formulaire--ligne"
        onSubmit={(e) => {
          e.preventDefault();
          void agir(() => g(`/passages/${id}/marquer`, { corps: { resultat, nbSacs: sacs ? Number(sacs) : undefined } }), 'Passage enregistré.', () => {
            setOuvert(false);
            setSacs('');
            onFini();
          });
        }}
      >
        <select className="gs-champ" value={resultat} onChange={(e) => setResultat(e.target.value)} aria-label="Résultat">
          {Object.entries(RESULTAT_PASSAGE).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <input className="gs-champ gs-champ--court" inputMode="numeric" placeholder="Sacs" aria-label="Nombre de sacs" value={sacs} onChange={(e) => setSacs(e.target.value.replace(/\D/g, ''))} />
        <button className="gs-bouton gs-bouton--plein" disabled={occupe}>OK</button>
        <button type="button" className="gs-bouton" onClick={() => setOuvert(false)}>Annuler</button>
      </form>
    );
  }
  if (statut === 'FAIT') {
    return (
      <span className="gs-actions-ligne">
        <button className="gs-bouton gs-bouton--plein" disabled={occupe} onClick={() => void agir(() => g(`/passages/${id}/valider`, { corps: {} }), 'Passage validé.', onFini)}>
          Valider
        </button>
        <button className="gs-bouton gs-bouton--danger" disabled={occupe} onClick={() => void agir(() => g(`/passages/${id}/refuser`, { corps: {} }), 'Passage refusé.', onFini)}>
          Refuser
        </button>
      </span>
    );
  }
  return null;
}
