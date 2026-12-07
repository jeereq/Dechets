'use client';

import { useCharge, type ContexteGestion } from './contexte';
import { trad, tradf } from '@/lib/i18n-gestion';

export interface ZoneCompte {
  slug: string;
  nom: string;
  nombre: number;
}

/**
 * Choix de la zone (commune), avec le nombre d'éléments dans chacune pour le même filtre d'état.
 * `source` : `/demandes/zones?statut=…` ou `/menages/zones?statut=…`.
 */
export function FiltreZone({ ctx, source, valeur, onChange, quoi }: { ctx: ContexteGestion; source: string; valeur: string; onChange: (slug: string) => void; quoi: string }) {
  const { donnees } = useCharge<ZoneCompte[]>(source, ctx);
  const zones = donnees ?? [];
  const total = zones.reduce((t, z) => t + z.nombre, 0);
  // La zone choisie reste dans la liste même si elle n'a plus rien.
  const liste = valeur && !zones.some((z) => z.slug === valeur) ? [...zones, { slug: valeur, nom: valeur, nombre: 0 }] : zones;
  return (
    <label className="gs-filtre-zone">
      <span>{trad('Zone')}</span>
      <select className="gs-champ" value={valeur} onChange={(e) => onChange(e.target.value)} aria-label={tradf('Zone des {0}', trad(quoi))}>
        <option value="">{trad('Toutes les zones')}{donnees ? ` (${total})` : ''}</option>
        {liste.map((z) => (
          <option key={z.slug} value={z.slug}>
            {z.nom} ({z.nombre})
          </option>
        ))}
      </select>
    </label>
  );
}
