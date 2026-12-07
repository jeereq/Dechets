'use client';

import { useEffect, useState } from 'react';
import { getTarifs, type TarifPublic } from '@/lib/api';
import type { DeviseGestion } from '@/lib/gestion-api';
import { ChampMontant, lireNombre } from './ChampMontant';
import { ChoixCartes } from './ChampsFormulaire';
import { langueGestion, localeDates, trad, tradf } from '@/lib/i18n-gestion';

export const JOURS_COURTS = [trad('Lun'), trad('Mar'), trad('Mer'), trad('Jeu'), trad('Ven'), trad('Sam'), trad('Dim')];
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
  const texte = tradf('{0} évacuation{1} par semaine', nb, nb > 1 ? 's' : '');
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
  const montant = (t: TarifPublic) => `${t.montant.toLocaleString(localeDates()).replace(/ | /g, ' ')} ${t.devise === 'CDF' ? 'FC' : t.devise}`;

  return (
    <>
      <ChoixCartes
        legende={trad('Formule')}
        valeur={s.formule}
        colonnes={2}
        onChange={(f) => maj({ formule: f, tarifId: '', prix: '', jours: f === 'MENSUELLE' ? s.jours : [] })}
        options={[
          { id: 'MENSUELLE', titre: trad('Mensuelle'), detail: trad('Un prix par mois, des jours de passage fixes') },
          { id: 'PAR_PASSAGE', titre: trad('Par passage'), detail: trad('Chaque évacuation est payée sur le crédit') },
        ]}
      />

      {s.formule === 'MENSUELLE' ? (
        <div className="gs-modale__deux">
          <label>
            {trad('Nombre d’évacuations par semaine')}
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
                  {x} {x > 1 ? trad('évacuations') : trad('évacuation')}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="gs-jours gs-jours--abonne">
            <legend>{trad('Jours de passage')}{' '}{n ? <span className="gs-discret">({s.jours.length}/{n})</span> : null}</legend>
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
          {trad('Type d’abonné')}
          <select
            className="gs-champ"
            value={s.tarifId}
            onChange={(e) => {
              const t = grille.find((x) => x.id === e.target.value);
              maj(t ? { tarifId: t.id, prix: String(t.montant).replace('.', ','), prixDevise: t.devise } : { tarifId: '' });
            }}
          >
            <option value="">{trad('Choisir…')}</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {langueGestion() === 'en' && t.nomEn ? t.nomEn : t.nomFr} · {montant(t)}
              </option>
            ))}
          </select>
          <span className="gs-discret">{trad('Un type manque (Bureau…) ? Ajoutez-le dans Réglages › Tarifs.')}</span>
        </label>
        <ChampMontant
          libelle={s.formule === 'MENSUELLE' ? trad('Prix à payer par mois') : trad('Prix à payer par passage')}
          montant={s.prix}
          devise={s.prixDevise}
          devises={devises}
          onMontant={(v) => maj({ prix: v })}
          onDevise={(v) => maj({ prixDevise: v })}
          aide={type ? tradf('Prix de la grille : {0}. Modifiable s’il est négocié.', montant(type)) : trad('Prérempli par le type d’abonné.')}
        />
      </div>
    </>
  );
}

/** Message d'erreur local si les jours ne correspondent pas au nombre d'évacuations. */
export function erreurAbonnement(s: SaisieAbonnement): string | null {
  if (s.formule !== 'MENSUELLE' || s.jours.length === 0) return null;
  const n = Number(s.evacuations || 0);
  return s.jours.length !== n ? tradf('Choisissez {0} jour{1} de passage ({2} choisi{3}).', n, n > 1 ? 's' : '', s.jours.length, s.jours.length > 1 ? 's' : '') : null;
}
