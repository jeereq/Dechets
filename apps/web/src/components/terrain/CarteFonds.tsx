'use client';

import { useCallback, useEffect, useState } from 'react';
import { formaterPrix } from '@/lib/format';
import { appelerPersonnel, texteErreurTerrain, type CategorieFonds, type DemandeFonds } from '@/lib/terrain-api';

const CATEGORIES: Record<CategorieFonds, string> = {
  CARBURANT: 'Carburant',
  REPARATION: 'Réparation',
  MATERIEL: 'Achat de matériel',
  AVANCE_SALAIRE: 'Avance sur salaire',
  PRIME: 'Prime',
  TRANSPORT: 'Transport',
  AUTRE: 'Autre',
};

/** Où en est la demande, en mots simples pour l'agent. */
function etat(d: DemandeFonds): { texte: string; ton: 'ok' | 'attente' | 'ko' } {
  if (d.statut === 'PAYEE') return { texte: d.modePaiement === 'ESPECES' ? 'Payée (espèces)' : 'Envoyée (Mobile Money)', ton: 'ok' };
  if (d.statut === 'REFUSEE') return { texte: 'Refusée', ton: 'ko' };
  if (d.statut === 'ANNULEE') return { texte: 'Annulée', ton: 'ko' };
  if (d.statut === 'ACCORDEE') return { texte: d.versement?.statut === 'ECHEC' ? 'Accordée, à repayer' : 'Accordée, en cours', ton: 'attente' };
  return { texte: 'En attente', ton: 'attente' };
}

const dateCourte = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

/**
 * Demandes de fonds : l'agent demande de l'argent pour le travail (carburant, réparation, matériel…)
 * ou une avance ; la direction accorde et paie (espèces ou Mobile Money), ou refuse avec un motif.
 */
export function CarteFonds() {
  const [demandes, setDemandes] = useState<DemandeFonds[] | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [categorie, setCategorie] = useState<CategorieFonds>('CARBURANT');
  const [montant, setMontant] = useState('');
  const [devise, setDevise] = useState<'CDF' | 'USD'>('CDF');
  const [motif, setMotif] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const charger = useCallback(async () => {
    try {
      setDemandes((await appelerPersonnel<{ elements: DemandeFonds[] }>('/terrain/fonds')).elements);
    } catch {
      setDemandes([]);
    }
  }, []);
  useEffect(() => {
    void charger();
  }, [charger]);

  const valeur = Number(montant.replace(/\s/g, '').replace(',', '.'));
  const valide = valeur > 0 && (devise === 'USD' || Number.isInteger(valeur)) && motif.trim().length >= 3;

  async function envoyer(event: React.FormEvent) {
    event.preventDefault();
    if (!valide) return;
    setOccupe(true);
    setMessage(null);
    try {
      const r = await appelerPersonnel<{ reference: string }>('/terrain/fonds', { methode: 'POST', corps: { categorie, montant: valeur, devise, motif: motif.trim() } });
      setMessage({ ok: true, texte: `Demande ${r.reference} envoyée. Vous serez prévenu de la réponse.` });
      setOuvert(false);
      setMontant('');
      setMotif('');
      void charger();
    } catch (e) {
      setMessage({ ok: false, texte: texteErreurTerrain(e) });
    } finally {
      setOccupe(false);
    }
  }

  async function annuler(id: string) {
    setOccupe(true);
    try {
      await appelerPersonnel(`/terrain/fonds/${id}/annuler`, { methode: 'POST', corps: {} });
      void charger();
    } catch (e) {
      setMessage({ ok: false, texte: texteErreurTerrain(e) });
    } finally {
      setOccupe(false);
    }
  }

  return (
    <section className="app-carte tr-fonds">
      <h2 className="app-titre">Mes demandes de fonds</h2>
      <p className="discret">Carburant, réparation, matériel, avance… La direction répond et paie en espèces ou sur votre Mobile Money.</p>

      {message ? (
        <p className={message.ok ? 'app-succes' : 'app-erreur'} role={message.ok ? 'status' : 'alert'}>
          {message.texte}
        </p>
      ) : null}

      {ouvert ? (
        <form className="app-formulaire" onSubmit={envoyer}>
          <div className="champ">
            <label htmlFor="fd-categorie">Pour quoi ?</label>
            <select id="fd-categorie" value={categorie} onChange={(e) => setCategorie(e.target.value as CategorieFonds)}>
              {Object.entries(CATEGORIES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="tr-fonds__montant">
            <div className="champ">
              <label htmlFor="fd-montant">Montant</label>
              <input id="fd-montant" inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value.replace(/[^\d.,\s]/g, ''))} placeholder="0" required />
            </div>
            <div className="champ">
              <label htmlFor="fd-devise">Devise</label>
              <select id="fd-devise" value={devise} onChange={(e) => setDevise(e.target.value as 'CDF' | 'USD')}>
                <option value="CDF">FC</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>
          <div className="champ">
            <label htmlFor="fd-motif">Expliquez en quelques mots</label>
            <textarea id="fd-motif" rows={3} maxLength={300} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. plein du tricycle pour la tournée de Lingwala" required />
          </div>
          <button className="bouton bouton--principal bouton--grand" disabled={occupe || !valide}>
            {occupe ? 'Envoi…' : 'Envoyer la demande'}
          </button>
          <button type="button" className="app-lien app-lien--centre" onClick={() => setOuvert(false)}>
            Annuler
          </button>
        </form>
      ) : (
        <button
          className="bouton bouton--secondaire bouton--grand"
          onClick={() => {
            setMessage(null);
            setOuvert(true);
          }}
        >
          Demander des fonds
        </button>
      )}

      {demandes && demandes.length > 0 ? (
        <ul className="app-liste">
          {demandes.slice(0, 10).map((d) => {
            const e = etat(d);
            return (
              <li key={d.id} className="app-demande">
                <div className="app-ligne">
                  <span className="app-ligne__texte">
                    <strong>{formaterPrix(d.montant, d.devise)}</strong>
                    <span>
                      {d.origine === 'GESTION' ? 'Décidé par la direction' : CATEGORIES[d.categorie]} · {dateCourte(d.creeLe)}
                    </span>
                    <span>{d.motif}</span>
                    {d.reponse ? <span className="tr-fonds__reponse">Réponse : {d.reponse}</span> : null}
                  </span>
                  <span className={`etat etat--${e.ton}`}>{e.texte}</span>
                </div>
                {d.statut === 'DEMANDEE' ? (
                  <button className="app-lien" disabled={occupe} onClick={() => void annuler(d.id)}>
                    Retirer ma demande
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
