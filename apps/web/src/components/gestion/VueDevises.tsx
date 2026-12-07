'use client';

import { useEffect, useState } from 'react';
import { g, type DeviseGestion } from '@/lib/gestion-api';
import { formaterMontant } from '@/lib/format';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { BoutonAjout, Chargement, Confirmer, Etat, ModaleFormulaire, usePageLocale } from './Petits';

const nombre = (t: string) => Number(t.replace(/\s/g, '').replace(',', '.'));
const texteTaux = (n: number) => String(n).replace('.', ',');

/** Une ligne : le taux se règle ici, la devise par défaut se choisit ici. */
function LigneDevise({
  d,
  ctx,
  occupe,
  agir,
  maj,
}: {
  d: DeviseGestion;
  ctx: ContexteGestion;
  occupe: boolean;
  agir: ReturnType<typeof useAction>['agir'];
  maj: (liste: DeviseGestion[]) => void;
}) {
  const base = d.code === 'CDF';
  const [taux, setTaux] = useState(texteTaux(d.taux));
  useEffect(() => setTaux(texteTaux(d.taux)), [d.taux]);
  const valide = Number.isFinite(nombre(taux)) && nombre(taux) > 0;
  const modifie = !base && valide && nombre(taux) !== d.taux;
  const appeler = (chemin: string, methode: string, corps: unknown, succes: string) =>
    agir(async () => maj(await g<DeviseGestion[]>(chemin, { methode, corps })), succes);

  return (
    <tr>
      <td>
        <strong>{d.code}</strong>
        <span className="gs-discret">{d.nom}</span>
      </td>
      <td>{d.symbole}</td>
      <td>
        {base ? (
          <span>1 FC (monnaie de base)</span>
        ) : (
          <label className="gs-devise__taux">
            <span>1 {d.code} =</span>
            <input
              className="gs-champ gs-champ--court"
              inputMode="decimal"
              aria-label={`Taux du ${d.nom} en francs congolais`}
              value={taux}
              onChange={(e) => setTaux(e.target.value.replace(/[^\d.,\s]/g, ''))}
            />
            <span>FC</span>
            {modifie ? (
              <button
                type="button"
                className="gs-bouton gs-bouton--plein"
                disabled={occupe}
                onClick={() => void appeler(`/devises/${d.code}`, 'PATCH', { taux: nombre(taux) }, `Taux du ${d.code} enregistré.`)}
              >
                Enregistrer
              </button>
            ) : null}
          </label>
        )}
      </td>
      <td>
        {d.parDefaut ? (
          <Etat statut="ACTIF" libelle="Par défaut" />
        ) : d.active ? (
          <button
            type="button"
            className="gs-bouton"
            disabled={occupe}
            onClick={() => void appeler(`/devises/${d.code}/defaut`, 'POST', undefined, `${d.code} est maintenant la devise du tableau de bord.`)}
          >
            Définir par défaut
          </button>
        ) : (
          <Etat statut="neutre" libelle="Désactivée" />
        )}
      </td>
      <td>
        <div className="gs-devise__actions">
        {!d.parDefaut ? (
          <button
            type="button"
            className="gs-bouton"
            disabled={occupe}
            onClick={() => void appeler(`/devises/${d.code}`, 'PATCH', { active: !d.active }, d.active ? `${d.code} désactivée.` : `${d.code} activée.`)}
          >
            {d.active ? 'Désactiver' : 'Activer'}
          </button>
        ) : null}
        {!base && !d.parDefaut ? (
          <Confirmer
            libelle="Supprimer"
            question={`Supprimer la devise ${d.code} ?`}
            occupe={occupe}
            onConfirme={() => void appeler(`/devises/${d.code}`, 'DELETE', undefined, `${d.code} supprimée.`)}
          />
        ) : null}
        </div>
      </td>
    </tr>
  );
}

