'use client';

import Image from 'next/image';
import { BandeauIncarnation } from '@/components/aide/BandeauIncarnation';
import { estIncarne, revenirAMonCompte, type Incarnation } from '@/lib/incarnation';
import { Chargeur, Squelette, SqueletteListe } from '@/components/Squelette';
import { useCallback, useEffect, useState } from 'react';
import { BASE_ABONNE } from '@/lib/assistant/base-abonne';
import { CLE_VISITE, VISITE_ABONNE } from '@/lib/assistant/visites';
import { Assistant } from '../aide/Assistant';
import { useVisite, VisiteGuidee } from '../aide/VisiteGuidee';
import { appeler, ErreurApi, garderJeton, lireJeton, type Menage } from '@/lib/espace-api';
import { lien, type Locale } from '@/lib/i18n';
import { imageOptimisee } from '@/lib/images';
import { remplir } from './utilitaires';
import { Connexion } from './Connexion';
import type { Contexte, DonneesPubliques, TextesEspace, Vue } from './contexte';
import { IconeApp, type NomIconeApp } from './IconesApp';
import { BoutonMenuApp, CadreApp } from '@/components/menu/CadreApp';
import { Inscription } from './Inscription';
import { VueAccueil } from './VueAccueil';
import { VueCredit } from './VueCredit';
import { VueMessages } from './VueMessages';
import { VuePassages } from './VuePassages';
import { VueProfil } from './VueProfil';

type Etat =
  | { nom: 'chargement' }
  | { nom: 'connexion'; message?: string }
  | { nom: 'inscription' }
  | { nom: 'connecte'; menage: Menage };

const VUES: Vue[] = ['accueil', 'passages', 'credit', 'messages', 'profil'];
const ONGLETS: Array<{ vue: Exclude<Vue, 'profil'>; icone: NomIconeApp }> = [
  { vue: 'accueil', icone: 'accueil' },
  { vue: 'passages', icone: 'passages' },
  { vue: 'credit', icone: 'credit' },
  { vue: 'messages', icone: 'messages' },
];

function vueDepuisHash(): Vue {
  const hash = window.location.hash.replace('#', '') as Vue;
  return VUES.includes(hash) ? hash : 'accueil';
}

