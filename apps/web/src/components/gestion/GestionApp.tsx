'use client';

import type { Droit } from '@benime/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  g,
  garderJetonGestion,
  lireJetonGestion,
  sessionExpiree,
  texteErreurGestion,
  type Agent,
} from '@/lib/gestion-api';
import type { Locale } from '@/lib/i18n';
import { ConnexionPersonnel } from './ConnexionPersonnel';
import { GuideDeLaPage, type ContexteGestion, type PageGestion } from './contexte';
import { VueAbonnes } from './VueAbonnes';
import { VueRapport } from './VueRapport';
import { VueDemandes } from './VueDemandes';
import { SqueletteGestion } from '@/components/Squelette';
import { Barre } from './Barre';
import { IconeGestion, type NomIconeGestion } from './IconesGestion';
import Image from 'next/image';
import { VueCompte } from './VueCompte';
import { VueNotifications } from './VueNotifications';
import { VueEquipe } from './VueEquipe';
import { VueEquipeSite } from './VueEquipeSite';
import { VuePaiements } from './VuePaiements';
import { VueParc } from './VueParc';
import { VuePlanning } from './VuePlanning';
import { VueRealisations } from './VueRealisations';
import { VueReglages } from './VueReglages';
import { VueTableau } from './VueTableau';
import { VueTournees } from './VueTournees';
import { VueZones } from './VueZones';
import { Assistant } from '../aide/Assistant';
import { useVisite, VisiteGuidee } from '../aide/VisiteGuidee';
import { BandeauIncarnation } from '../aide/BandeauIncarnation';
import { estIncarne, revenirAMonCompte } from '@/lib/incarnation';
import { ModaleEnTantQue } from './ModaleEnTantQue';
import { VueActualites } from './VueActualites';
import { BASE_GESTION } from '@/lib/assistant/base-gestion';
import { BASE_GESTION_EN } from '@/lib/assistant/base-gestion-en';
import { pourPoste } from '@/lib/assistant/moteur';
import { CLE_VISITE, visiteGestion, visitePage } from '@/lib/assistant/visites';
import { definirLangueGestion, trad, tradf } from '@/lib/i18n-gestion';

interface Entree {
  page: PageGestion;
  libelle: string;
  icone: NomIconeGestion;
  /** Il faut l'un de ces droits pour voir la page (aucun : tout le personnel du back-office). */
  droits?: Droit[];
}

/** Le menu, par thèmes ; chaque page n'apparaît qu'aux rôles qui ont le droit correspondant. */
const GROUPES: Array<{ titre: string; entrees: Entree[] }> = [
  {
    titre: trad('Activité'),
    entrees: [
      { page: 'tableau', libelle: trad('Tableau de bord'), icone: 'tableau' },
      { page: 'abonnes', libelle: trad('Abonnés'), icone: 'abonnes', droits: ['abonnes.voir'] },
      { page: 'demandes', libelle: trad('Demandes'), icone: 'demandes', droits: ['demandes.voir'] },
      { page: 'tournees', libelle: trad('Évacuations'), icone: 'tournees', droits: ['tournees.gerer'] },
      { page: 'planning', libelle: trad('Planning du jour'), icone: 'planning', droits: ['planning.gerer'] },
      { page: 'paiements', libelle: trad('Paiements'), icone: 'paiements', droits: ['paiements.voir'] },
      { page: 'rapport', libelle: trad('Rapport du mois'), icone: 'rapport', droits: ['finances.voir'] },
    ],
  },
  {
    titre: trad('Site et zones'),
    entrees: [
      { page: 'zones', libelle: trad('Zones et contacts'), icone: 'zones', droits: ['zones.voir'] },
      { page: 'actualites', libelle: trad('Actualités'), icone: 'actualites', droits: ['site.gerer', 'site.voir'] },
      { page: 'realisations', libelle: trad('Réalisations'), icone: 'realisations', droits: ['site.gerer', 'site.voir'] },
      { page: 'equipeSite', libelle: trad('Équipe dirigeante'), icone: 'equipeSite', droits: ['site.gerer', 'site.voir'] },
    ],
  },
  {
    titre: trad('Administration'),
    entrees: [
      { page: 'equipe', libelle: trad('Équipe terrain'), icone: 'equipe', droits: ['personnel.gerer', 'personnel.voir'] },
      { page: 'parc', libelle: trad('Parc et équipements'), icone: 'parc', droits: ['parc.gerer'] },
      { page: 'notifications', libelle: trad('Notifications'), icone: 'cloche', droits: ['roles.gerer'] },
      { page: 'reglages', libelle: trad('Réglages'), icone: 'reglages', droits: ['reglages.gerer', 'roles.gerer'] },
    ],
  },
];

