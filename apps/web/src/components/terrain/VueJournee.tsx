'use client';

import { FilActualites, type Actualite } from '../actualites/FilActualites';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Chargeur, Squelette, SqueletteListe } from '@/components/Squelette';
import { terrain, texteErreurTerrain } from '@/lib/terrain-api';
import { IconeApp } from '../espace/IconesApp';
import { NIVEAU_CARBURANT, POINT_DE_CONTROLE, ROLE_AFFECTATION, TYPE_INCIDENT, TYPE_VEHICULE } from '../gestion/libelles';
import { heureCourte, jourLong, type ContexteTerrain } from './contexte';

type Role = 'SUPERVISEUR' | 'CHAUFFEUR' | 'EBOUEUR';

interface Journee {
  date: string;
  etiquette: 'aujourdhui' | 'demain';
  affectation: null | {
    equipe: { id: string; nom: string; commune: string | null };
    role: Role;
    vehicule: { nom: string; type: 'CAMION' | 'TRICYCLE'; plaque: string | null; kilometrage: number | null } | null;
    peutPointer: boolean;
    sortie: null | {
      departLe: string | null;
      retourLe: string | null;
      kmDepart: number | null;
      kmRetour: number | null;
      carburantDepart: string | null;
      carburantRetour: string | null;
    };
    collegues: Array<{ id: string; nom: string; telephone: string; role: Role }>;
  };
}

interface Equipement {
  id: string;
  nom: string;
  quantite: number;
  remisLe: string;
  confirmeLe: string | null;
}

const NIVEAUX = ['VIDE', 'QUART', 'MOITIE', 'TROIS_QUARTS', 'PLEIN'] as const;

function Niveaux({ valeur, onChange }: { valeur: string; onChange: (n: string) => void }) {
  return (
    <div className="tr-niveaux" role="radiogroup" aria-label="Niveau de carburant">
      {NIVEAUX.map((n) => (
        <button key={n} type="button" role="radio" aria-checked={valeur === n} className={`tr-niveau${valeur === n ? ' tr-niveau--actif' : ''}`} onClick={() => onChange(n)}>
          {NIVEAU_CARBURANT[n]}
        </button>
      ))}
    </div>
  );
}

/** Départ puis retour du véhicule : compteur, carburant, et les contrôles avant de partir. */
function Pointage({ j, controles, recharger, ctx }: { j: Journee; controles: string[]; recharger: () => void; ctx: ContexteTerrain }) {
  const a = j.affectation!;
  const sortie = a.sortie;
  const [km, setKm] = useState(sortie?.departLe ? '' : a.vehicule?.kilometrage != null ? String(a.vehicule.kilometrage) : '');
  const [carburant, setCarburant] = useState('');
  const [litres, setLitres] = useState('');
  const [ok, setOk] = useState<Record<string, boolean>>(() => Object.fromEntries(controles.map((c) => [c, true])));
  const [remarque, setRemarque] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer(e: FormEvent, etape: 'depart' | 'retour') {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try {
      await terrain(`/sortie/${etape}`, {
        corps:
          etape === 'depart'
            ? { kmDepart: Number(km), carburant, controles: ok, remarque: remarque || undefined }
            : { kmRetour: Number(km), carburant, litresAjoutes: litres ? Number(litres.replace(',', '.')) : undefined, remarque: remarque || undefined },
      });
      ctx.annoncer(etape === 'depart' ? 'Bon départ ! Le départ est enregistré.' : 'Retour enregistré. Merci !', true);
      setKm('');
      setCarburant('');
      setRemarque('');
      recharger();
    } catch (err) {
      setErreur(texteErreurTerrain(err));
    } finally {
      setEnvoi(false);
    }
  }

  if (sortie?.retourLe) {
    return (
      <p className="app-succes">
        Journée terminée : départ {heureCourte(sortie.departLe!)}, retour {heureCourte(sortie.retourLe)}
        {sortie.kmDepart !== null && sortie.kmRetour !== null ? `, ${(sortie.kmRetour - sortie.kmDepart).toLocaleString('fr-FR')} km parcourus` : ''}.
      </p>
    );
  }

  const retour = Boolean(sortie?.departLe);
  return (
    <form className="tr-pointage" onSubmit={(e) => void envoyer(e, retour ? 'retour' : 'depart')}>
      <h3 className="tr-journee__sous">{retour ? `Retour du véhicule (parti à ${heureCourte(sortie!.departLe!)})` : 'Départ du véhicule'}</h3>
      <label className="tr-champ">
        <span>Compteur (km)</span>
        <input className="tr-saisie" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, ''))} required maxLength={7} />
      </label>
      <div className="tr-champ">
        <span>Carburant</span>
        <Niveaux valeur={carburant} onChange={setCarburant} />
      </div>
      {retour ? (
        <label className="tr-champ">
          <span>Litres ajoutés (si vous avez fait le plein)</span>
          <input className="tr-saisie" inputMode="decimal" value={litres} onChange={(e) => setLitres(e.target.value.replace(/[^\d.,]/g, ''))} maxLength={6} />
        </label>
      ) : (
        <fieldset className="tr-controles">
          <legend>Contrôles avant de partir</legend>
          {controles.map((c) => (
            <label key={c} className="tr-controle">
              <input type="checkbox" checked={ok[c] ?? false} onChange={(e) => setOk({ ...ok, [c]: e.target.checked })} />
              <span>{POINT_DE_CONTROLE[c] ?? c}</span>
            </label>
          ))}
          <p className="gs-discret">Décochez ce qui ne va pas : le superviseur le verra.</p>
        </fieldset>
      )}
      <label className="tr-champ">
        <span>Remarque (facultatif)</span>
        <input className="tr-saisie" value={remarque} onChange={(e) => setRemarque(e.target.value)} maxLength={300} />
      </label>
      {erreur ? <p className="app-erreur" role="alert">{erreur}</p> : null}
      <button className="bouton bouton--principal bouton--grand tr-bouton" disabled={envoi || !km || !carburant}>
        {retour ? 'Enregistrer le retour' : 'Enregistrer le départ'}
      </button>
    </form>
  );
}

