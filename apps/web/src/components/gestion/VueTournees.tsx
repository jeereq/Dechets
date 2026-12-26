'use client';

import { imageOptimisee } from '@/lib/images';
import { useNatures } from './VueNatures';
import { useEffect, useState } from 'react';
import { IconeGestion } from './IconesGestion';
import {
  g,
  type CommuneGestion,
  type EquipeGestion,
  type PassageGestion,
  type TourneeDuJour,
} from '@/lib/gestion-api';
import { ActionsPassage } from './ActionsPassage';
import { DetailTournee } from './DetailTournee';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, JOURS, POSTES, RESULTAT_PASSAGE, STATUT_PASSAGE, STATUT_VEHICULE } from './libelles';
import { AjoutPassages } from './AjoutPassages';
import { BoutonDetail, cliquable, Lignes, SectionDetail, Tiroir } from './Fiche';
import { ChoixSecteur, RattacherSecteur } from './SecteurEquipe';
import { BoutonAjout, Chargement, Chiffres, EnTete, Etat, ModaleFormulaire, Onglets, Personne, Vide, usePageLocale, Confirmer } from './Petits';
import { trad, tradf } from '@/lib/i18n-gestion';

const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Filtre envoyé par le planning : « passages:AAAA-MM-JJ:idEquipe » (ses passages) ou « tournee:… » (le détail). */
const lireFiltre = (valeur?: string) => {
  const m = valeur?.match(/^(passages|tournee):(\d{4}-\d{2}-\d{2}):(.*)$/);
  return m ? { date: m[2]!, equipeId: m[3]!, detail: m[1] === 'tournee' } : null;
};

export function VueTournees({ ctx }: { ctx: ContexteGestion }) {
  const [onglet, setOnglet] = useState<'passages' | 'equipes'>('passages');
  const [depart, setDepart] = useState(() => lireFiltre(ctx.filtre?.valeur));
  useEffect(() => {
    const f = lireFiltre(ctx.filtre?.valeur);
    if (f) {
      setDepart(f);
      setOnglet('passages');
    }
  }, [ctx.filtre]);
  return (
    <>
      <EnTete titre={trad('Évacuations')} aide={trad('Préparez la journée, suivez les passages et validez ce que les équipes ont fait.')} />
      <Onglets
        etiquette={trad('Sections des évacuations')}
        actif={onglet}
        onChange={setOnglet}
        onglets={[
          { id: 'passages', libelle: trad('Évacuations du jour') },
          { id: 'equipes', libelle: trad('Équipes') },
        ]}
      />
      {onglet === 'passages' ? (
        <Passages
          key={`${depart?.date}-${depart?.equipeId}-${ctx.filtre?.cle ?? 0}`}
          ctx={ctx}
          dateInitiale={depart?.date}
          equipeInitiale={depart?.detail ? undefined : depart?.equipeId}
          detailInitial={depart?.detail ? depart.equipeId : undefined}
        />
      ) : (
        <Equipes ctx={ctx} />
      )}
    </>
  );
}

const RESULTATS = Object.entries(RESULTAT_PASSAGE);
const SORTIE: Record<TourneeDuJour['sortie'], string> = { PAS_PARTIE: trad('Pas partie'), EN_ROUTE: trad('En route'), RENTREE: trad('Rentrée') };

