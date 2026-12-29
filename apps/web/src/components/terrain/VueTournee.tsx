'use client';

import { PhotoAbonne } from './PhotoAbonne';
import { FairePayer } from './FairePayer';
import { formaterPrix } from '@/lib/format';
import { ErreurEnvoi, IMAGE_MAX, TYPES_IMAGE, envoyerVersCloudinary, type SignatureEnvoi } from '@/lib/envoi-image';
import { imageOptimisee } from '@/lib/images';
import { avenueLisible } from '@/lib/adresse';
import { Chargeur, SqueletteListe } from '@/components/Squelette';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { ErreurApi, HORS_RESEAU } from '@/lib/espace-api';
import { estChefPoste,
  avecAttente,
  garderTournee,
  marquerPassage,
  type NatureTerrain,
  type DetailsEvacuation,
  terrain,
  texteErreurTerrain,
  appelerPersonnel,
  tourneeGardee,
  type PassageTerrain,
  type Resultat,
  type Tournee,
} from '@/lib/terrain-api';
import { IconeApp } from '../espace/IconesApp';
import { Etat } from '../gestion/Petits';
import { lienItineraire, positionDuTelephone } from '@/lib/geo';
import { RESULTAT_PASSAGE } from '../gestion/libelles';
import { decaler, jourLong, type ContexteTerrain } from './contexte';

type Filtre = 'afaire' | 'faits' | 'tous';

const STATUT: Record<PassageTerrain['statut'], string> = {
  A_FAIRE: 'À faire',
  FAIT: 'Fait',
  VALIDE: 'Validé',
  REFUSE: 'À refaire',
};

const CHOIX: Array<{ resultat: Resultat; aide: string }> = [
  { resultat: 'COLLECTE', aide: 'Les sacs ont été pris' },
  { resultat: 'PERSONNE_SUR_PLACE', aide: '' },
  { resultat: 'ACCES_IMPOSSIBLE', aide: 'Portail fermé, route bloquée…' },
  { resultat: 'DECHETS_REFUSES', aide: 'Déchets non acceptés' },
  { resultat: 'RIEN_A_PRENDRE', aide: 'Aucun sac devant la parcelle' },
];

