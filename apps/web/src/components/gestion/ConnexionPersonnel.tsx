'use client';

import { ConnexionFlux } from '@/components/auth/ConnexionFlux';
import { textesPersonnel, type TextesAuth } from '@/components/auth/textes';
import { texteErreurGestion } from '@/lib/gestion-api';
import type { Locale } from '@/lib/i18n';

/** Connexion de l'équipe : mot de passe par défaut, code SMS en secours. Même session pour le back-office et le terrain. */
export function ConnexionPersonnel({
  message,
  locale,
  onConnecte,
  titre,
}: {
  message?: string | null;
  locale: Locale;
  onConnecte: (jeton: string) => void;
  /** Nom de l'espace affiché dans la zone verte (« BENIME Terrain » sur l'application de terrain). */
  titre?: string;
}) {
  const base = textesPersonnel(locale);
  const textes: TextesAuth = titre ? { ...base, vitrine: { ...base.vitrine, etiquette: titre } } : base;
  return (
    <ConnexionFlux
      textes={textes}
      locale={locale}
      espace="PERSONNEL"
      message={message}
      parDefaut="mdp"
      texteErreur={texteErreurGestion}
      onConnecte={(jeton) => onConnecte(jeton)}
    />
  );
}