function Passages({ ctx, dateInitiale, equipeInitiale, detailInitial }: { ctx: ContexteGestion; dateInitiale?: string; equipeInitiale?: string; detailInitial?: string }) {
  const nomsNatures = useNatures(ctx);
  const [date, setDate] = useState(dateInitiale ?? aujourdhui());
  const [detail, setDetail] = useState<string | null>(detailInitial ?? null);
  const [equipeId, setEquipeId] = useState(equipeInitiale ?? '');
  const [etat, setEtat] = useState('');
  const [resultat, setResultat] = useState('');
  const [commune, setCommune] = useState('');
  const [recherche, setRecherche] = useState('');
  const [passageVu, setPassageVu] = useState<string | null>(null);
  const [ajoutPour, setAjoutPour] = useState<{ id: string; nom: string } | 'choisir' | null>(null);
  const { donnees: equipes } = useCharge<EquipeGestion[]>('/equipes', ctx);
  const { donnees: tournees, recharger: rechargerTournees } = useCharge<TourneeDuJour[]>(`/tournees?date=${date}`, ctx);
  const { donnees, erreur, recharger: rechargerPassages } = useCharge<PassageGestion[]>(`/passages?date=${date}`, ctx);
  const recharger = () => {
    rechargerPassages();
    rechargerTournees();
  };
  const { occupe, agir } = useAction(ctx);

  const q = recherche.trim().toLowerCase();
  const filtres = (donnees ?? []).filter(
    (p) =>
      (!equipeId || p.equipe.id === equipeId) &&
      (!etat || p.statut === etat) &&
      (!resultat || p.resultat === resultat) &&
      (!commune || p.menage.commune.slug === commune) &&
      (!q || [p.menage.nom, p.menage.code, p.menage.avenue, p.menage.quartier ?? '', p.menage.telephone].some((x) => x.toLowerCase().includes(q))),
  );
  const { visibles, barre } = usePageLocale(filtres, `${date}${equipeId}${etat}${resultat}${commune}${q}`);
  const communes = [...new Map((donnees ?? []).map((p) => [p.menage.commune.slug, p.menage.commune.nom])).entries()].sort((x, y) => x[1].localeCompare(y[1]));
  const actifs = [equipeId, etat, resultat, commune, q].filter(Boolean).length;
  const comptes = filtres.reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.statut]: (acc[p.statut] ?? 0) + 1 }), {});

  if (detail) {
    return (
      <DetailTournee
        ctx={ctx}
        date={date}
        equipeId={detail}
        onRetour={() => {
          setDetail(null);
          recharger();
        }}
      />
    );
  }

  return (
    <>
      <div className="gs-filtres gs-filtres--panneau">
        <label className="gs-etiquette">
          {trad('Jour')}
          <input className="gs-champ" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <button
          className="gs-bouton gs-bouton--plein gs-filtres__fin"
          disabled={occupe}
          onClick={() => void agir(() => g<{ crees: number }>('/passages/generer', { corps: { date } }), trad('Évacuation préparée.'), recharger)}
        >
          {trad('Préparer l’évacuation de ce jour')}
        </button>
        <button type="button" className="gs-bouton" onClick={() => setAjoutPour('choisir')}>
          {trad('Ajouter des abonnés')}
        </button>
        <button type="button" className="gs-lien-fleche" onClick={() => ctx.aller('planning', date)}>
          {trad('Planning de ce jour')}
          <IconeGestion nom="droite" taille={16} />
        </button>
      </div>

      {tournees && tournees.length > 0 ? (
        <ul className="gt-tournees">
          {tournees.map((t) => {
            const faits = t.passages.faits + t.passages.valides + t.passages.refuses;
            const pc = t.passages.total ? Math.round((faits / t.passages.total) * 100) : 0;
            return (
              <li key={t.equipe.id} className="gs-panneau gt-tournee">
                <div className="gt-tournee__tete">
                  <div>
                    <strong>{t.equipe.nom}</strong>
                    <span className="gs-discret">{[t.equipe.commune?.nom, t.vehicule, t.chauffeur].filter(Boolean).join(' · ') || trad('Pas de planning ce jour')}</span>
                  </div>
                  <span className={`gs-etat ${t.sortie === 'EN_ROUTE' ? 'gs-etat--attente' : t.sortie === 'RENTREE' ? 'gs-etat--ok' : 'gs-etat--neutre'}`}>{SORTIE[t.sortie]}</span>
                </div>
                <span className="gt-barre" aria-hidden="true"><span style={{ width: `${pc}%` }} /></span>
                <p className="gs-discret">
                  {t.passages.total
                    ? tradf('{0}/{1} passages · {2} à valider · {3} sac(s)', faits, t.passages.total, t.passages.faits, t.sacs)
                    : trad('Aucun passage préparé')}
                </p>
                <div className="gs-actions-ligne">
                  <button type="button" className="gs-bouton gs-bouton--plein" onClick={() => setDetail(t.equipe.id)}>{trad('Voir le détail')}</button>
                  <button type="button" className="gs-bouton" onClick={() => setAjoutPour({ id: t.equipe.id, nom: t.equipe.nom })}>{trad('Ajouter des abonnés')}</button>
                  {t.passages.total ? (
                    <button type="button" className="gs-bouton" onClick={() => setEquipeId(t.equipe.id)}>{trad('Ses passages')}</button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="gs-filtres gs-filtres--panneau gt-filtres-passages" aria-label={trad('Filtrer les passages')}>
        <label className="gs-etiquette">
          {trad('Équipe')}
          <select className="gs-champ" value={equipeId} onChange={(e) => setEquipeId(e.target.value)}>
            <option value="">{trad('Toutes')}</option>
            {(equipes ?? []).map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
          </select>
        </label>
        <label className="gs-etiquette">
          {trad('État')}
          <select className="gs-champ" value={etat} onChange={(e) => setEtat(e.target.value)}>
            <option value="">{trad('Tous')}</option>
            {Object.entries(STATUT_PASSAGE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="gs-etiquette">
          {trad('Résultat')}
          <select className="gs-champ" value={resultat} onChange={(e) => setResultat(e.target.value)}>
            <option value="">{trad('Tous')}</option>
            {RESULTATS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="gs-etiquette">
          {trad('Commune')}
          <select className="gs-champ" value={commune} onChange={(e) => setCommune(e.target.value)}>
            <option value="">{trad('Toutes')}</option>
            {communes.map(([slug, nom]) => <option key={slug} value={slug}>{nom}</option>)}
          </select>
        </label>
        <label className="gs-etiquette gt-filtres-passages__recherche">
          {trad('Recherche')}
          <input className="gs-champ" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={trad('Abonné, n°, avenue, téléphone')} />
        </label>
        {actifs ? (
          <button
            type="button"
            className="gs-bouton"
            onClick={() => {
              setEquipeId('');
              setEtat('');
              setResultat('');
              setCommune('');
              setRecherche('');
            }}
          >
            {trad('Effacer les filtres (')}{actifs})
          </button>
        ) : null}
      </div>

      {donnees ? (
        <Chiffres
          elements={[
            { libelle: actifs ? trad('Passages filtrés') : trad('Passages'), valeur: filtres.length },
            { libelle: trad('À faire'), valeur: comptes.A_FAIRE ?? 0 },
            { libelle: trad('À valider'), valeur: comptes.FAIT ?? 0, ton: comptes.FAIT ? 'attention' : undefined },
            { libelle: trad('Validés'), valeur: comptes.VALIDE ?? 0, ton: comptes.VALIDE ? 'ok' : undefined },
            ...(comptes.REFUSE ? [{ libelle: trad('Refusés'), valeur: comptes.REFUSE }] : []),
          ]}
        />
      ) : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : donnees.length === 0 ? (
        <Vide icone="tournees">{trad('Aucun passage ce jour-là. Appuyez sur « Préparer l’évacuation » pour créer la liste des équipes qui travaillent ce jour.')}</Vide>
      ) : filtres.length === 0 ? (
        <Vide icone="tournees">{trad('Aucun passage ne correspond à ces filtres.')}</Vide>
      ) : (
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>{trad('Abonné')}</th>
                <th>{trad('Adresse')}</th>
                <th>{trad('Équipe')}</th>
                <th>{trad('État')}</th>
                <th>{trad('Résultat')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visibles.map((p) => (
                <tr key={p.id} className="gs-cliquable" {...cliquable(() => setPassageVu(p.id), trad('Voir le détail du passage'))}>
                  <td>
                    <Personne nom={p.menage.nom} detail={p.menage.code} />
                  </td>
                  <td>
                    {p.menage.avenue}, {p.menage.parcelle}
                    <span className="gs-discret">{[p.menage.quartier, p.menage.commune.nom].filter(Boolean).join(' · ')}</span>
                  </td>
                  <td>
                    <button type="button" className="gs-lien" onClick={() => setDetail(p.equipe.id)}>{p.equipe.nom}</button>
                  </td>
                  <td><Etat statut={p.statut} libelle={STATUT_PASSAGE[p.statut]} /></td>
                  <td>
                    {p.resultat ? RESULTAT_PASSAGE[p.resultat] : '—'}
                    {p.nbSacs != null ? <span className="gs-discret">{p.nbSacs} {trad('sac')}{p.nbSacs > 1 ? 's' : ''}</span> : null}
                      {nomsNatures(p.natures) ? <span className="gs-discret">{nomsNatures(p.natures)}</span> : null}
                      {p.poidsKg != null ? <span className="gs-discret">{tradf('{0} kg', String(p.poidsKg).replace('.', ','))}{p.tri === 'TRIES' ? ` · ${trad('triés')}` : p.tri === 'EN_VRAC' ? ` · ${trad('en vrac')}` : ''}</span> : null}
                  </td>
                  <td className="gs-droite">
                    <ActionsPassage ctx={ctx} id={p.id} statut={p.statut} nom={p.menage.nom} onFini={recharger} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {barre}
      {ajoutPour ? (
        <AjoutPassages
          ctx={ctx}
          date={date}
          equipe={ajoutPour === 'choisir' ? undefined : ajoutPour}
          equipes={equipes ?? []}
          onFermer={() => setAjoutPour(null)}
          onFini={() => {
            setAjoutPour(null);
            recharger();
          }}
        />
      ) : null}
      {(() => {
        const p = passageVu ? visibles.find((x) => x.id === passageVu) : undefined;
        if (!p) return null;
        return (
          <Tiroir
            etiquette={trad('Détail du passage')}
            titre={p.menage.nom}
            sousTitre={`${p.menage.code} · ${dateFr(p.date)}`}
            etat={<Etat statut={p.statut} libelle={STATUT_PASSAGE[p.statut]} />}
            onFermer={() => setPassageVu(null)}
            actions={
              <>
                <ActionsPassage ctx={ctx} id={p.id} statut={p.statut} nom={p.menage.nom} onFini={() => { setPassageVu(null); recharger(); }} />
                <button type="button" className="gs-bouton" onClick={() => { setPassageVu(null); setDetail(p.equipe.id); }}>
                  {tradf('Voir l’évacuation de {0}', p.equipe.nom)}
                </button>
              </>
            }
          >
            <Lignes
              lignes={[
                [trad('Téléphone'), <a key="t" href={`tel:${p.menage.telephone}`}>{p.menage.telephone}</a>],
                [trad('Adresse'), `${p.menage.avenue}, ${p.menage.parcelle}`],
                [trad('Quartier'), p.menage.quartier],
                [trad('Commune'), p.menage.commune.nom],
                [trad('Repère'), p.menage.repere],
                [trad('Équipe'), p.equipe.nom],
                [trad('Résultat noté'), p.resultat ? RESULTAT_PASSAGE[p.resultat] ?? p.resultat : trad('Pas encore')],
                [trad('Sacs'), p.nbSacs != null ? String(p.nbSacs) : null],
                [trad('Nature des déchets'), nomsNatures(p.natures) || null],
                [trad('Poids'), p.poidsKg != null ? tradf('{0} kg', String(p.poidsKg).replace('.', ',')) : null],
                [trad('Déchets'), p.tri === 'TRIES' ? trad('Triés') : p.tri === 'EN_VRAC' ? trad('En vrac') : null],
                [trad('Noté par'), p.agent?.nom ?? null],
              ]}
            />
            {p.photoAvant || p.photoApres ? (
              <div className="gs-photos-passage">
                {(['photoAvant', 'photoApres'] as const).map((cle) =>
                  p[cle] ? (
                    <figure key={cle}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <a href={p[cle]!} target="_blank" rel="noreferrer"><img src={imageOptimisee(p[cle]!, 480, 360)} alt={cle === 'photoAvant' ? trad('Photo avant') : trad('Photo après')} /></a>
                      <figcaption>{cle === 'photoAvant' ? trad('Avant') : trad('Après')}</figcaption>
                    </figure>
                  ) : null,
                )}
              </div>
            ) : null}
          </Tiroir>
        );
      })()}
    </>
  );
}

function Equipes({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<EquipeGestion[]>('/equipes', ctx);
  const [recherche, setRecherche] = useState('');
  const [filtreCommune, setFiltreCommune] = useState('');
  const [filtreJour, setFiltreJour] = useState('');
  const [filtreVehicule, setFiltreVehicule] = useState('');
  const q = recherche.trim().toLowerCase();
  const filtrees = (donnees ?? []).filter(
    (e) =>
      (!q || e.nom.toLowerCase().includes(q) || e.membres.some((m) => m.nom.toLowerCase().includes(q))) &&
      (!filtreCommune || (filtreCommune === '-' ? !e.commune : e.commune?.slug === filtreCommune)) &&
      (!filtreJour || e.jours.includes(Number(filtreJour))) &&
      (!filtreVehicule || e.vehicule === filtreVehicule),
  );
  const actifs = [q, filtreCommune, filtreJour, filtreVehicule].filter(Boolean).length;
  const communesEquipes = [...new Map((donnees ?? []).filter((e) => e.commune).map((e) => [e.commune!.slug, e.commune!.nom])).entries()].sort((x, y) => x[1].localeCompare(y[1]));
  const { visibles: equipesVisibles, barre: equipesBarre } = usePageLocale(filtrees, `${q}${filtreCommune}${filtreJour}${filtreVehicule}`);
  const { donnees: communes } = useCharge<CommuneGestion[]>('/communes', ctx);
  const { occupe, agir } = useAction(ctx);
  const [edition, setEdition] = useState<EquipeGestion | 'nouvelle' | null>(null);
  const [equipeVue, setEquipeVue] = useState<string | null>(null);

  const [nom, setNom] = useState('');
  const [vehicule, setVehicule] = useState<'CAMION' | 'TRICYCLE'>('TRICYCLE');
  const [vehiculeParcId, setVehiculeParcId] = useState('');
  const { donnees: parc } = useCharge<Array<{ id: string; nom: string; plaque: string | null; type: 'CAMION' | 'TRICYCLE'; statut: string; equipesHabituelles: Array<{ id: string; nom: string }> }>>('/equipes/vehicules', ctx);
  const [jours, setJours] = useState<number[]>([]);
  const [communeSlug, setCommuneSlug] = useState('');
  const [secteur, setSecteur] = useState<{ quartiers: string[]; avenues: string[] }>({ quartiers: [], avenues: [] });

  function ouvrir(e: EquipeGestion | 'nouvelle') {
    setEdition(e);
    if (e === 'nouvelle') {
      setNom('');
      setVehicule('TRICYCLE');
      setVehiculeParcId('');
      setJours([]);
      setCommuneSlug('');
      setSecteur({ quartiers: [], avenues: [] });
    } else {
      setNom(e.nom);
      setVehicule(e.vehicule);
      setVehiculeParcId(e.vehiculeParc?.id ?? '');
      setJours(e.jours);
      setCommuneSlug(e.commune?.slug ?? '');
      setSecteur({ quartiers: e.quartiers ?? [], avenues: e.avenues ?? [] });
    }
  }

  return (
    <>
      <div className="gs-barre-outils">
        <span className="gs-discret">
          {donnees ? (actifs ? tradf('{0} équipe{1} sur {2}', filtrees.length, filtrees.length > 1 ? 's' : '', donnees.length) : tradf('{0} équipe{1}', donnees.length, donnees.length > 1 ? 's' : '')) : ''}
        </span>
        <BoutonAjout onClick={() => ouvrir('nouvelle')}>{trad('Nouvelle équipe')}</BoutonAjout>
      </div>
      {donnees && donnees.length > 0 ? (
        <div className="gs-filtres gs-filtres--panneau gt-filtres-passages" aria-label={trad('Filtrer les équipes')}>
          <label className="gs-etiquette gt-filtres-passages__recherche">
            {trad('Recherche')}
            <input className="gs-champ" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder={trad('Nom de l’équipe ou d’un membre')} />
          </label>
          <label className="gs-etiquette">
            {trad('Commune')}
            <select className="gs-champ" value={filtreCommune} onChange={(e) => setFiltreCommune(e.target.value)}>
              <option value="">{trad('Toutes')}</option>
              {communesEquipes.map(([slug, nom]) => <option key={slug} value={slug}>{nom}</option>)}
              <option value="-">{trad('Sans commune')}</option>
            </select>
          </label>
          <label className="gs-etiquette">
            {trad('Jour de passage')}
            <select className="gs-champ" value={filtreJour} onChange={(e) => setFiltreJour(e.target.value)}>
              <option value="">{trad('Tous')}</option>
              {JOURS.map((j, i) => <option key={j} value={i + 1}>{j}</option>)}
            </select>
          </label>
          <label className="gs-etiquette">
            {trad('Véhicule')}
            <select className="gs-champ" value={filtreVehicule} onChange={(e) => setFiltreVehicule(e.target.value)}>
              <option value="">{trad('Tous')}</option>
              <option value="TRICYCLE">{trad('Tricycle')}</option>
              <option value="CAMION">{trad('Camion')}</option>
            </select>
          </label>
          {actifs ? (
            <button
              type="button"
              className="gs-bouton"
              onClick={() => {
                setRecherche('');
                setFiltreCommune('');
                setFiltreJour('');
                setFiltreVehicule('');
              }}
            >
              {trad('Effacer les filtres (')}{actifs})
            </button>
          ) : null}
        </div>
      ) : null}

      {edition ? (
        <ModaleFormulaire
          titre={edition === 'nouvelle' ? trad('Nouvelle équipe') : tradf('Modifier {0}', edition.nom)}
          aide={trad('Une équipe passe chez ses abonnés les jours choisis. Ses membres se règlent dans « Équipe terrain ».')}
          occupe={occupe}
          desactive={jours.length === 0}
          onFermer={() => setEdition(null)}
          onEnvoyer={() => {
            const corps = {
              nom,
              vehicule,
              vehiculeParcId: vehiculeParcId || null,
              jours,
              communeSlug: communeSlug || null,
              // Le secteur n'a de sens que dans la commune de l'équipe.
              quartiers: communeSlug ? secteur.quartiers : [],
              avenues: communeSlug ? secteur.avenues : [],
            };
            void agir(
              () => (edition === 'nouvelle' ? g('/equipes', { corps }) : g(`/equipes/${edition.id}`, { methode: 'PATCH', corps })),
              edition === 'nouvelle' ? tradf('{0} créée.', nom) : trad('Équipe enregistrée.'),
              () => {
                setEdition(null);
                recharger();
              },
            );
          }}
        >
          <label>
            {trad('Nom')}
            <input className="gs-champ" value={nom} onChange={(e) => setNom(e.target.value)} required minLength={2} autoFocus placeholder={trad('Équipe 1')} />
          </label>
          <div className="gs-modale__deux">
            <label>
              {trad('Véhicule habituel')}
              <select
                className="gs-champ"
                value={vehiculeParcId || `type:${vehicule}`}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v.startsWith('type:')) {
                    setVehiculeParcId('');
                    setVehicule(v.slice(5) as 'CAMION' | 'TRICYCLE');
                  } else {
                    setVehiculeParcId(v);
                    const choisi = parc?.find((x) => x.id === v);
                    if (choisi) setVehicule(choisi.type);
                  }
                }}
              >
                {(['TRICYCLE', 'CAMION'] as const).map((type) => (
                  <optgroup key={type} label={type === 'CAMION' ? trad('Camions') : trad('Tricycles')}>
                    {(parc ?? [])
                      .filter((v) => v.type === type)
                      .map((v) => {
                        const autre = v.equipesHabituelles.find((x) => edition === 'nouvelle' || x.id !== edition?.id);
                        return (
                          <option key={v.id} value={v.id}>
                            {v.nom}
                            {v.plaque ? ` · ${v.plaque}` : ''}
                            {v.statut !== 'DISPONIBLE' ? ` (${STATUT_VEHICULE[v.statut]?.toLowerCase() ?? v.statut})` : ''}
                            {autre ? ` — ${tradf('déjà pour {0}', autre.nom)}` : ''}
                          </option>
                        );
                      })}
                    <option value={`type:${type}`}>{type === 'CAMION' ? trad('Un camion, sans préciser lequel') : trad('Un tricycle, sans préciser lequel')}</option>
                  </optgroup>
                ))}
              </select>
            </label>
            <label>
              {trad('Commune')}
              <select
                className="gs-champ"
                value={communeSlug}
                onChange={(e) => {
                  setCommuneSlug(e.target.value);
                  setSecteur({ quartiers: [], avenues: [] });
                }}
              >
                <option value="">{trad('Aucune')}</option>
                {(communes ?? []).filter((c) => c.statut === 'OUVERTE').map((c) => (
                  <option key={c.slug} value={c.slug}>{c.nom}</option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="gs-jours">
            <legend>{trad('Jours de passage')}</legend>
            {JOURS.map((j, i) => (
              <label key={j} className={`gs-jour${jours.includes(i + 1) ? ' gs-jour--actif' : ''}`}>
                <input
                  type="checkbox"
                  checked={jours.includes(i + 1)}
                  onChange={(e) => setJours(e.target.checked ? [...jours, i + 1] : jours.filter((x) => x !== i + 1))}
                />
                {j}
              </label>
            ))}
          </fieldset>
          {communeSlug ? (
            <details className="gs-secteur__bloc" open={secteur.quartiers.length + secteur.avenues.length > 0}>
              <summary>{trad('Secteur : quartiers et avenues (au choix)')}</summary>
              <ChoixSecteur
                ctx={ctx}
                commune={communeSlug}
                equipeId={edition === 'nouvelle' ? null : edition.id}
                quartiers={secteur.quartiers}
                avenues={secteur.avenues}
                onChange={setSecteur}
              />
            </details>
          ) : null}
        </ModaleFormulaire>
      ) : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : donnees.length === 0 ? (
        <Vide icone="tournees" action={<BoutonAjout onClick={() => ouvrir('nouvelle')}>{trad('Nouvelle équipe')}</BoutonAjout>}>{trad('Aucune équipe. Créez la première pour pouvoir préparer des évacuations.')}</Vide>
      ) : filtrees.length === 0 ? (
        <Vide icone="tournees">{trad('Aucune équipe ne correspond à ces filtres.')}</Vide>
      ) : (
        <ul className="gs-cartes-liste gs-cartes-liste--grille">
          {equipesVisibles.map((e) => (
            <li key={e.id} className="gs-demande gs-cliquable" {...cliquable(() => setEquipeVue(e.id), tradf('Voir le détail de {0}', e.nom))}>
              <div className="gs-demande__tete">
                <strong>{e.nom}</strong>
                <span className="gs-discret">{e.vehiculeParc?.nom ?? (e.vehicule === 'CAMION' ? trad('Camion') : trad('Tricycle'))}</span>
              </div>
              <p className="gs-demande__corps">
                {e.commune?.nom ?? trad('Sans commune')} · {e.menages} {trad('abonné')}{e.menages > 1 ? 's' : ''}
                <br />
                {e.commune && (e.quartiers?.length || e.avenues?.length) ? (
                  <>
                    {trad('Secteur')} : {[...(e.quartiers ?? []), ...(e.avenues ?? [])].slice(0, 4).join(', ')}
                    {(e.quartiers?.length ?? 0) + (e.avenues?.length ?? 0) > 4 ? tradf(' et {0} autre(s)', (e.quartiers?.length ?? 0) + (e.avenues?.length ?? 0) - 4) : ''}
                    <br />
                  </>
                ) : null}
                {e.jours.length ? e.jours.map((j) => JOURS[j - 1]).join(', ') : trad('Aucun jour défini')}
                <br />
                {e.membres.length ? e.membres.map((m) => m.nom).join(', ') : trad('Aucun membre')}
              </p>
              <div className="gs-actions-ligne">
                <button className="gs-bouton" onClick={() => ouvrir(e)}>{trad('Modifier')}</button>
                <BoutonDetail onClick={() => setEquipeVue(e.id)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {equipesBarre}
      {(() => {
        const e = equipeVue ? donnees?.find((x) => x.id === equipeVue) : undefined;
        if (!e) return null;
        return (
          <Tiroir
            etiquette={trad('Détail de l’équipe')}
            titre={e.nom}
            sousTitre={e.vehiculeParc?.nom ?? (e.vehicule === 'CAMION' ? trad('Camion') : trad('Tricycle'))}
            onFermer={() => setEquipeVue(null)}
            actions={
              <>
                <button
                  type="button"
                  className="gs-bouton gs-bouton--plein"
                  onClick={() => {
                    setEquipeVue(null);
                    ouvrir(e);
                  }}
                >
                  {trad('Modifier')}
                </button>
                <Confirmer
                  libelle={trad('Supprimer l’équipe')}
                  question={tradf(
                    'Supprimer {0} ? Ses {1} abonnés et ses {2} membres restent, sans équipe : vous les réattribuerez. Ses évacuations à venir sont retirées ; son historique est gardé.',
                    e.nom,
                    String(e.menages),
                    String(e.membres.length),
                  )}
                  occupe={occupe}
                  onConfirme={() =>
                    void agir(() => g(`/equipes/${e.id}`, { methode: 'DELETE' }), tradf('{0} supprimée.', e.nom), () => {
                      setEquipeVue(null);
                      recharger();
                    })
                  }
                />
              </>
            }
          >
            <Lignes
              lignes={[
                [trad('Commune'), e.commune?.nom ?? trad('Sans commune')],
                [trad('Quartiers'), e.quartiers?.length ? e.quartiers.join(', ') : null],
                [trad('Avenues'), e.avenues?.length ? e.avenues.join(', ') : null],
                [trad('Secteur'), e.commune && !e.quartiers?.length && !e.avenues?.length ? trad('Toute la commune') : null],
                [trad('Jours de passage'), e.jours.length ? e.jours.map((j) => JOURS[j - 1]).join(', ') : trad('Aucun jour défini')],
                [trad('Abonnés'), String(e.menages)],
                [trad('Véhicule habituel'), e.vehiculeParc ? `${e.vehiculeParc.nom}${e.vehiculeParc.plaque ? ` · ${e.vehiculeParc.plaque}` : ''}` : e.vehicule === 'CAMION' ? trad('Camion') : trad('Tricycle')],
              ]}
            />
            <RattacherSecteur equipe={e} onFini={recharger} />
            <SectionDetail
              titre={trad('Membres')}
              vide={trad('Aucun membre')}
              elements={e.membres.map((m) => (
                <>
                  <strong>{m.nom}</strong> <span className="gs-discret">{m.role?.nom ? trad(m.role.nom) : POSTES[m.poste as keyof typeof POSTES] ?? m.poste}</span>
                </>
              ))}
            />
          </Tiroir>
        );
      })()}
    </>
  );
}
