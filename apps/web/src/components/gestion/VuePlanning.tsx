'use client';

import { useEffect, useMemo, useState } from 'react';
import { g, type Planning, type PlanningEquipe } from '@/lib/gestion-api';
import { telechargerTableur } from '@/lib/tableur';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { IconeGestion } from './IconesGestion';
import { dateFr, NIVEAU_CARBURANT, POINT_DE_CONTROLE, STATUT_VEHICULE, TYPE_VEHICULE } from './libelles';
import { Chargement, EnTete, ModaleFormulaire, Onglets } from './Petits';
import { depuisEquipe, memes, TableauPlanning, type Saisie } from './TableauPlanning';

const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);
const decaler = (date: string, jours: number) => new Date(Date.parse(date) + jours * 86400000).toISOString().slice(0, 10);
const longue = (date: string) => {
  const t = new Date(`${date}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Une équipe pour la journée : on choisit le véhicule et les personnes, puis on enregistre. */
function CarteEquipe({
  equipe,
  planning,
  ctx,
  onChange,
}: {
  equipe: PlanningEquipe;
  planning: Planning;
  ctx: ContexteGestion;
  onChange: () => void;
}) {
  const { occupe, agir } = useAction(ctx);
  const initial = useMemo(() => depuisEquipe(equipe), [equipe]);
  const [s, setS] = useState<Saisie>(initial);
  useEffect(() => setS(initial), [initial]);
  const modifie = !memes(s, initial);
  const ferme = planning.passe;
  const a = equipe.affectation;
  const nomEquipe = (id: string | null) => planning.equipes.find((x) => x.id === id)?.nom ?? 'une autre équipe';

  const personnes = (poste: string) =>
    planning.personnel
      .filter((p) => p.poste === poste || (poste === 'SUPERVISEUR' && p.poste === 'ADMIN'))
      .sort((x, y) => Number(y.equipeHabituelle === equipe.id) - Number(x.equipeHabituelle === equipe.id) || x.nom.localeCompare(y.nom));
  const libre = (p: { equipeId: string | null }) => p.equipeId === null || p.equipeId === equipe.id;
  const etiquette = (p: { nom: string; equipeHabituelle: string | null; equipeId: string | null }) =>
    `${p.nom}${p.equipeHabituelle === equipe.id ? ' (habituel)' : ''}${libre(p) ? '' : ` — ${nomEquipe(p.equipeId)}`}`;

  const eboueurs = personnes('EBOUEUR');
  const enregistrer = () =>
    void agir(
      () =>
        g(`/planning/${planning.date}/${equipe.id}`, {
          methode: 'PUT',
          corps: { vehiculeId: s.vehiculeId || null, chauffeurId: s.chauffeurId || null, superviseurId: s.superviseurId || null, eboueurIds: s.eboueurIds },
        }),
      `${equipe.nom} enregistrée pour ${longue(planning.date).toLowerCase()}.`,
      onChange,
    );

  return (
    <article className={`gs-panneau gp-equipe${equipe.travaille ? '' : ' gp-equipe--repos'}`}>
      <header className="gp-equipe__tete">
        <div>
          <h2>{equipe.nom}</h2>
          <p className="gs-discret">
            {equipe.travaille ? 'Travaille ce jour-là' : 'Ne travaille pas ce jour-là d’habitude'} · habituellement {TYPE_VEHICULE[equipe.vehiculeHabituel]!.toLowerCase()}
          </p>
        </div>
        <div className="gp-equipe__etat">
        {a ? (
          a.publieLe && a.aPrevenir === 0 ? (
            <span className="gs-etat gs-etat--ok">Publié</span>
          ) : a.publieLe ? (
            <span className="gs-etat gs-etat--attente">{a.aPrevenir} à reprévenir</span>
          ) : (
            <span className="gs-etat gs-etat--neutre">Brouillon</span>
          )
        ) : (
          <span className="gs-etat gs-etat--neutre">Non planifiée</span>
        )}
          {equipe.travaille || a ? (
            <button type="button" className="gs-lien-fleche" onClick={() => ctx.aller('tournees', `tournee:${planning.date}:${equipe.id}`)}>
              Voir la tournée
              <IconeGestion nom="droite" taille={16} />
            </button>
          ) : null}
        </div>
      </header>

      {a && a.alertes.length > 0 ? (
        <ul className="gp-alertes">
          {a.alertes.map((t) => <li key={t}>{t}</li>)}
        </ul>
      ) : null}

      {a?.sortie?.departLe ? (
        <p className="gp-sortie">
          <strong>{a.sortie.retourLe ? 'Rentré' : 'Parti'}</strong>
          {' · départ '}
          {new Date(a.sortie.departLe).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' })}
          {a.sortie.kmDepart !== null ? `, ${a.sortie.kmDepart.toLocaleString('fr-FR')} km` : ''}
          {a.sortie.carburantDepart ? `, carburant ${NIVEAU_CARBURANT[a.sortie.carburantDepart]}` : ''}
          {a.sortie.retourLe
            ? ` · retour ${new Date(a.sortie.retourLe).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' })}${a.sortie.kmRetour !== null && a.sortie.kmDepart !== null ? `, ${(a.sortie.kmRetour - a.sortie.kmDepart).toLocaleString('fr-FR')} km parcourus` : ''}`
            : ''}
          {a.sortie.controlesRates.length ? (
            <span className="gp-sortie__rate"> · À revoir : {a.sortie.controlesRates.map((k) => POINT_DE_CONTROLE[k] ?? k).join(', ')}</span>
          ) : null}
        </p>
      ) : null}

      <div className="gp-champs">
        <label>
          Véhicule
          <select className="gs-champ" disabled={ferme} value={s.vehiculeId} onChange={(e) => setS({ ...s, vehiculeId: e.target.value })}>
            <option value="">Aucun</option>
            {planning.vehicules.map((v) => {
              const indispo = v.statut !== 'DISPONIBLE';
              const pris = v.equipeId !== null && v.equipeId !== equipe.id;
              return (
                <option key={v.id} value={v.id} disabled={(indispo || pris) && v.id !== s.vehiculeId}>
                  {v.nom} ({TYPE_VEHICULE[v.type]!.toLowerCase()}){indispo ? ` — ${STATUT_VEHICULE[v.statut]!.toLowerCase()}` : pris ? ` — ${nomEquipe(v.equipeId)}` : ''}
                </option>
              );
            })}
          </select>
        </label>
        <label>
          Chauffeur
          <select className="gs-champ" disabled={ferme} value={s.chauffeurId} onChange={(e) => setS({ ...s, chauffeurId: e.target.value })}>
            <option value="">Aucun</option>
            {personnes('CHAUFFEUR').map((p) => (
              <option key={p.id} value={p.id} disabled={!libre(p) && p.id !== s.chauffeurId}>{etiquette(p)}</option>
            ))}
          </select>
        </label>
        <label>
          Superviseur
          <select className="gs-champ" disabled={ferme} value={s.superviseurId} onChange={(e) => setS({ ...s, superviseurId: e.target.value })}>
            <option value="">Aucun</option>
            {personnes('SUPERVISEUR').map((p) => (
              <option key={p.id} value={p.id} disabled={!libre(p) && p.id !== s.superviseurId}>{etiquette(p)}</option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="gp-eboueurs" disabled={ferme}>
        <legend>Éboueurs</legend>
        {eboueurs.length === 0 ? <span className="gs-discret">Aucun éboueur dans l’équipe terrain.</span> : null}
        {eboueurs.map((p) => {
          const coche = s.eboueurIds.includes(p.id);
          return (
            <label key={p.id} className={`gp-puce${coche ? ' gp-puce--active' : ''}${!libre(p) && !coche ? ' gp-puce--prise' : ''}`}>
              <input
                type="checkbox"
                checked={coche}
                disabled={!libre(p) && !coche}
                onChange={(e) => setS({ ...s, eboueurIds: e.target.checked ? [...s.eboueurIds, p.id] : s.eboueurIds.filter((x) => x !== p.id) })}
              />
              {etiquette(p)}
            </label>
          );
        })}
      </fieldset>

      {!ferme ? (
        <footer className="gs-theme__pied">
          <button className="gs-bouton gs-bouton--plein" disabled={occupe || !modifie} onClick={enregistrer}>Enregistrer</button>
          {modifie ? <button className="gs-bouton" onClick={() => setS(initial)}>Annuler</button> : null}
          {a && !modifie ? (
            <button
              className="gs-bouton gs-bouton--danger"
              disabled={occupe}
              onClick={() => void agir(() => g(`/planning/${planning.date}/${equipe.id}`, { methode: 'DELETE' }), `${equipe.nom} retirée du planning.`, onChange)}
            >
              Retirer du planning
            </button>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}

export function VuePlanning({ ctx }: { ctx: ContexteGestion }) {
  const [date, setDate] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(ctx.filtre?.valeur ?? '') ? ctx.filtre!.valeur : aujourdhui()));
  // Arrivée depuis les passages d'une tournée : on ouvre le même jour.
  useEffect(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(ctx.filtre?.valeur ?? '')) setDate(ctx.filtre!.valeur);
  }, [ctx.filtre]);
  const { donnees, erreur, recharger } = useCharge<Planning>(`/planning?date=${date}`, ctx);
  const { occupe, agir } = useAction(ctx);
  const [source, setSource] = useState(() => decaler(aujourdhui(), -1));
  useEffect(() => setSource(decaler(date, -1)), [date]);

  const equipes = donnees?.equipes ?? [];
  const planifiees = equipes.filter((e) => e.affectation);
  const aPrevenir = planifiees.reduce((n, e) => n + (e.affectation?.aPrevenir ?? 0), 0);
  const nonPubliees = planifiees.filter((e) => !e.affectation?.publieLe).length;
  const peutPublier = !donnees?.passe && planifiees.length > 0 && (aPrevenir > 0 || nonPubliees > 0);
  const ordonnees = useMemo(() => [...equipes].sort((a, b) => Number(b.travaille) - Number(a.travaille)), [equipes]);
  const [recherche, setRecherche] = useState('');
  const [filtreEtat, setFiltreEtat] = useState('');
  const [filtreJour, setFiltreJour] = useState('');
  const [filtreVehicule, setFiltreVehicule] = useState('');
  const q = recherche.trim().toLowerCase();
  const etatDe = (e: PlanningEquipe) =>
    !e.affectation ? 'NON_PLANIFIEE' : !e.affectation.publieLe ? 'BROUILLON' : e.affectation.aPrevenir > 0 ? 'A_PREVENIR' : 'PUBLIEE';
  const affichees = ordonnees.filter(
    (e) =>
      (!q ||
        e.nom.toLowerCase().includes(q) ||
        (e.affectation?.membres ?? []).some((m) => m.nom.toLowerCase().includes(q)) ||
        (e.affectation?.vehicule?.nom ?? '').toLowerCase().includes(q)) &&
      (!filtreEtat || (filtreEtat === 'ALERTES' ? (e.affectation?.alertes.length ?? 0) > 0 : etatDe(e) === filtreEtat)) &&
      (!filtreJour || (filtreJour === 'TRAVAILLE' ? e.travaille : !e.travaille)) &&
      (!filtreVehicule || e.vehiculeHabituel === filtreVehicule),
  );
  const filtresActifs = [q, filtreEtat, filtreJour, filtreVehicule].filter(Boolean).length;
  const nEtat = (id: string) => ordonnees.filter((e) => (id === 'ALERTES' ? (e.affectation?.alertes.length ?? 0) > 0 : etatDe(e) === id)).length;
  const [vue, setVue] = useState<'tableau' | 'cartes'>(() => {
    try {
      return localStorage.getItem('benime_planning_vue') === 'cartes' ? 'cartes' : 'tableau';
    } catch {
      return 'tableau';
    }
  });
  const changerVue = (v: 'tableau' | 'cartes') => {
    setVue(v);
    try {
      localStorage.setItem('benime_planning_vue', v);
    } catch {
      /* stockage indisponible : le choix vaut pour cette visite */
    }
  };
  const [dupliquer, setDupliquer] = useState(false);

  async function publier() {
    try {
      const r = await g<{ equipes: number; envoyes: number; echecs: string[] }>(`/planning/${date}/publier`, { methode: 'POST' });
      ctx.annoncer(
        r.echecs.length
          ? `${r.envoyes} SMS envoyés. Échec pour : ${r.echecs.join(', ')}.`
          : `Planning publié : ${r.envoyes} SMS envoyés.`,
        r.echecs.length === 0,
      );
      recharger();
    } catch (e) {
      ctx.annoncer(e instanceof Error ? e.message : 'La publication a échoué.', false);
    }
  }

  return (
    <>
      <EnTete
        titre="Planning du jour"
        aide="Choisissez pour chaque équipe son véhicule, son chauffeur, son superviseur et ses éboueurs. En publiant, chaque personne reçoit un SMS et retrouve sa journée dans l’application terrain."
        actions={
          <>
            {donnees && planifiees.length > 0 ? (
              <>
                <button className="gs-bouton" onClick={() => window.print()}>Imprimer</button>
                <button className="gs-bouton" onClick={() => exporter(donnees)}>Excel</button>
                {!donnees.passe || planifiees.length > 0 ? (
                  <button className="gs-bouton" onClick={() => setDupliquer(true)}>Appliquer à d’autres jours</button>
                ) : null}
              </>
            ) : null}
            <button className="gs-bouton gs-bouton--plein" disabled={!peutPublier || occupe} onClick={() => void agir(async () => { await publier(); }, '')}>
              {nonPubliees > 0 ? 'Publier et prévenir' : `Prévenir les changements (${aPrevenir})`}
            </button>
          </>
        }
      />

      <div className="gp-jour">
        <button className="gs-bouton" onClick={() => setDate(decaler(date, -1))} aria-label="Jour précédent">
          <IconeGestion nom="gauche" taille={18} />
        </button>
        <label className="gp-jour__date">
          <span className="gp-jour__long">{longue(date)}</span>
          <input className="gs-champ gs-champ--discret" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Choisir un jour" />
        </label>
        <button className="gs-bouton" onClick={() => setDate(decaler(date, 1))} aria-label="Jour suivant">
          <IconeGestion nom="droite" taille={18} />
        </button>
        {date !== aujourdhui() ? <button className="gs-bouton" onClick={() => setDate(aujourdhui())}>Aujourd’hui</button> : null}
        {donnees?.passe ? <span className="gs-etat gs-etat--neutre">Jour passé : consultation seulement</span> : null}
      </div>

      {donnees && !donnees.passe ? (
        <div className="gp-copie">
          <span className="gs-discret">Reprendre le planning du</span>
          <input className="gs-champ gs-champ--discret" type="date" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Jour à copier" />
          <button
            className="gs-bouton"
            disabled={occupe || !source || source === date}
            onClick={() =>
              void agir(async () => {
                const r = await g<{ copiees: number; ignores: string[] }>(`/planning/${date}/copier`, { methode: 'POST', corps: { depuis: source } });
                ctx.annoncer(
                  `${r.copiees} équipe${r.copiees > 1 ? 's' : ''} reprise${r.copiees > 1 ? 's' : ''} depuis le ${dateFr(source)}.${r.ignores.length ? ` À revoir : ${r.ignores.join(' ; ')}.` : ''}`,
                  true,
                );
                recharger();
              }, '')
            }
          >
            Copier
          </button>
        </div>
      ) : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : equipes.length === 0 ? (
        <p className="gs-vide">Aucune équipe n’existe encore. Créez-les dans « Tournées ».</p>
      ) : (
        <>
          <Onglets
            etiquette="Présentation du planning"
            actif={vue}
            onChange={changerVue}
            onglets={[
              { id: 'tableau', libelle: 'Tableau' },
              { id: 'cartes', libelle: 'Cartes' },
            ]}
          />
          <div className="gs-filtres gt-filtres-passages" aria-label="Filtrer les équipes du planning">
            <label className="gs-etiquette gt-filtres-passages__recherche">
              Recherche
              <input className="gs-champ" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Équipe, personne ou véhicule" />
            </label>
            <label className="gs-etiquette">
              État
              <select className="gs-champ" value={filtreEtat} onChange={(e) => setFiltreEtat(e.target.value)}>
                <option value="">Toutes ({ordonnees.length})</option>
                <option value="NON_PLANIFIEE">Non planifiées ({nEtat('NON_PLANIFIEE')})</option>
                <option value="BROUILLON">Brouillons ({nEtat('BROUILLON')})</option>
                <option value="A_PREVENIR">À reprévenir ({nEtat('A_PREVENIR')})</option>
                <option value="PUBLIEE">Publiées ({nEtat('PUBLIEE')})</option>
                <option value="ALERTES">Avec une alerte ({nEtat('ALERTES')})</option>
              </select>
            </label>
            <label className="gs-etiquette">
              Ce jour-là
              <select className="gs-champ" value={filtreJour} onChange={(e) => setFiltreJour(e.target.value)}>
                <option value="">Toutes les équipes</option>
                <option value="TRAVAILLE">Jour de travail</option>
                <option value="REPOS">Repos habituel</option>
              </select>
            </label>
            <label className="gs-etiquette">
              Véhicule habituel
              <select className="gs-champ" value={filtreVehicule} onChange={(e) => setFiltreVehicule(e.target.value)}>
                <option value="">Tous</option>
                <option value="TRICYCLE">Tricycle</option>
                <option value="CAMION">Camion</option>
              </select>
            </label>
            {filtresActifs ? (
              <button
                type="button"
                className="gs-bouton"
                onClick={() => {
                  setRecherche('');
                  setFiltreEtat('');
                  setFiltreJour('');
                  setFiltreVehicule('');
                }}
              >
                Effacer les filtres ({filtresActifs})
              </button>
            ) : null}
          </div>
          {vue === 'tableau' ? (
            <TableauPlanning planning={donnees} lignes={affichees} ctx={ctx} onEnregistre={recharger} />
          ) : affichees.length === 0 ? (
            <p className="gs-vide">Aucune équipe ne correspond à ces filtres.</p>
          ) : (
            <div className="gp-grille">
              {affichees.map((e) => (
                <CarteEquipe key={e.id} equipe={e} planning={donnees} ctx={ctx} onChange={recharger} />
              ))}
            </div>
          )}
          <FeuilleImpression planning={donnees} />
        </>
      )}
      {dupliquer && donnees ? <ModaleDupliquer ctx={ctx} date={date} onFermer={() => setDupliquer(false)} /> : null}
    </>
  );
}

/** Le planning du jour à plat : une ligne par équipe planifiée. */
function lignesPlanning(p: Planning) {
  const nom = (e: PlanningEquipe, role: string) => (e.affectation?.membres ?? []).filter((m) => m.role === role).map((m) => m.nom).join(', ');
  return p.equipes
    .filter((e) => e.affectation)
    .map((e) => ({
      equipe: e.nom,
      vehicule: e.affectation!.vehicule?.nom ?? '',
      chauffeur: nom(e, 'CHAUFFEUR'),
      superviseur: nom(e, 'SUPERVISEUR'),
      eboueurs: nom(e, 'EBOUEUR'),
      etat: e.affectation!.publieLe ? 'Publié' : 'Brouillon',
    }));
}

function exporter(p: Planning) {
  telechargerTableur(`planning-${p.date}`, [
    [`Planning du ${longue(p.date).toLowerCase()}`],
    ['Équipe', 'Véhicule', 'Chauffeur', 'Superviseur', 'Éboueurs', 'État'],
    ...lignesPlanning(p).map((l) => [l.equipe, l.vehicule, l.chauffeur, l.superviseur, l.eboueurs, l.etat]),
  ]);
}

/** Ce qui sort à l'impression : la feuille du jour, sans menus ni boutons. */
function FeuilleImpression({ planning }: { planning: Planning }) {
  const lignes = lignesPlanning(planning);
  return (
    <section className="gp-impression" aria-hidden="true">
      <h1>BENIME CONGO — Planning du {longue(planning.date).toLowerCase()}</h1>
      <table>
        <thead>
          <tr>
            <th>Équipe</th>
            <th>Véhicule</th>
            <th>Chauffeur</th>
            <th>Superviseur</th>
            <th>Éboueurs</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => (
            <tr key={l.equipe}>
              <td>{l.equipe}</td>
              <td>{l.vehicule || '—'}</td>
              <td>{l.chauffeur || '—'}</td>
              <td>{l.superviseur || '—'}</td>
              <td>{l.eboueurs || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Imprimé le {new Date().toLocaleDateString('fr-FR', { timeZone: 'Africa/Kinshasa' })}</p>
    </section>
  );
}

const JOURS_SEMAINE = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const jourIso = (d: string) => ((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** Applique le planning du jour affiché à une période : seulement les jours de semaine cochés. */
function ModaleDupliquer({ ctx, date, onFermer }: { ctx: ContexteGestion; date: string; onFermer: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const premier = decaler(date < aujourdhui() ? aujourdhui() : date, 1);
  const [du, setDu] = useState(premier);
  const [au, setAu] = useState(decaler(premier, 6));
  const [jours, setJours] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [remplacer, setRemplacer] = useState(false);
  const [resultat, setResultat] = useState<Array<{ date: string; copiees: number; ignores: string[] }> | null>(null);

  const cibles: string[] = [];
  for (let d = du; d && au && d <= au && cibles.length < 62; d = decaler(d, 1)) {
    if (d !== date && d >= aujourdhui() && jours.includes(jourIso(d))) cibles.push(d);
  }
  const trop = Boolean(du && au) && Date.parse(au) - Date.parse(du) > 61 * 86400000;

  if (resultat) {
    const total = resultat.reduce((n, j) => n + j.copiees, 0);
    return (
      <ModaleFormulaire titre="Planning appliqué" libelle="Fermer" onFermer={onFermer} onEnvoyer={onFermer}>
        <p>
          {total} équipe{total > 1 ? 's' : ''} planifiée{total > 1 ? 's' : ''} sur {resultat.length} jour{resultat.length > 1 ? 's' : ''}. Pensez à publier chaque jour pour prévenir les personnes.
        </p>
        <ul className="gp-resultats">
          {resultat.map((j) => (
            <li key={j.date}>
              <strong>{longue(j.date)}</strong> : {j.copiees} équipe{j.copiees > 1 ? 's' : ''}
              {j.ignores.length ? <span className="gs-discret"> — à revoir : {j.ignores.join(' ; ')}</span> : null}
            </li>
          ))}
        </ul>
      </ModaleFormulaire>
    );
  }

  return (
    <ModaleFormulaire
      titre="Appliquer à d’autres jours"
      aide={`Le planning du ${longue(date).toLowerCase()} est recopié sur les jours choisis. Ce qui n’est plus possible (véhicule en panne, personne inactive) est laissé de côté et signalé.`}
      libelle={cibles.length ? `Appliquer à ${cibles.length} jour${cibles.length > 1 ? 's' : ''}` : 'Appliquer'}
      occupe={occupe}
      desactive={cibles.length === 0 || trop}
      onFermer={onFermer}
      onEnvoyer={() =>
        void agir(async () => {
          const r = await g<{ jours: Array<{ date: string; copiees: number; ignores: string[] }> }>(`/planning/${date}/dupliquer`, { methode: 'POST', corps: { vers: cibles, remplacer } });
          setResultat(r.jours);
        }, '')
      }
    >
      <div className="gs-modale__deux">
        <label>
          Du
          <input className="gs-champ" type="date" value={du} min={aujourdhui()} onChange={(e) => setDu(e.target.value)} required />
        </label>
        <label>
          Au
          <input className="gs-champ" type="date" value={au} min={du} onChange={(e) => setAu(e.target.value)} required />
        </label>
      </div>
      <fieldset className="gs-jours gs-jours--abonne">
        <legend>Jours de la semaine</legend>
        {JOURS_SEMAINE.map((j, i) => (
          <label key={j} className={`gs-jour${jours.includes(i + 1) ? ' gs-jour--actif' : ''}`}>
            <input type="checkbox" checked={jours.includes(i + 1)} onChange={(e) => setJours(e.target.checked ? [...jours, i + 1] : jours.filter((x) => x !== i + 1))} />
            {j}
          </label>
        ))}
      </fieldset>
      <label className="gp-case">
        <input type="checkbox" checked={remplacer} onChange={(e) => setRemplacer(e.target.checked)} />
        Remplacer ce qui est déjà planifié ces jours-là
      </label>
      <p className="gs-modale__note">
        {trop
          ? 'Choisissez une période de deux mois au plus.'
          : cibles.length === 0
            ? 'Aucun jour à venir dans cette période.'
            : `${cibles.length} jour${cibles.length > 1 ? 's' : ''} : ${cibles.slice(0, 6).map((d) => dateFr(d)).join(', ')}${cibles.length > 6 ? '…' : ''}.${remplacer ? ' Leur planning actuel sera remplacé.' : ' Les équipes déjà planifiées ces jours-là sont gardées.'}`}
      </p>
    </ModaleFormulaire>
  );
}
