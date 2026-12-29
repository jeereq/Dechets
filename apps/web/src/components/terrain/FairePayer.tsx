'use client';

import { useEffect, useRef, useState } from 'react';
import { formaterPrix } from '@/lib/format';
import { terrain, texteErreurTerrain } from '@/lib/terrain-api';

const OPERATEURS = [
  ['AIRTEL_MONEY', 'Airtel Money'],
  ['ORANGE_MONEY', 'Orange Money'],
  ['M_PESA', 'M-Pesa'],
  ['AFRIMONEY', 'Afrimoney'],
] as const;
type Operateur = (typeof OPERATEURS)[number][0];

const DELAI = 3000;
const ESSAIS = 60;

/**
 * Faire payer un abonné sur place : une demande Mobile Money part sur son téléphone (ou celui d'un proche),
 * il la confirme avec son code secret. L'argent va directement à BENIME ; l'agent suit la réponse ici.
 * `demandeId` : un passage précis (montant fixé) ; sinon `montant` (qui règle d'abord les passages faits à payer).
 */
export function FairePayer({
  abonne,
  demandeId,
  montant,
  libelle,
  onFini,
  onFermer,
}: {
  abonne: { code: string; nom: string; telephone: string };
  demandeId?: string;
  montant: number;
  libelle?: string;
  onFini?: (paye: boolean) => void;
  onFermer: () => void;
}) {
  const [operateur, setOperateur] = useState<Operateur>('AIRTEL_MONEY');
  const [numero, setNumero] = useState(abonne.telephone);
  const [etat, setEtat] = useState<'choix' | 'attente' | 'paye' | 'echec' | 'sans_reponse'>('choix');
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const minuterie = useRef<number | null>(null);

  const arreter = () => {
    if (minuterie.current) window.clearTimeout(minuterie.current);
    minuterie.current = null;
  };
  useEffect(() => arreter, []);

  function suivre(reference: string, essai = 0) {
    arreter();
    minuterie.current = window.setTimeout(async () => {
      try {
        const p = await terrain<{ statut: string }>(`/paiements-mobile/${reference}`);
        if (p.statut === 'RECU') {
          setEtat('paye');
          onFini?.(true);
          return;
        }
        if (p.statut === 'ECHEC') {
          setEtat('echec');
          onFini?.(false);
          return;
        }
      } catch {
        // coupure passagère : on continue de suivre
      }
      if (essai + 1 >= ESSAIS) return setEtat('sans_reponse');
      suivre(reference, essai + 1);
    }, DELAI);
  }

  async function envoyer(event: React.FormEvent) {
    event.preventDefault();
    setOccupe(true);
    setErreur(null);
    try {
      const r = await terrain<{ reference: string }>('/paiements-mobile', {
        methode: 'POST',
        corps: {
          menageCode: abonne.code,
          mode: operateur,
          ...(numero.trim() && numero.trim() !== abonne.telephone ? { telephone: numero.trim() } : {}),
          ...(demandeId ? { demandeId } : { montant }),
        },
      });
      setEtat('attente');
      suivre(r.reference);
    } catch (e) {
      setErreur(texteErreurTerrain(e));
    } finally {
      setOccupe(false);
    }
  }

  if (etat !== 'choix') {
    const textes = {
      attente: ['Demande envoyée', `${abonne.nom} doit confirmer ${formaterPrix(montant)} sur son téléphone avec son code secret.`],
      paye: ['Paiement reçu', `${formaterPrix(montant)} payés par ${abonne.nom}. Merci !`],
      echec: ['Paiement non abouti', 'L’abonné n’a pas confirmé ou le paiement a été refusé. Rien n’a été débité.'],
      sans_reponse: ['Pas encore de réponse', 'Le paiement reste suivi : il sera pris en compte dès que l’abonné confirme.'],
    }[etat];
    return (
      <div className={`tr-faire-payer tr-faire-payer--${etat}`} role="status" aria-live="polite">
        {etat === 'attente' ? <span className="app-attente__rond" aria-hidden="true" /> : null}
        <strong>{textes[0]}</strong>
        <p>{textes[1]}</p>
        {etat === 'echec' ? (
          <button type="button" className="bouton bouton--secondaire" onClick={() => setEtat('choix')}>
            Réessayer
          </button>
        ) : null}
        <button type="button" className="app-lien" onClick={onFermer}>
          Fermer
        </button>
      </div>
    );
  }

  return (
    <form className="tr-faire-payer app-formulaire" onSubmit={envoyer}>
      <strong>{libelle ?? `Faire payer ${formaterPrix(montant)} par Mobile Money`}</strong>
      <div className="app-segment app-segment--grille" role="group" aria-label="Opérateur">
        {OPERATEURS.map(([id, nom]) => (
          <button type="button" key={id} className={`app-segment__option${operateur === id ? ' app-segment__option--actif' : ''}`} aria-pressed={operateur === id} onClick={() => setOperateur(id)}>
            {nom}
          </button>
        ))}
      </div>
      <div className="champ">
        <label htmlFor={`fp-${abonne.code}`}>Numéro qui paie</label>
        <input id={`fp-${abonne.code}`} type="tel" inputMode="tel" value={numero} onChange={(e) => setNumero(e.target.value)} />
        <span className="champ__aide">Celui de l’abonné, ou celui d’un proche qui paie pour lui.</span>
      </div>
      {erreur ? (
        <p className="app-erreur" role="alert">
          {erreur}
        </p>
      ) : null}
      <button className="bouton bouton--principal bouton--grand" disabled={occupe}>
        {occupe ? 'Envoi…' : `Envoyer la demande de ${formaterPrix(montant)}`}
      </button>
      <button type="button" className="app-lien app-lien--centre" onClick={onFermer}>
        Annuler
      </button>
    </form>
  );
}
