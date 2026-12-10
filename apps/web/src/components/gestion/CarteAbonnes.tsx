'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { g, texteErreurGestion, type PointAbonne } from '@/lib/gestion-api';
import { trad, tradf } from '@/lib/i18n-gestion';
import { lienItineraire, positionDuTelephone } from '@/lib/geo';
import { useCharge, type ContexteGestion } from './contexte';
import { dateFr, STATUT_MENAGE } from './libelles';
import { Chargement, ModaleFormulaire } from './Petits';

/** La carte ne se charge que dans le navigateur (Leaflet a besoin de `window`). */
const Carte = dynamic(() => import('../carte/Carte').then((m) => m.Carte), {
  ssr: false,
  loading: () => <div className="carte" style={{ height: 420 }} aria-hidden="true" />,
});

/** Couleur d'un abonné sur la carte, selon son état. */
const COULEUR: Record<string, string> = { ACTIF: '#0f7a3d', A_VALIDER: '#d99a00', SUSPENDU: '#8a948d', RESILIE: '#b8403a' };

/** Tous les abonnés qui ont une position, avec les mêmes filtres que la liste. */
export function CarteAbonnes({
  ctx,
  statut,
  zone,
  onChoisir,
}: {
  ctx: ContexteGestion;
  statut: string;
  zone: string;
  onChoisir: (id: string) => void;
}) {
  const chemin = `/menages/carte?${new URLSearchParams({ ...(statut ? { statut } : {}), ...(zone ? { communeSlug: zone } : {}) })}`;
  const { donnees, erreur, recharger } = useCharge<{ points: PointAbonne[]; sansPosition: number }>(chemin, ctx);
  const points = useMemo(
    () =>
      (donnees?.points ?? []).map((p) => ({
        id: p.id,
        latitude: p.latitude,
        longitude: p.longitude,
        titre: `${p.nom} · ${p.code}`,
        detail: [`${p.avenue}, ${p.parcelle}`, p.equipe?.nom ?? trad('Sans équipe'), STATUT_MENAGE[p.statut]].filter(Boolean).join(' · '),
        couleur: COULEUR[p.statut],
      })),
    [donnees],
  );
  if (!donnees) return <Chargement erreur={erreur} onReessayer={recharger} />;
  return (
    <section className="gs-panneau" aria-label={trad('Carte des abonnés')}>
      <Carte points={points} onChoisir={onChoisir} hauteur={520} etiquette={trad('Carte des abonnés')} />
      <ul className="carte-legende">
        {(['ACTIF', 'A_VALIDER', 'SUSPENDU'] as const).map((s) => (
          <li key={s}>
            <i style={{ background: COULEUR[s] }} />
            {STATUT_MENAGE[s]}
          </li>
        ))}
        <li>{tradf('{0} sur la carte', donnees.points.length)}</li>
        {donnees.sansPosition ? <li><strong>{tradf('{0} sans position', donnees.sansPosition)}</strong></li> : null}
      </ul>
      <p className="gs-discret">
        {trad('Touchez un point pour ouvrir la fiche de l’abonné. Les positions sont relevées par les agents sur place, par les abonnés eux-mêmes, ou placées ici par le bureau.')}
      </p>
    </section>
  );
}

const SOURCE: Record<string, string> = {
  get AGENT() {
    return trad('relevée par un agent sur place');
  },
  get ABONNE() {
    return trad('donnée par l’abonné');
  },
  get BUREAU() {
    return trad('placée par le bureau');
  },
};

