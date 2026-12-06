'use client';

import { ConnexionFlux } from '@/components/auth/ConnexionFlux';
import { textesMenage } from '@/components/auth/textes';
import type { Locale } from '@/lib/i18n';
import { texteErreur, type TextesEspace } from './contexte';

/**
 * Connexion des abonnés : code SMS par défaut (un nouvel abonné crée son compte avec), ou mot de passe
 * une fois qu'il en a défini un. Le déroulé complet est dans `ConnexionFlux`.
 */
export function Connexion({
  locale,
  t,
  message,
  onConnecte,
}: {
  locale: Locale;
  t: TextesEspace;
  message?: string | null;
  onConnecte: (jeton: string, nouveau: boolean) => void;
}) {
  return (
    <ConnexionFlux
      textes={textesMenage(locale)}
      locale={locale}
      message={message}
      parDefaut="sms"
      texteErreur={(e) => texteErreur(e, t)}
      onConnecte={onConnecte}
    />
  );
}