/** Signaler une panne, un accident, un équipement abîmé… */
function Signalement({ aVehicule, ctx }: { aVehicule: boolean; ctx: ContexteTerrain }) {
  const [ouvert, setOuvert] = useState(false);
  const [type, setType] = useState<keyof typeof TYPE_INCIDENT>('PANNE');
  const [description, setDescription] = useState('');
  const [bloque, setBloque] = useState(true);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try {
      const r = await terrain<{ vehiculeBloque: boolean }>('/incidents', {
        corps: { type, description, vehiculeBloque: aVehicule && bloque && (type === 'PANNE' || type === 'ACCIDENT') },
      });
      ctx.annoncer(r.vehiculeBloque ? 'Signalé. Le véhicule est marqué en panne, les superviseurs sont prévenus.' : 'Signalé. Les superviseurs sont prévenus.', true);
      setOuvert(false);
      setDescription('');
    } catch (err) {
      setErreur(texteErreurTerrain(err));
    } finally {
      setEnvoi(false);
    }
  }

  if (!ouvert) {
    return (
      <button className="bouton bouton--secondaire bouton--grand tr-bouton" onClick={() => setOuvert(true)}>
        Signaler un problème
      </button>
    );
  }
  return (
    <form className="app-carte" onSubmit={(e) => void envoyer(e)}>
      <h2 className="app-titre">Signaler un problème</h2>
      <div className="tr-niveaux" role="radiogroup" aria-label="Sorte de problème">
        {(Object.keys(TYPE_INCIDENT) as Array<keyof typeof TYPE_INCIDENT>).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={type === t} className={`tr-niveau${type === t ? ' tr-niveau--actif' : ''}`} onClick={() => setType(t)}>
            {TYPE_INCIDENT[t]}
          </button>
        ))}
      </div>
      <label className="tr-champ">
        <span>Que se passe-t-il ?</span>
        <textarea className="tr-saisie" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} required minLength={3} maxLength={500} />
      </label>
      {aVehicule && (type === 'PANNE' || type === 'ACCIDENT') ? (
        <label className="tr-controle">
          <input type="checkbox" checked={bloque} onChange={(e) => setBloque(e.target.checked)} />
          <span>Le véhicule ne peut plus rouler</span>
        </label>
      ) : null}
      {erreur ? <p className="app-erreur" role="alert">{erreur}</p> : null}
      <button className="bouton bouton--principal bouton--grand tr-bouton" disabled={envoi || description.trim().length < 3}>Envoyer le signalement</button>
      <button type="button" className="app-lien app-lien--centre" onClick={() => setOuvert(false)}>Annuler</button>
    </form>
  );
}