export function VueTournee({ ctx }: { ctx: ContexteTerrain }) {
  const { agent, versionDonnees } = ctx;
  const estChef = estChefPoste(agent.poste);
  const [date, setDate] = useState(agent.aujourdhui);
  const [equipeId, setEquipeId] = useState('');
  const [filtre, setFiltre] = useState<Filtre>('afaire');
  const [tournee, setTournee] = useState<Tournee | null>(null);
  const [ancienne, setAncienne] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [version, setVersion] = useState(0);

  const cle = `${date}|${equipeId}`;
  const { expirer } = ctx;

  useEffect(() => {
    let actif = true;
    setChargement(true);
    setErreur(null);
    const query = new URLSearchParams({ date, ...(equipeId ? { equipeId } : {}) }).toString();
    terrain<Tournee>(`/tournee?${query}`)
      .then((t) => {
        if (!actif) return;
        garderTournee(cle, t);
        setTournee(avecAttente(t));
        setAncienne(false);
      })
      .catch((e) => {
        if (!actif) return;
        if (e instanceof ErreurApi && e.statut === 401) return expirer();
        if (e instanceof ErreurApi && e.statut === HORS_RESEAU) {
          const gardee = tourneeGardee(cle);
          if (gardee) {
            setTournee(avecAttente(gardee));
            setAncienne(true);
            return;
          }
        }
        setErreur(texteErreurTerrain(e));
      })
      .finally(() => actif && setChargement(false));
    return () => {
      actif = false;
    };
  }, [cle, date, equipeId, expirer, version, versionDonnees]);

  const recharger = useCallback(() => setVersion((v) => v + 1), []);

  const visibles = useMemo(() => {
    const liste = tournee?.passages ?? [];
    if (filtre === 'tous') return liste;
    if (filtre === 'faits') return liste.filter((p) => p.statut === 'FAIT' || p.statut === 'VALIDE');
    return liste.filter((p) => p.statut === 'A_FAIRE' || p.statut === 'REFUSE');
  }, [tournee, filtre]);

  const bilan = tournee?.bilan;
  const pct = bilan && bilan.total > 0 ? Math.round((bilan.faits / bilan.total) * 100) : 0;
  const estAujourdhui = date === agent.aujourdhui;
  const sansEquipe = !estChef && !agent.equipe;

  async function enregistrer(p: PassageTerrain, resultat: Resultat, details: DetailsEvacuation): Promise<boolean> {
    try {
      const gardeSurLeTelephone = await marquerPassage({ passageId: p.id, resultat, ...details });
      ctx.actualiserAttente();
      ctx.annoncer(
        gardeSurLeTelephone
          ? 'Passage gardé sur ce téléphone. Il sera envoyé dès que le réseau revient.'
          : 'Passage enregistré.',
        true,
      );
      setOuvert(null);
      recharger();
      return true;
    } catch (e) {
      if (e instanceof ErreurApi && e.statut === 401) ctx.expirer();
      else ctx.annoncer(texteErreurTerrain(e), false);
      // Le passage a pu être validé entre-temps : on remet la liste à jour.
      if (e instanceof ErreurApi && e.statut === 409) recharger();
      return false;
    }
  }

  return (
    <div className="app-page">
      <h1 className="app-page__titre app-page__titre--ordi">Ma tournée</h1>
      <section className="tr-jour" aria-label="Jour">
        <button
          className="tr-jour__fleche"
          onClick={() => setDate(decaler(date, -1))}
          aria-label="Jour précédent"
        >
          <IconeApp nom="retour" />
        </button>
        <div className="tr-jour__texte">
          <strong>{estAujourdhui ? 'Aujourd’hui' : jourLong(date)}</strong>
          <span>{estAujourdhui ? jourLong(date) : date < agent.aujourdhui ? 'Jour passé' : ''}</span>
        </div>
        <button
          className="tr-jour__fleche tr-jour__fleche--droite"
          onClick={() => setDate(decaler(date, 1))}
          disabled={date >= agent.aujourdhui}
          aria-label="Jour suivant"
        >
          <IconeApp nom="retour" />
        </button>
      </section>

      {estChef && tournee ? (
        <div className="champ">
          <label htmlFor="tr-equipe">Équipe</label>
          <select id="tr-equipe" value={equipeId} onChange={(e) => setEquipeId(e.target.value)}>
            <option value="">Toutes les équipes</option>
            {tournee.equipes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {ancienne ? (
        <p className="app-info" role="status">
          Tournée enregistrée sur ce téléphone, sans réseau. Elle se mettra à jour dès que la connexion revient.
        </p>
      ) : null}

      {sansEquipe ? (
        <p className="app-info">
          Vous n’êtes rattaché à aucune équipe pour l’instant. Demandez au superviseur de vous ajouter à une équipe.
        </p>
      ) : null}

      {erreur ? (
        <p className="app-erreur" role="alert">
          {erreur}{' '}
          <button className="app-lien" onClick={recharger}>
            Réessayer
          </button>
        </p>
      ) : null}

      {bilan && bilan.total > 0 ? (
        <section className="tr-bilan" aria-label="Avancement">
          <div className="tr-bilan__haut">
            <strong>
              {bilan.faits} sur {bilan.total}
            </strong>
            <span>
              {bilan.sacs} sac{bilan.sacs > 1 ? 's' : ''} collecté{bilan.sacs > 1 ? 's' : ''}
            </span>
          </div>
          <div
            className="tr-bilan__barre"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={bilan.total}
            aria-valuenow={bilan.faits}
            aria-label="Passages faits"
          >
            <span style={{ width: `${pct}%` }} />
          </div>
        </section>
      ) : null}

      {tournee && tournee.passages.length > 0 ? (
        <div className="app-segment tr-filtres" role="group" aria-label="Filtrer">
          {(
            [
              ['afaire', `À faire (${bilan?.aFaire ?? 0})`],
              ['faits', `Faits (${bilan?.faits ?? 0})`],
              ['tous', 'Tous'],
            ] as Array<[Filtre, string]>
          ).map(([valeur, libelle]) => (
            <button
              key={valeur}
              className={`app-segment__option${filtre === valeur ? ' app-segment__option--actif' : ''}`}
              aria-pressed={filtre === valeur}
              onClick={() => setFiltre(valeur)}
            >
              {libelle}
            </button>
          ))}
        </div>
      ) : null}

      {chargement && !tournee ? <Chargeur><SqueletteListe n={3} /></Chargeur> : null}

      {tournee && tournee.passages.length === 0 && !sansEquipe ? (
        <p className="app-vide">
          {estAujourdhui
            ? 'Aucun passage prévu aujourd’hui. Le superviseur prépare la tournée depuis le back-office.'
            : 'Aucun passage ce jour-là.'}
        </p>
      ) : null}

      {tournee && tournee.passages.length > 0 && visibles.length === 0 ? (
        <p className="app-vide">
          {filtre === 'afaire' ? 'Tous les passages sont faits. Bravo !' : 'Rien à afficher ici.'}
        </p>
      ) : null}

      <ul className="tr-liste">
        {visibles.map((p) => (
          <li key={p.id}>
            <CartePassage
              ctx={ctx}
              passage={p}
              ouvert={ouvert === p.id}
              afficherEquipe={estChef && !equipeId}
              onOuvrir={() => setOuvert(ouvert === p.id ? null : p.id)}
              natures={tournee?.natures ?? []}
              onEnregistrer={(resultat, details) => enregistrer(p, resultat, details)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function CartePassage({
  ctx,
  passage: p,
  ouvert,
  afficherEquipe,
  onOuvrir,
  natures,
  onEnregistrer,
}: {
  ctx: ContexteTerrain;
  passage: PassageTerrain;
  ouvert: boolean;
  afficherEquipe: boolean;
  onOuvrir: () => void;
  natures: NatureTerrain[];
  onEnregistrer: (resultat: Resultat, details: DetailsEvacuation) => Promise<boolean>;
}) {
  const m = p.menage;
  const verrouille = p.statut === 'VALIDE';
  // Faire payer le passage sur place (Mobile Money sur le téléphone de l'abonné) ; payé : on le cache.
  const [payer, setPayer] = useState(false);
  const [paye, setPaye] = useState(false);

  return (
    <article className={`tr-passage tr-passage--${p.statut.toLowerCase()}`}>
      <header className="tr-passage__tete">
        <div className="tr-passage__qui">
          <PhotoAbonne nom={m.nom} photo={m.photo} />
          <div>
          <h2>{m.nom}</h2>
          <p className="tr-passage__code">
            {m.code}
            {afficherEquipe ? ` · ${p.equipe.nom}` : ''}
            {p.demande ? ` · demande ${p.demande}` : ''}
          </p>
          </div>
        </div>
        <Etat statut={p.statut === 'REFUSE' ? 'ECHEC' : p.statut} libelle={STATUT[p.statut]} />
      </header>

      <p className="tr-passage__adresse">
        {avenueLisible(m.avenue)}, n° {m.parcelle} · {m.commune.nom}
      </p>
      {m.repere ? <p className="tr-passage__repere">Repère : {m.repere}</p> : null}
      {p.naturesDemandees?.length ? (
        <p className="tr-passage__signale">
          L’abonné a signalé : <strong>{p.naturesDemandees.map((id) => natures.find((n) => n.id === id)?.nomFr).filter(Boolean).join(', ')}</strong>
        </p>
      ) : null}

      {p.statut === 'REFUSE' ? (
        <p className="tr-passage__alerte">Le superviseur a refusé ce passage. Merci de le refaire.</p>
      ) : null}

      {p.resultat ? (
        <p className="tr-passage__resultat">
          {RESULTAT_PASSAGE[p.resultat]}
          {p.resultat === 'COLLECTE' && p.nbSacs ? ` · ${p.nbSacs} sac${p.nbSacs > 1 ? 's' : ''}` : ''}
          {p.resultat === 'COLLECTE' && p.natures?.length
            ? ` · ${p.natures.map((id) => natures.find((n) => n.id === id)?.nomFr).filter(Boolean).join(', ')}`
            : ''}
          {p.enAttente ? <span className="tr-passage__attente"> · à envoyer</span> : null}
        </p>
      ) : null}

      <div className="tr-passage__actions">
        <a className="tr-bouton-appel" href={`tel:${m.telephone}`} aria-label={`Appeler ${m.nom}`}>
          <IconeApp nom="telephone" taille={20} />
          Appeler
        </a>
        {!verrouille ? (
          <button className="bouton bouton--principal tr-passage__saisir" onClick={onOuvrir} aria-expanded={ouvert}>
            {p.statut === 'A_FAIRE' || p.statut === 'REFUSE' ? 'Évacuer' : 'Modifier'}
          </button>
        ) : (
          <span className="tr-passage__verrou">Validé par le superviseur</span>
        )}
      </div>

      {p.aPayer && !paye ? (
        payer ? (
          <FairePayer
            abonne={{ code: m.code, nom: m.nom, telephone: m.telephone }}
            demandeId={p.aPayer.demandeId}
            montant={p.aPayer.cout}
            libelle={`Faire payer le passage (${formaterPrix(p.aPayer.cout)})`}
            onFini={(ok) => ok && setPaye(true)}
            onFermer={() => setPayer(false)}
          />
        ) : (
          <div className="tr-passage__a-payer">
            <span>
              Passage à payer : <strong>{formaterPrix(p.aPayer.cout)}</strong>
            </span>
            <button type="button" className="bouton bouton--secondaire" onClick={() => setPayer(true)}>
              Faire payer (Mobile Money)
            </button>
          </div>
        )
      ) : paye ? (
        <p className="tr-passage__paye">Passage payé.</p>
      ) : null}

      <PositionPassage ctx={ctx} menage={m} />

      {ouvert && !verrouille ? <FormulaireResultat passage={p} natures={natures} onEnregistrer={onEnregistrer} onAnnuler={onOuvrir} /> : null}
    </article>
  );
}

function FormulaireResultat({
  passage,
  natures,
  onEnregistrer,
  onAnnuler,
}: {
  passage: PassageTerrain;
  natures: NatureTerrain[];
  onEnregistrer: (resultat: Resultat, details: DetailsEvacuation) => Promise<boolean>;
  onAnnuler: () => void;
}) {
  const [resultat, setResultat] = useState<Resultat | null>(passage.resultat);
  const [sacs, setSacs] = useState(passage.nbSacs ?? 1);
  // Seules les natures encore proposées restent cochées.
  const [choisies, setChoisies] = useState<string[]>((passage.natures ?? []).filter((id) => natures.some((n) => n.id === id)));
  const basculer = (id: string) => setChoisies(choisies.includes(id) ? choisies.filter((x) => x !== id) : [...choisies, id]);
  const [poids, setPoids] = useState(passage.poidsKg != null ? String(passage.poidsKg).replace('.', ',') : '');
  const [tri, setTri] = useState<'' | 'TRIES' | 'EN_VRAC'>(passage.tri ?? '');
  const [photos, setPhotos] = useState<{ avant: string; apres: string }>({ avant: passage.photoAvant ?? '', apres: passage.photoApres ?? '' });
  const [occupe, setOccupe] = useState(false);
  const poidsNombre = poids.trim() ? Number(poids.replace(',', '.')) : null;
  const poidsInvalide = poidsNombre !== null && (!Number.isFinite(poidsNombre) || poidsNombre < 0 || poidsNombre > 20000);

  async function valider(event: React.FormEvent) {
    event.preventDefault();
    if (!resultat || occupe || poidsInvalide) return;
    setOccupe(true);
    const collecte = resultat === 'COLLECTE';
    const ok = await onEnregistrer(resultat, {
      ...(collecte ? { nbSacs: sacs, natures: choisies, poidsKg: poidsNombre, tri: tri || null } : {}),
      ...(photos.avant ? { photoAvant: photos.avant } : {}),
      ...(photos.apres ? { photoApres: photos.apres } : {}),
    });
    // En cas de succès, la carte se referme : rien à remettre à jour ici.
    if (!ok) setOccupe(false);
  }

  return (
    <form className="tr-formulaire" onSubmit={valider}>
      <fieldset className="app-choix">
        <legend>Que s’est-il passé ?</legend>
        {CHOIX.map((c) => (
          <Fragment key={c.resultat}>
            <label className={`app-option${resultat === c.resultat ? ' app-option--active' : ''}`}>
              <input
                type="radio"
                name={`resultat-${passage.id}`}
                value={c.resultat}
                checked={resultat === c.resultat}
                onChange={() => setResultat(c.resultat)}
              />
              <span className="app-option__texte">
                <strong>{RESULTAT_PASSAGE[c.resultat]}</strong>
                {c.aide ? <span>{c.aide}</span> : null}
              </span>
            </label>
            {c.resultat === 'COLLECTE' && resultat === 'COLLECTE' ? (
        <div className="tr-sacs" role="group" aria-label="Nombre de sacs">
          <span className="tr-sacs__libelle">Nombre de sacs</span>
          <button type="button" className="tr-sacs__bouton" onClick={() => setSacs(Math.max(1, sacs - 1))} aria-label="Un sac de moins" disabled={sacs <= 1}>
            <IconeApp nom="moins" taille={26} />
          </button>
          <input
            className="tr-sacs__valeur"
            inputMode="numeric"
            aria-label="Nombre de sacs"
            value={sacs}
            onChange={(e) => {
              const n = Number.parseInt(e.target.value.replace(/\D/g, ''), 10);
              setSacs(Number.isFinite(n) ? Math.min(Math.max(n, 1), 200) : 1);
            }}
          />
          <button type="button" className="tr-sacs__bouton" onClick={() => setSacs(Math.min(200, sacs + 1))} aria-label="Un sac de plus">
            <IconeApp nom="plus" taille={26} />
          </button>
        </div>
            ) : null}
            {c.resultat === 'COLLECTE' && resultat === 'COLLECTE' && natures.length > 0 ? (
        <fieldset className="tr-natures">
          <legend>Nature des déchets <span>(cochez tout ce qui a été ramassé)</span></legend>
          <div className="tr-natures__liste">
            {natures.map((n) => (
              <label key={n.id} className={`tr-nature${choisies.includes(n.id) ? ' tr-nature--active' : ''}`} title={n.descriptionFr ?? undefined}>
                <input type="checkbox" checked={choisies.includes(n.id)} onChange={() => basculer(n.id)} />
                {n.nomFr}
              </label>
            ))}
          </div>
        </fieldset>
            ) : null}
            {c.resultat === 'COLLECTE' && resultat === 'COLLECTE' ? (
        <div className="tr-evacuation">
          <div className="champ">
            <label htmlFor={`poids-${passage.id}`}>Poids en kg (facultatif, estimé ou pesé)</label>
            <input id={`poids-${passage.id}`} inputMode="decimal" value={poids} onChange={(e) => setPoids(e.target.value.replace(/[^\d.,]/g, '').slice(0, 8))} placeholder="Ex. : 25" aria-invalid={poidsInvalide} />
            {poidsInvalide ? <p className="app-erreur">Poids invalide.</p> : null}
          </div>
          <fieldset className="tr-natures">
            <legend>Les déchets étaient</legend>
            <div className="tr-natures__liste">
              {(
                [
                  ['TRIES', 'Triés'],
                  ['EN_VRAC', 'En vrac'],
                ] as const
              ).map(([k, v]) => (
                <label key={k} className={`tr-nature${tri === k ? ' tr-nature--active' : ''}`}>
                  <input type="radio" name={`tri-${passage.id}`} checked={tri === k} onChange={() => setTri(tri === k ? '' : k)} onClick={() => tri === k && setTri('')} />
                  {v}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
            ) : null}
          </Fragment>
        ))}
      </fieldset>

      {resultat ? <PhotosEvacuation photos={photos} onChange={setPhotos} /> : null}

      <div className="tr-formulaire__boutons">
        <button type="button" className="bouton bouton--secondaire" onClick={onAnnuler} disabled={occupe}>
          Annuler
        </button>
        <button className="bouton bouton--principal" disabled={!resultat || occupe}>
          {occupe ? 'Envoi…' : 'Enregistrer l’évacuation'}
        </button>
      </div>
    </form>
  );
}

/**
 * Photos avant / après (facultatives) : envoyées tout de suite, elles demandent du réseau.
 * Sans réseau, on le dit et l'évacuation s'enregistre quand même sans photo.
 */
function PhotosEvacuation({ photos, onChange }: { photos: { avant: string; apres: string }; onChange: (p: { avant: string; apres: string }) => void }) {
  const [envoi, setEnvoi] = useState<'avant' | 'apres' | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function choisir(cle: 'avant' | 'apres', event: React.ChangeEvent<HTMLInputElement>) {
    const fichier = event.target.files?.[0];
    event.target.value = '';
    if (!fichier) return;
    if (!TYPES_IMAGE.includes(fichier.type)) return setErreur('Choisissez une photo JPEG, PNG ou WebP.');
    if (fichier.size > IMAGE_MAX) return setErreur('Photo trop lourde (8 Mo au maximum).');
    setEnvoi(cle);
    setErreur(null);
    try {
      const signature = await appelerPersonnel<SignatureEnvoi>('/terrain/photos/signature', { methode: 'POST', corps: {} });
      const adresse = await envoyerVersCloudinary(fichier, signature);
      onChange({ ...photos, [cle]: adresse });
    } catch (e) {
      setErreur(
        e instanceof ErreurEnvoi && e.cause === 'reseau'
          ? 'Pas de réseau : la photo n’a pas pu partir. Vous pouvez enregistrer sans photo.'
          : texteErreurTerrain(e),
      );
    } finally {
      setEnvoi(null);
    }
  }

  return (
    <fieldset className="tr-photos">
      <legend>
        Photos <span>(facultatif)</span>
      </legend>
      <div className="tr-photos__liste">
        {(
          [
            ['avant', 'Avant'],
            ['apres', 'Après'],
          ] as const
        ).map(([cle, libelle]) => (
          <label key={cle} className={`tr-photo${photos[cle] ? ' tr-photo--prise' : ''}`}>
            {photos[cle] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageOptimisee(photos[cle], 240, 180)} alt={`Photo ${libelle.toLowerCase()}`} />
            ) : (
              <IconeApp nom="photo" taille={26} />
            )}
            <span>{envoi === cle ? 'Envoi…' : photos[cle] ? `${libelle} : changer` : `Photo ${libelle.toLowerCase()}`}</span>
            <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(e) => void choisir(cle, e)} disabled={envoi !== null} />
          </label>
        ))}
      </div>
      {erreur ? <p className="app-erreur" role="alert">{erreur}</p> : null}
    </fieldset>
  );
}

/**
 * Sous la carte d'un passage : l'itinéraire si l'entrée est connue, et enregistrer la position
 * devant la porte (la précision du téléphone doit être suffisante).
 */
function PositionPassage({ ctx, menage }: { ctx: ContexteTerrain; menage: PassageTerrain['menage'] }) {
  const [pos, setPos] = useState(
    menage.latitude != null && menage.longitude != null ? { latitude: menage.latitude, longitude: menage.longitude } : null,
  );
  const [occupe, setOccupe] = useState(false);
  async function enregistrer() {
    if (pos && !window.confirm(`Remplacer la position enregistrée de ${menage.nom} par celle de ce téléphone ?`)) return;
    setOccupe(true);
    try {
      const p = await positionDuTelephone({
        indisponible: 'Ce téléphone ne donne pas sa position.',
        refuse: 'La position est refusée : autorisez-la dans les réglages du navigateur.',
        delai: 'La position met trop de temps à venir. Sortez à découvert et réessayez.',
      });
      const r = await terrain<{ latitude: number; longitude: number }>(`/menages/${menage.id}/position`, {
        methode: 'PUT',
        corps: { latitude: p.latitude, longitude: p.longitude, precision: p.precision },
      });
      setPos({ latitude: r.latitude, longitude: r.longitude });
      ctx.annoncer(`Position de ${menage.nom} enregistrée (± ${Math.round(p.precision)} m).`, true);
    } catch (e) {
      ctx.annoncer(e instanceof ErreurApi ? texteErreurTerrain(e) : (e as Error).message);
    } finally {
      setOccupe(false);
    }
  }
  return (
    <div className="tr-passage__position">
      {pos ? (
        <a className="app-lien" href={lienItineraire(pos.latitude, pos.longitude)} target="_blank" rel="noreferrer">
          Itinéraire jusqu’à l’entrée
        </a>
      ) : (
        <span className="discret">Position pas encore enregistrée.</span>
      )}
      <button type="button" className="app-lien" onClick={() => void enregistrer()} disabled={occupe || !ctx.enLigne}>
        {occupe ? 'Position en cours…' : pos ? 'Mettre à jour la position' : 'Enregistrer la position ici'}
      </button>
    </div>
  );
}
