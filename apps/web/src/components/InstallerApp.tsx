'use client';

import { useEffect, useState } from 'react';

/**
 * Installer l'application sur le téléphone (ou l'ordinateur) : une icône sur l'écran d'accueil,
 * qui s'ouvre en plein écran comme une application. Rien à télécharger dans un magasin d'applications.
 * - Android / Chrome / Edge : le bouton ouvre la fenêtre d'installation du navigateur ;
 * - iPhone / iPad : le bouton n'existe pas chez Apple, on explique les deux gestes dans Safari ;
 * - déjà installée : on le dit, sans bouton.
 */
interface EvenementInstallation extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
declare global {
  interface Window {
    __benimeInstallation?: EvenementInstallation | null;
  }
}


const TEXTES = {
  fr: {
    titre: 'Installer l’application',
    aide: 'Gardez {0} sur l’écran d’accueil de votre téléphone : elle s’ouvre en un geste, même avec une connexion faible. Rien à télécharger sur un magasin d’applications.',
    bouton: 'Installer sur ce téléphone',
    installee: '{0} est installée sur cet appareil.',
    iphone: 'Sur iPhone ou iPad, dans Safari : touchez le bouton Partager (le carré avec une flèche), puis « Sur l’écran d’accueil ».',
    iphoneAutre: 'Sur iPhone ou iPad, ouvrez cette page dans Safari, puis touchez Partager et « Sur l’écran d’accueil ».',
    autre: 'Ouvrez cette page dans Chrome sur votre téléphone, puis dans le menu ⋮ choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
    merci: 'C’est fait : retrouvez {0} sur votre écran d’accueil.',
  },
  en: {
    titre: 'Install the app',
    aide: 'Keep {0} on your phone’s home screen: it opens in one tap, even with a weak connection. Nothing to download from an app store.',
    bouton: 'Install on this phone',
    installee: '{0} is installed on this device.',
    iphone: 'On iPhone or iPad, in Safari: tap the Share button (the square with an arrow), then “Add to Home Screen”.',
    iphoneAutre: 'On iPhone or iPad, open this page in Safari, then tap Share and “Add to Home Screen”.',
    autre: 'Open this page in Chrome on your phone, then in the ⋮ menu choose “Install app” or “Add to Home screen”.',
    merci: 'Done: find {0} on your home screen.',
  },
};

type Etat = 'installee' | 'bouton' | 'iphone' | 'iphoneAutre' | 'autre';

function etatActuel(): Etat {
  const autonome = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (autonome) return 'installee';
  if (window.__benimeInstallation) return 'bouton';
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
  if (apple) return /CriOS|FxiOS|EdgiOS/.test(ua) ? 'iphoneAutre' : 'iphone';
  return 'autre';
}

export function InstallerApp({ langue = 'fr', nomApp, classe = '', masquerSiInstallee = false }: { langue?: 'fr' | 'en'; nomApp: string; classe?: string; masquerSiInstallee?: boolean }) {
  const t = TEXTES[langue];
  const [etat, setEtat] = useState<Etat | null>(null);
  const [fait, setFait] = useState(false);

  useEffect(() => {
    // Le service worker rend l'application installable (et utilisable hors réseau).
    navigator.serviceWorker?.register('/sw.js').catch(() => {});
    const maj = () => setEtat(etatActuel());
    maj();
    window.addEventListener('benime-installation', maj);
    return () => window.removeEventListener('benime-installation', maj);
  }, []);

  if (!etat || (etat === 'installee' && masquerSiInstallee)) return null;
  const nom = (s: string) => s.replace('{0}', nomApp);

  async function installer() {
    const invitation = window.__benimeInstallation;
    if (!invitation) return;
    await invitation.prompt();
    const choix = await invitation.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
    window.__benimeInstallation = null;
    if (choix.outcome === 'accepted') setFait(true);
    setEtat(etatActuel());
  }

  return (
    <section className={`installer-app ${classe}`} aria-labelledby="installer-app-titre">
      <span className="installer-app__icone" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" width={44} height={44} />
      </span>
      <div className="installer-app__texte">
        <h2 id="installer-app-titre">{t.titre}</h2>
        {fait ? (
          <p role="status">{nom(t.merci)}</p>
        ) : etat === 'installee' ? (
          <p>{nom(t.installee)}</p>
        ) : (
          <>
            <p>{nom(t.aide)}</p>
            {etat === 'bouton' ? (
              <button type="button" className="installer-app__bouton" onClick={() => void installer()}>
                {t.bouton}
              </button>
            ) : (
              <p className="installer-app__geste">{t[etat]}</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