const AUCUN_DROIT: Droit[] = [];
const permis = (e: Entree, droits: Droit[]) => !e.droits || e.droits.some((d) => droits.includes(d));

const PAGES: PageGestion[] = [...GROUPES.flatMap((gr) => gr.entrees.map((e) => e.page)), 'compte'];

const CLE_MENU = 'benime_menu_gestion';

const pageDepuisHash = (): PageGestion => {
  const h = window.location.hash.replace('#', '') as PageGestion;
  return PAGES.includes(h) ? h : 'tableau';
};

type Etat = { nom: 'chargement' } | { nom: 'connexion'; message?: string } | { nom: 'connecte'; agent: Agent };

export function GestionApp({ locale }: { locale: Locale }) {
  // Avant tout rendu : les libellés du back-office suivent la langue de l'adresse.
  definirLangueGestion(locale === 'en' ? 'en' : 'fr');
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' });
  const visite = useVisite(CLE_VISITE.gestion, etat.nom === 'connecte');
  // Guide d'une seule page (bouton « Guide de la page ») ; null : c'est la visite complète qui s'ouvre.
  const [guide, setGuide] = useState<PageGestion | null>(null);
  const [enTantQue, setEnTantQue] = useState(false);
  const fermerGuide = useCallback(() => setGuide(null), []);
  const droits = etat.nom === 'connecte' ? etat.agent.droits : AUCUN_DROIT;
  const etapesVisite = useMemo(() => {
    if (guide) return visitePage(guide);
    const permises = GROUPES.flatMap((gr) => gr.entrees)
      .filter((e) => permis(e, droits))
      .map((e) => e.page as string);
    return visiteGestion([...permises, 'compte']);
  }, [guide, droits]);
  const [page, setPage] = useState<PageGestion>('tableau');
  const [annonce, setAnnonce] = useState<{ texte: string; ok: boolean } | null>(null);
  // Menu réduit à ses icônes : choix mémorisé sur cet appareil.
  const [reduite, setReduite] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(CLE_MENU) === 'reduit';
    } catch {
      return false;
    }
  });
  // Tablette et téléphone : le menu complet s'ouvre en tiroir par-dessus la page.
  const [tiroir, setTiroir] = useState(false);
  useEffect(() => {
    if (!tiroir) return;
    const echap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTiroir(false);
    };
    window.addEventListener('keydown', echap);
    document.documentElement.classList.add('gs-sans-defilement');
    document.querySelector<HTMLElement>('#gs-menu .gs-menu__lien--actif, #gs-menu .gs-menu__lien')?.focus();
    return () => {
      window.removeEventListener('keydown', echap);
      document.documentElement.classList.remove('gs-sans-defilement');
    };
  }, [tiroir]);
  const basculerMenu = useCallback(() => {
    if (window.matchMedia('(max-width: 1100px)').matches) {
      setTiroir((t) => !t);
      return;
    }
    setReduite((r) => {
      try {
        window.localStorage.setItem(CLE_MENU, r ? 'etendu' : 'reduit');
      } catch {
        /* mode privé : on ne retient rien */
      }
      return !r;
    });
  }, []);
  const minuterie = useRef<number | null>(null);

  const annoncer = useCallback((texte: string, ok = true) => {
    setAnnonce({ texte, ok });
    if (minuterie.current) window.clearTimeout(minuterie.current);
    minuterie.current = window.setTimeout(() => setAnnonce(null), ok ? 4500 : 9000);
  }, []);

  const deconnecter = useCallback((message?: string) => {
    // Une connexion « en tant que » qui se termine ramène au compte de l'administrateur.
    if (estIncarne()) return revenirAMonCompte(locale === 'en' ? 'en' : 'fr');
    garderJetonGestion(null);
    setEtat({ nom: 'connexion', message });
  }, [locale]);

  const ouvrir = useCallback(async () => {
    if (!lireJetonGestion()) return setEtat({ nom: 'connexion' });
    try {
      setEtat({ nom: 'connecte', agent: await g<Agent>('/moi') });
    } catch (e) {
      if (sessionExpiree(e)) deconnecter(trad('Votre session a expiré. Reconnectez-vous.'));
      else setEtat({ nom: 'connexion', message: texteErreurGestion(e) });
    }
  }, [deconnecter]);

  useEffect(() => {
    void ouvrir();
    setPage(pageDepuisHash());
    const suivre = () => setPage(pageDepuisHash());
    window.addEventListener('hashchange', suivre);
    return () => window.removeEventListener('hashchange', suivre);
  }, [ouvrir]);

  // Un message de succès ne suit pas d'une page à l'autre.
  useEffect(() => setAnnonce(null), [page]);

  // Direction : nombre de modifications (parc, équipements) faites par d'autres depuis sa dernière lecture.
  const [nonLues, setNonLues] = useState(0);
  const direction = etat.nom === 'connecte' && etat.agent.droits.includes('roles.gerer');
  useEffect(() => {
    if (!direction) return;
    let fini = false;
    const lire = () =>
      void g<{ nombre: number }>('/activites/nonlues')
        .then((r) => !fini && setNonLues(r.nombre))
        .catch(() => undefined);
    lire();
    const minuterie = setInterval(lire, 60_000);
    return () => {
      fini = true;
      clearInterval(minuterie);
    };
  }, [direction, page]);

  const [filtre, setFiltre] = useState<{ valeur: string; cle: number } | undefined>(undefined);
  const aller = useCallback((p: PageGestion, valeur?: string) => {
    setFiltre(valeur ? { valeur, cle: Date.now() } : undefined);
    setTiroir(false);
    window.location.hash = p;
    window.scrollTo({ top: 0 });
  }, []);
  const allerVisite = useCallback((p: string) => aller(p as PageGestion), [aller]);

  if (etat.nom === 'chargement') {
    return <SqueletteGestion />;
  }

  if (etat.nom === 'connexion') {
    return <ConnexionPersonnel message={etat.message} locale={locale} onConnecte={(jeton) => { garderJetonGestion(jeton); void ouvrir(); }} />;
  }

  const agent = etat.agent;
  const estAdmin = agent.poste === 'ADMIN';
  const groupes = GROUPES.map((gr) => ({
    titre: gr.titre,
    entrees: gr.entrees.filter((e) => permis(e, agent.droits)),
  })).filter((gr) => gr.entrees.length > 0);
  // Une page réservée à un autre poste ramène au tableau ; « Mon compte » est ouvert à tous.
  const courante = page === 'compte' || groupes.some((gr) => gr.entrees.some((e) => e.page === page)) ? page : 'tableau';

  const ctx: ContexteGestion = {
    agent,
    aller,
    filtre,
    expirer: () => deconnecter(trad('Votre session a expiré. Reconnectez-vous.')),
    annoncer,
    peut: (droit) => agent.droits.includes(droit),
    rafraichirAgent: () => void ouvrir(),
    estAdmin,
    lancerVisite: () => {
      setGuide(null);
      visite.lancer();
    },
  };

  const agirAssistant = (cible: string) => {
    if (cible === 'visite') {
      setGuide(null);
      return visite.lancer();
    }
    const [genre, pageCible, filtreCible] = cible.split(':');
    if (genre === 'page' && pageCible) aller(pageCible as PageGestion, filtreCible);
  };

  return (
    <>
    <BandeauIncarnation incarnation={agent.incarnation} nom={agent.nom} langue={locale === 'en' ? 'en' : 'fr'} />
    <div className={`gs${reduite ? ' gs--reduit' : ''}${tiroir ? ' gs--tiroir' : ''}`}>
      {/* Téléphone : barre compacte en haut, le menu s'ouvre en tiroir. */}
      <header className="gs-haut">
        <button type="button" className="gs-haut__logo" onClick={() => aller('tableau')} aria-label={trad('Tableau de bord')}>
          <Image src="/logo-benime-mark.png" alt="" width={34} height={34} />
        </button>
        <p className="gs-haut__titre">
          {courante === 'compte' ? trad('Mon compte') : groupes.flatMap((gr) => gr.entrees).find((e) => e.page === courante)?.libelle}
        </p>
        <button
          type="button"
          className="gs-haut__menu"
          aria-expanded={tiroir}
          aria-controls="gs-menu"
          onClick={() => setTiroir(true)}
        >
          <IconeGestion nom="menu" taille={20} />
          <span>{trad('Menu')}</span>
        </button>
      </header>
      <Barre
        tiroir={tiroir}
        groupes={groupes}
        courante={courante}
        aller={aller}
        agent={agent}
        reduite={reduite}
        onBasculer={basculerMenu}
        onSortie={() => deconnecter()}
        onEnTantQue={estAdmin && !agent.incarnation ? () => setEnTantQue(true) : undefined}
        locale={locale}
        pastilles={{ notifications: nonLues }}
      />
      <button type="button" className="gs-voile" tabIndex={-1} aria-label={trad('Fermer le menu')} onClick={() => setTiroir(false)} />

      <GuideDeLaPage.Provider value={() => setGuide(courante)}>
      <main className="gs-corps">
        {annonce ? <Annonce texte={annonce.texte} ok={annonce.ok} onFermer={() => setAnnonce(null)} /> : null}
        {courante === 'tableau' ? <VueTableau ctx={ctx} /> : null}
        {courante === 'abonnes' ? <VueAbonnes ctx={ctx} /> : null}
        {courante === 'demandes' ? <VueDemandes ctx={ctx} /> : null}
        {courante === 'rapport' ? <VueRapport ctx={ctx} /> : null}
        {courante === 'tournees' ? <VueTournees ctx={ctx} /> : null}
        {courante === 'planning' ? <VuePlanning ctx={ctx} /> : null}
        {courante === 'parc' ? <VueParc ctx={ctx} /> : null}
        {courante === 'paiements' ? <VuePaiements ctx={ctx} /> : null}
        {courante === 'zones' ? <VueZones ctx={ctx} /> : null}
        {courante === 'realisations' ? <VueRealisations ctx={ctx} /> : null}
        {courante === 'actualites' ? <VueActualites ctx={ctx} /> : null}
        {courante === 'equipe' ? <VueEquipe ctx={ctx} /> : null}
        {courante === 'equipeSite' ? <VueEquipeSite ctx={ctx} /> : null}
        {courante === 'reglages' ? <VueReglages ctx={ctx} /> : null}
        {courante === 'compte' ? <VueCompte ctx={ctx} /> : null}
        {courante === 'notifications' ? <VueNotifications ctx={ctx} onLues={() => setNonLues(0)} /> : null}
      </main>
      </GuideDeLaPage.Provider>
      <Assistant
        fiches={pourPoste(locale === 'en' ? BASE_GESTION_EN : BASE_GESTION, agent.poste, agent.droits)}
        langue={locale === 'en' ? 'en' : 'fr'}
        titre={trad('Assistant BENIME')}
        accueil={tradf('Bonjour {0} ! Je réponds à vos questions sur le back-office. Tapez votre question ou choisissez un sujet.', agent.nom.split(' ')[0])}
        suggestions={agent.droits.includes('planning.gerer') ? ['presentation', 'planning', 'ajouter-abonne', 'encaisser', 'entretien'] : ['presentation', 'ajouter-abonne', 'encaisser', 'chercher-abonne']}
        onAction={agirAssistant}
      />
      <VisiteGuidee
        etapes={etapesVisite}
        ouverte={visite.ouverte || guide !== null}
        onFermer={guide ? fermerGuide : visite.fermer}
        allerA={allerVisite}
        langue={locale === 'en' ? 'en' : 'fr'}
      />
      {enTantQue ? <ModaleEnTantQue ctx={ctx} onFermer={() => setEnTantQue(false)} /> : null}
    </div>
    </>
  );
}

/**
 * Le message de succès ou d'erreur. Affiché dans la couche supérieure du navigateur (popover) :
 * il reste visible au-dessus d'une fenêtre modale ouverte, où se produisent la plupart des erreurs.
 */
function Annonce({ texte, ok, onFermer }: { texte: string; ok: boolean; onFermer: () => void }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current as (HTMLParagraphElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el?.showPopover) return;
    el.setAttribute('popover', 'manual');
    // Refermer puis rouvrir le remet au-dessus d'une modale ouverte entre-temps.
    try {
      el.hidePopover?.();
    } catch {
      /* pas encore ouvert */
    }
    el.showPopover();
  }, [texte, ok]);
  return (
    <p ref={ref} className={`gs-annonce ${ok ? 'gs-annonce--ok' : 'gs-annonce--ko'}`} role={ok ? 'status' : 'alert'}>
      {texte}
      <button className="gs-annonce__fermer" onClick={onFermer} aria-label={trad('Fermer')}>×</button>
    </p>
  );
}