/** Réglages > Devises : les montants sont stockés en francs ; la devise par défaut sert au tableau de bord. */
export function CarteDevises({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<DeviseGestion[]>('/devises', ctx);
  const [liste, setListe] = useState<DeviseGestion[] | null>(null);
  const { visibles: devisesVisibles, barre: devisesBarre } = usePageLocale(liste);
  const { occupe, agir } = useAction(ctx);
  const [nouvelle, setNouvelle] = useState({ code: '', nom: '', symbole: '', taux: '', decimales: '2' });
  const [ajout, setAjout] = useState(false);

  useEffect(() => {
    if (donnees) setListe(donnees);
  }, [donnees]);

  if (!liste) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />;
  const defaut = liste.find((d) => d.parDefaut) ?? liste[0]!;
  const exemple = 7000;
  const tauxValide = Number.isFinite(nombre(nouvelle.taux)) && nombre(nouvelle.taux) > 0;

  function ajouter() {
    void agir(
      async () => {
        setListe(
          await g<DeviseGestion[]>('/devises', {
            methode: 'POST',
            corps: { code: nouvelle.code, nom: nouvelle.nom, symbole: nouvelle.symbole, taux: nombre(nouvelle.taux), decimales: Number(nouvelle.decimales) },
          }),
        );
        setNouvelle({ code: '', nom: '', symbole: '', taux: '', decimales: '2' });
        setAjout(false);
      },
      `Devise ${nouvelle.code.toUpperCase()} ajoutée.`,
    );
  }

  return (
    <div className="gs-panneau gs-theme" id="devises">
      <header className="gs-theme__tete">
        <h2>Devises</h2>
        <p className="gs-discret">
          Tous les montants sont enregistrés en francs congolais. La devise par défaut, avec son taux, sert à afficher le tableau de bord : par exemple {formaterMontant(exemple, { ...defaut })}
          {defaut.code === 'CDF' ? '' : ` pour ${exemple.toLocaleString('fr-FR').replace(/ | /g, ' ')} FC`}.
          Pensez à mettre le taux à jour quand le cours change.
        </p>
      </header>

      <div className="gs-tableau-boite">
        <table className="gs-tableau">
          <thead>
            <tr>
              <th>Devise</th>
              <th>Symbole</th>
              <th>Taux</th>
              <th>Tableau de bord</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {devisesVisibles.map((d) => (
              <LigneDevise key={d.code} d={d} ctx={ctx} occupe={occupe} agir={agir} maj={setListe} />
            ))}
          </tbody>
        </table>
      </div>
      {devisesBarre}

      <div className="gs-theme__pied">
        <BoutonAjout onClick={() => setAjout(true)}>Ajouter une devise</BoutonAjout>
      </div>

      {ajout ? (
        <ModaleFormulaire
          titre="Ajouter une devise"
          aide="Le taux dit combien de francs congolais vaut une unité de cette devise."
          libelle="Ajouter la devise"
          occupe={occupe}
          desactive={!tauxValide || !nouvelle.code || !nouvelle.nom || !nouvelle.symbole}
          onFermer={() => setAjout(false)}
          onEnvoyer={ajouter}
        >
        <div className="gs-modale__deux">
          <label>
            Code
            <input className="gs-champ" value={nouvelle.code} onChange={(e) => setNouvelle({ ...nouvelle, code: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })} placeholder="EUR" autoFocus required minLength={3} maxLength={5} />
          </label>
          <label>
            Nom
            <input className="gs-champ" value={nouvelle.nom} onChange={(e) => setNouvelle({ ...nouvelle, nom: e.target.value })} placeholder="Euro" required minLength={2} maxLength={40} />
          </label>
          <label>
            Symbole
            <input className="gs-champ" value={nouvelle.symbole} onChange={(e) => setNouvelle({ ...nouvelle, symbole: e.target.value })} placeholder="€" required maxLength={6} />
          </label>
          <label>
            Valeur d’une unité, en francs (FC)
            <input className="gs-champ" inputMode="decimal" value={nouvelle.taux} onChange={(e) => setNouvelle({ ...nouvelle, taux: e.target.value.replace(/[^\d.,\s]/g, '') })} placeholder="3000" required />
            <span className="gs-discret">Ex. : 1 € = 3 000 FC, saisissez 3000.</span>
          </label>
          <label>
            Décimales affichées
            <select className="gs-champ" value={nouvelle.decimales} onChange={(e) => setNouvelle({ ...nouvelle, decimales: e.target.value })}>
              <option value="0">0 (ex. 12 500)</option>
              <option value="2">2 (ex. 12,50)</option>
              <option value="3">3</option>
              <option value="4">4</option>
            </select>
          </label>
        </div>
        </ModaleFormulaire>
      ) : null}
    </div>
  );
}