/** Aujourd'hui et demain : mon équipe, mon véhicule, mes collègues, mes équipements. */
export function VueJournee({ ctx }: { ctx: ContexteTerrain }) {
  const [jours, setJours] = useState<Journee[] | null>(null);
  const [controles, setControles] = useState<string[]>([]);
  const [equipements, setEquipements] = useState<Equipement[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [annonces, setAnnonces] = useState<Actualite[]>([]);
  const { expirer, versionDonnees } = ctx;

  // Les annonces du bureau pour les équipes (sans bloquer la page si elles ne viennent pas).
  useEffect(() => {
    terrain<{ elements: Actualite[] }>('/actualites')
      .then((d) => setAnnonces(d.elements))
      .catch(() => undefined);
  }, [versionDonnees]);

  const charger = useCallback(() => {
    setErreur(null);
    Promise.all([terrain<{ jours: Journee[]; controles: string[] }>('/ma-journee'), terrain<Equipement[]>('/mes-equipements')])
      .then(([d, e]) => {
        setJours(d.jours);
        setControles(d.controles);
        setEquipements(e);
      })
      .catch((e) => {
        if (e?.statut === 401) expirer();
        else setErreur(texteErreurTerrain(e));
      });
  }, [expirer]);

  useEffect(charger, [charger, versionDonnees]);

  async function confirmer(id: string) {
    try {
      await terrain(`/mes-equipements/${id}/confirmer`, { methode: 'POST' });
      ctx.annoncer('Merci, c’est noté.', true);
      charger();
    } catch (e) {
      ctx.annoncer(texteErreurTerrain(e), false);
    }
  }

  if (!jours) {
    return (
      <div className="app-page">
        <h1 className="app-page__titre">Ma journée</h1>
        {erreur ? (
          <p className="app-erreur" role="alert">
            {erreur} <button className="app-lien" onClick={charger}>Réessayer</button>
          </p>
        ) : (
          <Chargeur>
            <Squelette hauteur={180} rayon={20} />
            <SqueletteListe n={2} />
          </Chargeur>
        )}
      </div>
    );
  }

  const aVehiculeAujourdhui = jours.find((j) => j.etiquette === 'aujourdhui')?.affectation?.vehicule != null;

  return (
    <div className="app-page">
      <h1 className="app-page__titre">Ma journée</h1>
      {annonces.length ? (
        <section className="app-carte tr-annonces" aria-label="Annonces du bureau">
          <h2 className="app-titre">Annonces du bureau</h2>
          <FilActualites elements={annonces.slice(0, 3)} />
        </section>
      ) : null}
      {jours.map((j) => (
        <section key={j.date} className="app-carte tr-journee">
          <header className="tr-journee__tete">
            <h2 className="app-titre">{j.etiquette === 'aujourdhui' ? 'Aujourd’hui' : 'Demain'}</h2>
            <span className="gs-discret">{jourLong(j.date)}</span>
          </header>

          {!j.affectation ? (
            <p className="gs-discret">Pas encore d’équipe pour ce jour. Vous recevrez un SMS dès que le superviseur aura publié le planning.</p>
          ) : (
            <>
              <dl className="app-recap">
                <div>
                  <dt>Équipe</dt>
                  <dd>{j.affectation.equipe.nom}{j.affectation.equipe.commune ? ` · ${j.affectation.equipe.commune}` : ''}</dd>
                </div>
                <div>
                  <dt>Votre rôle</dt>
                  <dd>{ROLE_AFFECTATION[j.affectation.role]}</dd>
                </div>
                <div className="app-recap__fin">
                  <dt>Véhicule</dt>
                  <dd>
                    {j.affectation.vehicule
                      ? `${j.affectation.vehicule.nom} (${TYPE_VEHICULE[j.affectation.vehicule.type]!.toLowerCase()}${j.affectation.vehicule.plaque ? `, ${j.affectation.vehicule.plaque}` : ''})`
                      : 'Pas encore attribué'}
                  </dd>
                </div>
              </dl>

              {j.affectation.peutPointer ? (
                <Pointage j={j} controles={controles} recharger={charger} ctx={ctx} />
              ) : j.affectation.sortie?.departLe && j.etiquette === 'aujourdhui' ? (
                <p className="gs-discret">
                  Véhicule parti à {heureCourte(j.affectation.sortie.departLe)}
                  {j.affectation.sortie.retourLe ? `, rentré à ${heureCourte(j.affectation.sortie.retourLe)}` : ''}.
                </p>
              ) : null}

              {j.affectation.collegues.length > 0 ? (
                <div>
                  <h3 className="tr-journee__sous">Avec vous</h3>
                  <ul className="tr-journee__gens">
                    {j.affectation.collegues.map((c) => (
                      <li key={c.id}>
                        <span>
                          <strong>{c.nom}</strong>
                          <span className="gs-discret">{ROLE_AFFECTATION[c.role]}</span>
                        </span>
                        <a className="tr-journee__appel" href={`tel:${c.telephone}`} aria-label={`Appeler ${c.nom}`}>
                          <IconeApp nom="telephone" taille={20} />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </section>
      ))}

      {equipements.length > 0 ? (
        <section className="app-carte">
          <h2 className="app-titre">Mes équipements</h2>
          <ul className="tr-journee__gens">
            {equipements.map((e) => (
              <li key={e.id}>
                <span>
                  <strong>{e.quantite > 1 ? `${e.quantite} × ` : ''}{e.nom}</strong>
                  <span className="gs-discret">{e.confirmeLe ? 'Reçu, confirmé' : 'Remis, à confirmer'}</span>
                </span>
                {e.confirmeLe ? (
                  <IconeApp nom="verifie" taille={22} />
                ) : (
                  <button className="tr-envoi__bouton" onClick={() => void confirmer(e.id)}>
                    Je l’ai reçu
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="gs-discret">Perdu ou abîmé ? Utilisez « Signaler un problème » ci-dessous.</p>
        </section>
      ) : null}

      <Signalement aVehicule={aVehiculeAujourdhui} ctx={ctx} />
    </div>
  );
}
