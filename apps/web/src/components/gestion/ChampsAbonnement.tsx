'use client';

import { useEffect, useState } from 'react';
import { getTarifs, type TarifPublic } from '@/lib/api';
import type { DeviseGestion } from '@/lib/gestion-api';
import { ChampMontant, lireNombre } from './ChampMontant';
import { ChoixCartes } from './ChampsFormulaire';

export const JOURS_COURTS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
export const JOURS_LONGS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

export interface SaisieAbonnement {
  formule: 'PAR_PASSAGE' | 'MENSUELLE';
  tarifId: string;
  prix: string;
  prixDevise: string;
  evacuations: string;
  jours: number[];
}

export const abonnementVide = (formule: SaisieAbonnement['formule'] = 'MENSUELLE'): SaisieAbonnement => ({
  formule,
  tarifId: '',
  prix: '',
  prixDevise: 'CDF',
  evacuations: '2',
  jours: [],
});

/** Ce que l'API attend, à partir de la saisie. */
export function corpsAbonnement(s: SaisieAbonnement) {
  const mensuelle = s.formule === 'MENSUELLE';
  return {
    formule: s.formule,
    tarifId: s.tarifId || null,
    prix: s.prix ? lireNombre(s.prix) : null,
    prixDevise: s.prix ? s.prixDevise : null,
    evacuationsParSemaine: mensuelle && s.evacuations ? Number(s.evacuations) : null,
    joursPassage: mensuelle ? s.jours : [],
  };
}

/** « 2 évacuations par semaine : mercredi, samedi ». */
export function rythme(n: number | null, jours: number[]) {
  if (!n && jours.length === 0) return null;
  const nb = n ?? jours.length;
  const texte = `${nb} évacuation${nb > 1 ? 's' : ''} par semaine`;
  return jours.length ? `${texte} : ${jours.map((j) => JOURS_LONGS[j - 1]).join(', ')}` : texte;
}

/** Les lignes de la grille tarifaire (lues comme le site : ouvert à tout le personnel). */
export function useGrille() {
  const [tarifs, setTarifs] = useState<TarifPublic[]>([]);
  useEffect(() => {
    void getTarifs().then(setTarifs);
  }, []);
  return tarifs;
}

/**
 * Formule, puis (en mensuel) nombre d'évacuations et jours de passage, puis type d'abonné et prix à payer.
 * Choisir le type remplit le prix et sa devise depuis la grille ; on peut ensuite les ajuster.
 */
export function ChampsAbonnement({
  s,
  onChange,
  devises,
  grille,
}: {
  s: SaisieAbonnement;
  onChange: (s: SaisieAbonnement) => void;
  devises: DeviseGestion[];
  grille: TarifPublic[];
}) {
  const maj = (p: Partial<SaisieAbonnement>) => onChange({ ...s, ...p });
  const types = grille.filter((t) => t.formule === s.formule);
  const type = grille.find((t) => t.id === s.tarifId);
  const n = Number(s.evacuations || 0);
  const montant = (t: TarifPublic) => `${t.montant.toLocaleString('fr-FR').replace(/ | /g, ' ')} ${t.devise === 'CDF' ? 'FC' : t.devise}`;

  return (
    <>
      <ChoixCartes
        legende="Formule"
        valeur={s.formule}
        colonnes={2}
        onChange={(f) => maj({ formule: f, tarifId: '', prix: '', jours: f === 'MENSUELLE' ? s.jours : [] })}
        options={[
          { id: 'MENSUELLE', titre: 'Mensuelle', detail: 'Un prix par mois, des jours de passage fixes' },
          { id: 'PAR_PASSAGE', titre: 'Par passage', detail: 'Chaque évacuation est payée sur le crédit' },
        ]}
      />

      {s.formule === 'MENSUELLE' ? (
        <div className="gs-modale__deux">
          <label>
            Nombre d’évacuations par semaine
            <select
              className="gs-champ"
              value={s.evacuations}
              onChange={(e) => {
                const nb = Number(e.target.value);
                maj({ evacuations: e.target.value, jours: s.jours.slice(0, nb) });
              }}
            >
              {[1, 2, 3, 4, 5, 6, 7].map((x) => (
                <option key={x} value={x}>
                  {x} {x > 1 ? 'évacuations' : 'évacuation'}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="gs-jours gs-jours--abonne">
            <legend>Jours de passage {n ? <span className="gs-discret">({s.jours.length}/{n})</span> : null}</legend>
            {JOURS_COURTS.map((j, i) => {
              const choisi = s.jours.includes(i + 1);
              const plein = !choisi && s.jours.length >= n;
              return (
                <label key={j} className={`gs-jour${choisi ? ' gs-jour--actif' : ''}${plein ? ' gs-jour--off' : ''}`} title={JOURS_LONGS[i]}>
                  <input
                    type="checkbox"
                    checked={choisi}
                    disabled={plein}
                    onChange={(e) => maj({ jours: e.target.checked ? [...s.jours, i + 1].sort() : s.jours.filter((x) => x !== i + 1) })}
                  />
                  {j}
                </label>
              );
            })}
          </fieldset>
        </div>
      ) : null}

      <div className="gs-modale__deux">
        <label>
          Type d’abonné
          <select
            className="gs-champ"
            value={s.tarifId}
            onChange={(e) => {
              const t = grille.find((x) => x.id === e.target.value);
              maj(t ? { tarifId: t.id, prix: String(t.montant).replace('.', ','), prixDevise: t.devise } : { tarifId: '' });
            }}
          >
            <option value="">Choisir…</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nomFr} · {montant(t)}
              </option>
            ))}
          </select>
          <span className="gs-discret">Un type manque (Bureau…) ? Ajoutez-le dans Réglages › Tarifs.</span>
        </label>
        <ChampMontant
          libelle={s.formule === 'MENSUELLE' ? 'Prix à payer par mois' : 'Prix à payer par passage'}
          montant={s.prix}
          devise={s.prixDevise}
          devises={devises}
          onMontant={(v) => maj({ prix: v })}
          onDevise={(v) => maj({ prixDevise: v })}
          aide={type ? `Prix de la grille : ${montant(type)}. Modifiable s’il est négocié.` : 'Prérempli par le type d’abonné.'}
        />
      </div>
    </>
  );
}

/** Message d'erreur local si les jours ne correspondent pas au nombre d'évacuations. */
export function erreurAbonnement(s: SaisieAbonnement): string | null {
  if (s.formule !== 'MENSUELLE' || s.jours.length === 0) return null;
  const n = Number(s.evacuations || 0);
  return s.jours.length !== n ? `Choisissez ${n} jour${n > 1 ? 's' : ''} de passage (${s.jours.length} choisi${s.jours.length > 1 ? 's' : ''}).` : null;
}