/** Dans la fiche abonné : la position, la carte, l'itinéraire, et la placer ou la corriger. */
export function PositionAbonne({
  ctx,
  m,
  onChange,
}: {
  ctx: ContexteGestion;
  m: { id: string; nom: string; latitude: number | null; longitude: number | null; positionLe: string | null; positionSource: string | null };
  onChange: () => void;
}) {
  const [edition, setEdition] = useState(false);
  const connue = m.latitude !== null && m.longitude !== null;
  return (
    <section className="gs-fiche-section">
      <h3>{trad('Position')}</h3>
      {connue ? (
        <>
          <Carte repere={{ latitude: m.latitude!, longitude: m.longitude! }} hauteur={200} zoom={17} etiquette={tradf('Position de {0}', m.nom)} />
          <p className="gs-discret">
            {m.positionSource ? SOURCE[m.positionSource] : null}
            {m.positionLe ? ` · ${dateFr(m.positionLe)}` : ''} · {m.latitude!.toFixed(5)}, {m.longitude!.toFixed(5)}
          </p>
        </>
      ) : (
        <p className="gs-discret">{trad('Pas encore de position. L’agent peut l’enregistrer sur place depuis l’application terrain.')}</p>
      )}
      <div className="gs-actions-ligne">
        {connue ? (
          <a className="gs-bouton" href={lienItineraire(m.latitude!, m.longitude!)} target="_blank" rel="noreferrer">
            {trad('Itinéraire')}
          </a>
        ) : null}
        {ctx.peut('abonnes.gerer') ? (
          <button type="button" className="gs-bouton" onClick={() => setEdition(true)}>
            {connue ? trad('Corriger sur la carte') : trad('Placer sur la carte')}
          </button>
        ) : null}
      </div>
      {edition ? (
        <PlacerSurCarte
          m={m}
          onFermer={() => setEdition(false)}
          onFini={() => {
            setEdition(false);
            onChange();
          }}
        />
      ) : null}
    </section>
  );
}

function PlacerSurCarte({
  m,
  onFermer,
  onFini,
}: {
  m: { id: string; nom: string; latitude: number | null; longitude: number | null };
  onFermer: () => void;
  onFini: () => void;
}) {
  const [pos, setPos] = useState(m.latitude !== null && m.longitude !== null ? { latitude: m.latitude, longitude: m.longitude } : null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  async function enregistrer(position: { latitude: number; longitude: number } | null) {
    setOccupe(true);
    setErreur(null);
    try {
      await g(`/menages/${m.id}`, { methode: 'PATCH', corps: { position } });
      onFini();
    } catch (e) {
      setErreur(texteErreurGestion(e));
      setOccupe(false);
    }
  }
  return (
    <ModaleFormulaire
      titre={tradf('Position de {0}', m.nom)}
      aide={trad('Touchez la carte à l’endroit de l’entrée, ou faites glisser le repère. Vous pouvez aussi prendre la position de cet appareil si vous êtes sur place.')}
      libelle={trad('Enregistrer la position')}
      onFermer={onFermer}
      onEnvoyer={() => (pos ? enregistrer(pos) : setErreur(trad('Placez d’abord le repère sur la carte.')))}
      occupe={occupe}
      large
    >
      <Carte
        repere={pos}
        onDeplacer={(latitude, longitude) => setPos({ latitude, longitude })}
        hauteur={380}
        zoom={pos ? 17 : 13}
        etiquette={trad('Placer l’abonné sur la carte')}
      />
      <div className="gs-actions-ligne">
        <button
          type="button"
          className="gs-bouton"
          onClick={() =>
            void positionDuTelephone({
              indisponible: trad('Cet appareil ne donne pas sa position.'),
              refuse: trad('La position a été refusée : autorisez-la dans le navigateur.'),
              delai: trad('La position met trop de temps à venir. Réessayez.'),
            })
              .then((p) => setPos({ latitude: p.latitude, longitude: p.longitude }))
              .catch((e: Error) => setErreur(e.message))
          }
        >
          {trad('Utiliser la position de cet appareil')}
        </button>
        {m.latitude !== null ? (
          <button type="button" className="gs-bouton gs-bouton--danger" disabled={occupe} onClick={() => void enregistrer(null)}>
            {trad('Effacer la position')}
          </button>
        ) : null}
      </div>
      {pos ? <p className="gs-discret">{pos.latitude.toFixed(5)}, {pos.longitude.toFixed(5)}</p> : null}
      {erreur ? <p className="gs-vide gs-vide--erreur" role="alert">{erreur}</p> : null}
    </ModaleFormulaire>
  );
}
