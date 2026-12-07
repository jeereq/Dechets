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
import { VueDemandes } from './VueDemandes';
import { SqueletteGestion } from '@/components/Squelette';
import { Barre } from './Barre';
import type { NomIconeGestion } from './IconesGestion';
import { VueCompte } from './VueCompte';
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
import { BASE_GESTION } from '@/lib/assistant/base-gestion';
import { pourPoste } from '@/lib/assistant/moteur';
import { CLE_VISITE, visiteGestion, visitePage } from '@/lib/assistant/visites';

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
    titre: 'Activité',
    entrees: [
      { page: 'tableau', libelle: 'Tableau de bord', icone: 'tableau' },
      { page: 'abonnes', libelle: 'Abonnés', icone: 'abonnes', droits: ['abonnes.voir'] },
      { page: 'demandes', libelle: 'Demandes', icone: 'demandes', droits: ['demandes.voir'] },
      { page: 'tournees', libelle: 'Tournées', icone: 'tournees', droits: ['tournees.gerer'] },
      { page: 'planning', libelle: 'Planning du jour', icone: 'planning', droits: ['planning.gerer'] },
      { page: 'paiements', libelle: 'Paiements', icone: 'paiements', droits: ['paiements.voir'] },
    ],
  },
  {
    titre: 'Site et zones',
    entrees: [
      { page: 'zones', libelle: 'Zones et contacts', icone: 'zones', droits: ['zones.voir'] },
      { page: 'realisations', libelle: 'Réalisations', icone: 'realisations', droits: ['site.gerer'] },
      { page: 'equipeSite', libelle: 'Équipe du site', icone: 'equipeSite', droits: ['site.gerer'] },
    ],
  },
  {
    titre: 'Administration',
    entrees: [
      { page: 'equipe', libelle: 'Équipe terrain', icone: 'equipe', droits: ['personnel.gerer'] },
      { page: 'parc', libelle: 'Parc et équipements', icone: 'parc', droits: ['parc.gerer'] },
      { page: 'reglages', libelle: 'Réglages', icone: 'reglages', droits: ['reglages.gerer', 'roles.gerer'] },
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
  const [etat, setEtat] = useState<Etat>({ nom: 'chargement' });
  const visite = useVisite(CLE_VISITE.gestion, etat.nom === 'connecte');
  // Guide d'une seule page (bouton « Guide de la page ») ; null : c'est la visite complète qui s'ouvre.
  const [guide, setGuide] = useState<PageGestion | null>(null);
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
  const basculerMenu = useCallback(() => {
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
    garderJetonGestion(null);
    setEtat({ nom: 'connexion', message });
  }, []);

  const ouvrir = useCallback(async () => {
    if (!lireJetonGestion()) return setEtat({ nom: 'connexion' });
    try {
      setEtat({ nom: 'connecte', agent: await g<Agent>('/moi') });
    } catch (e) {
      if (sessionExpiree(e)) deconnecter('Votre session a expiré. Reconnectez-vous.');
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

  const [filtre, setFiltre] = useState<{ valeur: string; cle: number } | undefined>(undefined);
  const aller = useCallback((p: PageGestion, valeur?: string) => {
    setFiltre(valeur ? { valeur, cle: Date.now() } : undefined);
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
    expirer: () => deconnecter('Votre session a expiré. Reconnectez-vous.'),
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
    <div className={`gs${reduite ? ' gs--reduit' : ''}`}>
      <Barre
        groupes={groupes}
        courante={courante}
        aller={aller}
        agent={agent}
        reduite={reduite}
        onBasculer={basculerMenu}
        onSortie={() => deconnecter()}
        locale={locale}
      />

      <GuideDeLaPage.Provider value={() => setGuide(courante)}>
      <main className="gs-corps">
        {annonce ? <Annonce texte={annonce.texte} ok={annonce.ok} onFermer={() => setAnnonce(null)} /> : null}
        {courante === 'tableau' ? <VueTableau ctx={ctx} /> : null}
        {courante === 'abonnes' ? <VueAbonnes ctx={ctx} /> : null}
        {courante === 'demandes' ? <VueDemandes ctx={ctx} /> : null}
        {courante === 'tournees' ? <VueTournees ctx={ctx} /> : null}
        {courante === 'planning' ? <VuePlanning ctx={ctx} /> : null}
        {courante === 'parc' ? <VueParc ctx={ctx} /> : null}
        {courante === 'paiements' ? <VuePaiements ctx={ctx} /> : null}
        {courante === 'zones' ? <VueZones ctx={ctx} /> : null}
        {courante === 'realisations' ? <VueRealisations ctx={ctx} /> : null}
        {courante === 'equipe' ? <VueEquipe ctx={ctx} /> : null}
        {courante === 'equipeSite' ? <VueEquipeSite ctx={ctx} /> : null}
        {courante === 'reglages' ? <VueReglages ctx={ctx} /> : null}
        {courante === 'compte' ? <VueCompte ctx={ctx} /> : null}
      </main>
      </GuideDeLaPage.Provider>
      <Assistant
        fiches={pourPoste(BASE_GESTION, agent.poste, agent.droits)}
        titre="Assistant BENIME"
        accueil={`Bonjour ${agent.nom.split(' ')[0]} ! Je réponds à vos questions sur le back-office. Tapez votre question ou choisissez un sujet.`}
        suggestions={agent.droits.includes('planning.gerer') ? ['presentation', 'planning', 'ajouter-abonne', 'encaisser', 'entretien'] : ['presentation', 'ajouter-abonne', 'encaisser', 'chercher-abonne']}
        onAction={agirAssistant}
      />
      <VisiteGuidee
        etapes={etapesVisite}
        ouverte={visite.ouverte || guide !== null}
        onFermer={guide ? fermerGuide : visite.fermer}
        allerA={allerVisite}
      />
    </div>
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
      <button className="gs-annonce__fermer" onClick={onFermer} aria-label="Fermer">×</button>
    </p>
  );
}