export function EspaceApp({
  locale,
  t,
  donnees,
}: {
  locale: Locale;
  t: TextesEspace;
  donnees: DonneesPubliques;
}) {
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' });
  const visite = useVisite(CLE_VISITE.abonne, etat.nom === 'connecte');
  const [vue, setVue] = useState<Vue>('accueil');
  const [horsLigne, setHorsLigne] = useState(false);

  // Application installable : le service worker garde l'enveloppe en mémoire.
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const maj = () => setHorsLigne(!navigator.onLine);
    maj();
    window.addEventListener('online', maj);
    window.addEventListener('offline', maj);
    return () => {
      window.removeEventListener('online', maj);
      window.removeEventListener('offline', maj);
    };
  }, []);

  // La vue suit le « # » de l'adresse : le bouton retour du téléphone fonctionne.
  useEffect(() => {
    setVue(vueDepuisHash());
    const suivre = () => setVue(vueDepuisHash());
    window.addEventListener('hashchange', suivre);
    return () => window.removeEventListener('hashchange', suivre);
  }, []);

  const aller = useCallback((v: Vue) => {
    window.location.hash = v;
    window.scrollTo({ top: 0 });
  }, []);

  const [incarnation, setIncarnation] = useState<Incarnation | null>(null);
  const deconnecter = useCallback((message?: string) => {
    if (estIncarne()) return revenirAMonCompte(locale === 'en' ? 'en' : 'fr');
    garderJeton(null);
    setEtat({ nom: 'connexion', message });
  }, [locale]);

  const ouvrirSession = useCallback(async () => {
    if (!lireJeton()) return setEtat({ nom: 'connexion' });
    try {
      const moi = await appeler<{ type: string; menage?: Menage; incarnation?: Incarnation | null }>('/moi');
      setIncarnation(moi.incarnation ?? null);
      if (moi.type === 'MENAGE' && moi.menage) setEtat({ nom: 'connecte', menage: moi.menage });
      else if (moi.type === 'VISITEUR') setEtat({ nom: 'inscription' });
      else deconnecter();
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 401) deconnecter();
      else setEtat({ nom: 'connexion', message: t.erreurReseau });
    }
  }, [deconnecter, t.erreurReseau]);

  useEffect(() => {
    void ouvrirSession();
  }, [ouvrirSession]);

  if (etat.nom === 'chargement') {
    return (
      <div className="app-plein" style={{ padding: 20, display: 'grid', gap: 20, alignContent: 'start' }}>
        <Chargeur libelle={t.chargement}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Image src="/logo-benime-mark.png" alt="" width={44} height={44} priority />
            <Squelette hauteur={20} largeur={160} />
          </div>
          <Squelette hauteur={150} rayon={20} />
          <SqueletteListe n={3} />
        </Chargeur>
      </div>
    );
  }

  if (etat.nom === 'connexion') {
    return (
      <Connexion
        locale={locale}
        t={t}
        message={etat.message}
        onConnecte={(jeton, nouveau) => {
          garderJeton(jeton);
          if (nouveau) setEtat({ nom: 'inscription' });
          else void ouvrirSession();
        }}
      />
    );
  }

  if (etat.nom === 'inscription') {
    return (
      <Inscription
        locale={locale}
        t={t}
        communes={donnees.communes}
        prix={donnees.prix}
        onCree={(menage) => {
          setEtat({ nom: 'connecte', menage });
          aller('accueil');
        }}
        onAnnuler={() => deconnecter()}
      />
    );
  }

  const ctx: Contexte = {
    locale,
    t,
    menage: etat.menage,
    majMenage: (menage) => setEtat({ nom: 'connecte', menage }),
    aller,
    expirer: () => deconnecter(t.sessionExpiree),
    prix: donnees.prix,
    telService: donnees.telService,
    lancerVisite: visite.lancer,
  };
  const langue = locale === 'en' ? 'en' : 'fr';

  const initiale = etat.menage.nom.trim().charAt(0).toUpperCase() || '·';
  // eslint-disable-next-line @next/next/no-img-element
  const photo = etat.menage.photo ? <img src={imageOptimisee(etat.menage.photo, 96, 96)} alt="" width={42} height={42} /> : undefined;

  return (
    <>
    <BandeauIncarnation incarnation={incarnation} nom={etat.menage.nom} langue={langue} />
    <CadreApp
      produit="My BENIME"
      sousTitre={t.profil.cadre.sousTitre}
      accueilSite={lien(locale, 'accueil')}
      groupe={t.profil.cadre.groupe}
      entrees={ONGLETS.map(({ vue: v, icone }) => ({ id: v, libelle: t.onglets[v], icone, visite: `onglet-${v}` }))}
      courante={vue}
      aller={(v) => aller(v as Vue)}
      moi={{ nom: etat.menage.nom, detail: remplir(t.profil.abonne, { code: etat.menage.code }), initiale, photo, actif: vue === 'profil', onClick: () => aller('profil') }}
      langues={{
        actuelle: langue,
        changer: (l) => window.location.assign(window.location.pathname.replace(/^\/(fr|en)(?=\/|$)/, `/${l}`) + window.location.hash),
      }}
      onSortie={() => deconnecter()}
      textes={t.profil.cadre}
      cleMemoire="benime_menu_espace"
    >
    <div className="app">
      <header className="app-barre">
        <BoutonMenuApp libelle={t.profil.cadre.menu} />
        <Image src="/logo-benime-mark.png" alt="" width={34} height={34} />
        <span className="app-barre__titre">My BENIME</span>
        <button className="app-moi" data-visite="profil" onClick={() => aller('profil')} aria-current={vue === 'profil' ? 'page' : undefined}>
          <span className="app-avatar" aria-hidden="true">
            {photo ?? initiale}
          </span>
          <span className="app-moi__libelle">{t.profil.monProfil}</span>
        </button>
      </header>

      {horsLigne ? (
        <p className="app-horsligne" role="status">
          {t.horsLigne}
        </p>
      ) : null}

      <main className="app-corps">
        {vue === 'accueil' ? <VueAccueil ctx={ctx} /> : null}
        {vue === 'passages' ? <VuePassages ctx={ctx} /> : null}
        {vue === 'credit' ? <VueCredit ctx={ctx} /> : null}
        {vue === 'messages' ? <VueMessages ctx={ctx} /> : null}
        {vue === 'profil' ? <VueProfil ctx={ctx} onSortie={() => deconnecter()} /> : null}
      </main>

      <nav className="app-onglets" aria-label="Menu">
        {ONGLETS.map(({ vue: v, icone }) => (
          <button
            key={v}
            data-visite={`onglet-${v}`}
            className={`app-onglet${vue === v ? ' app-onglet--actif' : ''}`}
            onClick={() => aller(v)}
            aria-current={vue === v ? 'page' : undefined}
          >
            <IconeApp nom={icone} />
            <span>{t.onglets[v]}</span>
          </button>
        ))}
      </nav>
      <Assistant
        variante="app"
        langue={langue}
        fiches={BASE_ABONNE[langue]}
        titre={langue === 'en' ? 'BENIME assistant' : 'Assistant BENIME'}
        accueil={langue === 'en' ? 'Hello! I can help you use your account. Ask a question or pick a topic.' : 'Bonjour ! Je vous aide à utiliser votre espace. Posez une question ou choisissez un sujet.'}
        suggestions={['recharger', 'demander', 'suivre', 'recus', 'aide']}
        onAction={(cible) => {
          if (cible === 'visite') return visite.lancer();
          if (cible.startsWith('vue:')) aller(cible.slice(4) as Vue);
        }}
      />
      <VisiteGuidee etapes={VISITE_ABONNE[langue]} ouverte={visite.ouverte} onFermer={visite.fermer} langue={langue} />
    </div>
    </CadreApp>
    </>
  );
}
