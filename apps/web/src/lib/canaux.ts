'use client';

import { useEffect, useState } from 'react';
import { API_BASE } from './api';

export type Canal = 'SMS' | 'WHATSAPP' | 'PUSH';
export type CanauxActifs = Record<'abonnes' | 'equipes', Canal[]>;

/**
 * Les canaux que la direction a ouverts pour chaque public (Réglages › Messages) : les écrans
 * n'affichent que ceux-là. En attendant la réponse (ou sans réseau), rien n'est caché à tort :
 * `null` veut dire « pas encore su ».
 */
export function useCanaux(): CanauxActifs | null {
  const [canaux, setCanaux] = useState<CanauxActifs | null>(null);
  useEffect(() => {
    let actif = true;
    fetch(`${API_BASE}/canaux`)
      .then((r) => (r.ok ? r.json() : null))
      .then((corps: { data?: CanauxActifs } | null) => {
        if (actif && corps?.data) setCanaux(corps.data);
      })
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, []);
  return canaux;
}

/** Ce canal est-il proposé aux abonnés ? Tant qu'on ne sait pas, on le montre. */
export const canalOuvert = (canaux: CanauxActifs | null, canal: Canal, cible: 'abonnes' | 'equipes' = 'abonnes') => !canaux || canaux[cible].includes(canal);
