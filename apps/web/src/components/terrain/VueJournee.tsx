'use client';

import { useCallback, useEffect, useState } from 'react';
import { Chargeur, Squelette, SqueletteListe } from '@/components/Squelette';
import { texteErreurTerrain, terrain } from '@/lib/terrain-api';
import { IconeApp } from '../espace/IconesApp';
import { ROLE_AFFECTATION, TYPE_VEHICULE } from '../gestion/libelles';
import { jourLong, type ContexteTerrain } from './contexte';

interface Journee {
  date: string;
  etiquette: 'aujourdhui' | 'demain';
  affectation: null | {
    equipe: { id: string; nom: string; commune: string | null };
    role: 'SUPERVISEUR' | 'CHAUFFEUR' | 'EBOUEUR';
    vehicule: { nom: string; type: 'CAMION' | 'TRICYCLE'; plaque: string | null } | null;
    collegues: Array<{ id: string; nom: string; telephone: string; role: 'SUPERVISEUR' | 'CHAUFFEUR' | 'EBOUEUR' }>;
  };
}

/** Aujourd'hui et demain : mon équipe, mon véhicule, mes collègues (dès que le superviseur a publié). */
export function VueJournee({ ctx }: { ctx: ContexteTerrain }) {
  const [jours, setJours] = useState<Journee[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const { expirer, versionDonnees } = ctx;

  const charger = useCallback(() => {
    setErreur(null);
    terrain<{ jours: Journee[] }>('/ma-journee')
      .then((d) => setJours(d.jours))
      .catch((e) => {
        if (e?.statut === 401) expirer();
        else setErreur(texteErreurTerrain(e));
      });
  }, [expirer]);

  useEffect(charger, [charger, versionDonnees]);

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

  return (
    <div className="app-page">
      <h1 className="app-page__titre">Ma journée</h1>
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
    </div>
  );
}
