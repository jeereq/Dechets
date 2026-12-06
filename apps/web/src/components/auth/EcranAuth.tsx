import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CarteCamions } from '@/components/CarteCamions';
import { lien, type Locale } from '@/lib/i18n';
import type { TextesAuth } from './textes';

/**
 * Cadre commun des écrans de connexion : à gauche (en haut sur téléphone) une zone verte comme
 * celles du site, avec la carte animée de Lingwala et ses camions, comme les bandeaux du site ; à droite le formulaire.
 */
export function EcranAuth({
  textes,
  locale,
  titre,
  texte,
  children,
  pied,
}: {
  textes: TextesAuth;
  locale: Locale;
  titre: string;
  texte: string;
  children: ReactNode;
  pied?: ReactNode;
}) {
  const { vitrine } = textes;
  return (
    <div className="auth">
      <aside className="auth__vitrine">
        <CarteCamions voile="uniforme" centre />
        <Link href={lien(locale, 'accueil')} className="auth__marque" aria-label={textes.retourSite}>
          <Image src="/logo-benime-mark.png" alt="" width={44} height={44} priority />
          <span>
            BENIME
            <small>CONGO</small>
          </span>
        </Link>

        <div className="auth__message">
          <p className="auth__etiquette">{vitrine.etiquette}</p>
          <p className="auth__accroche">{vitrine.titre}</p>
          <p className="auth__chapeau">{vitrine.texte}</p>
        </div>

        <ul className="auth__points">
          {vitrine.points.map((p) => (
            <li key={p}>
              <span aria-hidden="true">✓</span>
              {p}
            </li>
          ))}
        </ul>
      </aside>

      <main className="auth__panneau">
        <div className="auth__carte">
          <header className="auth__entete">
            <h1>{titre}</h1>
            <p>{texte}</p>
          </header>
          {children}
          {pied}
          <Link className="app-lien app-lien--centre" href={lien(locale, 'accueil')}>
            {textes.retourSite}
          </Link>
        </div>
      </main>
    </div>
  );
}
