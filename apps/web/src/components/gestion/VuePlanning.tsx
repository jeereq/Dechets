'use client';

import { useEffect, useMemo, useState } from 'react';
import { g, type Planning, type PlanningEquipe } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { IconeGestion } from './IconesGestion';
import { dateFr, NIVEAU_CARBURANT, POINT_DE_CONTROLE, STATUT_VEHICULE, TYPE_VEHICULE } from './libelles';
import { Chargement, EnTete } from './Petits';

const aujourdhui = () => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);
const decaler = (date: string, jours: number) => new Date(Date.parse(date) + jours * 86400000).toISOString().slice(0, 10);
const longue = (date: string) => {
  const t = new Date(`${date}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

interface Saisie {
  vehiculeId: string;
  chauffeurId: string;
  superviseurId: string;
  eboueurIds: string[];
}

const depuisEquipe = (e: PlanningEquipe): Saisie => ({
  vehiculeId: e.affectation?.vehicule?.id ?? '',
  chauffeurId: e.affectation?.membres.find((m) => m.role === 'CHAUFFEUR')?.id ?? '',
  superviseurId: e.affectation?.membres.find((m) => m.role === 'SUPERVISEUR')?.id ?? '',
  eboueurIds: (e.affectation?.membres ?? []).filter((m) => m.role === 'EBOUEUR').map((m) => m.id),
});

const memes = (a: Saisie, b: Saisie) =>
  a.vehiculeId === b.vehiculeId &&
  a.chauffeurId === b.chauffeurId &&
  a.superviseurId === b.superviseurId &&
  [...a.eboueurIds].sort().join() === [...b.eboueurIds].sort().join();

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
            <button type="button" className="gs-lien-fleche" onClick={() => ctx.aller('tournees', `passages:${planning.date}:${equipe.id}`)}>
              Voir ses passages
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
  const ordonnees = [...equipes].sort((a, b) => Number(b.travaille) - Number(a.travaille));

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
          <button className="gs-bouton gs-bouton--plein" disabled={!peutPublier || occupe} onClick={() => void agir(async () => { await publier(); }, '')}>
            {nonPubliees > 0 ? 'Publier et prévenir' : `Prévenir les changements (${aPrevenir})`}
          </button>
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
        <div className="gp-grille">
          {ordonnees.map((e) => (
            <CarteEquipe key={e.id} equipe={e} planning={donnees} ctx={ctx} onChange={recharger} />
          ))}
        </div>
      )}
    </>
  );
}
