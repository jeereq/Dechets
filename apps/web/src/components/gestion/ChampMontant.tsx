'use client';

import { useId } from 'react';
import type { DeviseGestion } from '@/lib/gestion-api';
import { useCharge, type ContexteGestion } from './contexte';
import { localeDates, trad, tradf } from '@/lib/i18n-gestion';

/** Les devises actives de la liste du back-office (Réglages > Devises), la devise par défaut d'abord. */
export function useDevises(ctx: ContexteGestion) {
  const { donnees } = useCharge<DeviseGestion[]>('/devises', ctx);
  const actives = (donnees ?? []).filter((d) => d.active);
  return { devises: actives, parDefaut: actives.find((d) => d.parDefaut) ?? actives[0] ?? null };
}

/** Texte saisi (« 12,5 ») -> nombre. */
export const lireNombre = (saisie: string) => {
  const n = Number(saisie.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

const francs = (n: number) => `${Math.round(n).toLocaleString(localeDates()).replace(/ | /g, ' ')} FC`;

/**
 * Un montant et sa devise, choisie dans la liste des devises du back-office. Hors francs, la
 * conversion au taux du jour s'affiche dessous (les montants sont stockés en francs).
 */
export function ChampMontant({
  libelle,
  montant,
  devise,
  devises,
  onMontant,
  onDevise,
  requis,
  aide,
}: {
  libelle: string;
  montant: string;
  devise: string;
  devises: DeviseGestion[];
  onMontant: (v: string) => void;
  onDevise: (code: string) => void;
  requis?: boolean;
  aide?: string;
}) {
  const id = useId();
  const d = devises.find((x) => x.code === devise);
  const valeur = lireNombre(montant);
  return (
    <div className="gs-montant-champ">
      <label htmlFor={id}>{libelle}</label>
      <div className="gs-montant-champ__ligne">
        <input
          id={id}
          className="gs-champ"
          inputMode={d && d.decimales > 0 ? 'decimal' : 'numeric'}
          value={montant}
          onChange={(e) => onMontant(e.target.value.replace(d && d.decimales > 0 ? /[^\d.,]/g : /\D/g, ''))}
          required={requis}
          maxLength={14}
          placeholder="0"
        />
        <select className="gs-champ" value={devise} onChange={(e) => onDevise(e.target.value)} aria-label={tradf('Devise : {0}', libelle)}>
          {devises.map((x) => (
            <option key={x.code} value={x.code}>
              {x.code} ({x.symbole})
            </option>
          ))}
        </select>
      </div>
      {d && d.code !== 'CDF' && valeur > 0 ? (
        <span className="gs-discret">≈ {francs(valeur * d.taux)} {trad('au taux du jour (1')}{' '}{d.code} = {francs(d.taux)})</span>
      ) : aide ? (
        <span className="gs-discret">{aide}</span>
      ) : null}
    </div>
  );
}

/** Convertit un montant saisi dans une devise de la liste en francs (stockage). */
export function versFrancs(montant: string, devise: string, devises: DeviseGestion[]) {
  const d = devises.find((x) => x.code === devise);
  return Math.round(lireNombre(montant) * (d?.taux ?? 1));
}
