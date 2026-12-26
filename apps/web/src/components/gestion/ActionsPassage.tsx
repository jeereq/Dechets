'use client';

import { useState } from 'react';
import { g } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { ChampImage } from './ChampImage';
import { ChoixCartes } from './ChampsFormulaire';
import { ModaleFormulaire } from './Petits';
import { nomNature, type NatureDechet } from './VueNatures';
import { RESULTAT_PASSAGE } from './libelles';
import { trad, tradf } from '@/lib/i18n-gestion';

/**
 * Ce qu'un superviseur peut faire d'un passage : « Évacuer » à la place de l'équipe (à faire),
 * puis le valider ou le refuser (fait).
 */
export function ActionsPassage({ ctx, id, statut, nom, onFini }: { ctx: ContexteGestion; id: string; statut: string; nom?: string; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const [ouvert, setOuvert] = useState(false);

  if (statut === 'A_FAIRE') {
    return (
      <>
        <button className="gs-bouton gs-bouton--plein" onClick={() => setOuvert(true)}>
          {trad('Évacuer')}
        </button>
        {ouvert ? (
          <ModaleEvacuation
            ctx={ctx}
            id={id}
            nom={nom}
            onFermer={() => setOuvert(false)}
            onFini={() => {
              setOuvert(false);
              onFini();
            }}
          />
        ) : null}
      </>
    );
  }
  if (statut === 'FAIT') {
    return (
      <span className="gs-actions-ligne">
        <button className="gs-bouton gs-bouton--plein" disabled={occupe} onClick={() => void agir(() => g(`/passages/${id}/valider`, { corps: {} }), trad('Passage validé.'), onFini)}>
          {trad('Valider')}
        </button>
        <button className="gs-bouton gs-bouton--danger" disabled={occupe} onClick={() => void agir(() => g(`/passages/${id}/refuser`, { corps: {} }), trad('Passage refusé.'), onFini)}>
          {trad('Refuser')}
        </button>
      </span>
    );
  }
  return null;
}

type Tri = '' | 'TRIES' | 'EN_VRAC';

/**
 * « Évacuer » : ce que l'équipe a trouvé et emporté. Pour une collecte : sacs, natures, poids (kg, estimé
 * ou pesé), triés ou en vrac. Photos avant et après facultatives, quel que soit le résultat.
 */
function ModaleEvacuation({ ctx, id, nom, onFermer, onFini }: { ctx: ContexteGestion; id: string; nom?: string; onFermer: () => void; onFini: () => void }) {
  const { occupe, agir } = useAction(ctx);
  const { donnees: natures } = useCharge<NatureDechet[]>('/natures', ctx);
  const [resultat, setResultat] = useState('COLLECTE');
  const [sacs, setSacs] = useState('');
  const [poids, setPoids] = useState('');
  const [tri, setTri] = useState<Tri>('');
  const [choisies, setChoisies] = useState<string[]>([]);
  const [photoAvant, setPhotoAvant] = useState('');
  const [photoApres, setPhotoApres] = useState('');
  const collecte = resultat === 'COLLECTE';
  const poidsNombre = poids.trim() ? Number(poids.replace(',', '.')) : null;
  const poidsInvalide = poidsNombre !== null && (!Number.isFinite(poidsNombre) || poidsNombre < 0 || poidsNombre > 20000);

  return (
    <ModaleFormulaire
      titre={nom ? tradf('Évacuer chez {0}', nom) : trad('Évacuer')}
      aide={trad('Notez ce que l’équipe a trouvé et emporté. Les photos sont facultatives.')}
      libelle={trad('Enregistrer l’évacuation')}
      large
      occupe={occupe}
      desactive={poidsInvalide}
      onFermer={onFermer}
      onEnvoyer={() =>
        void agir(
          () =>
            g(`/passages/${id}/marquer`, {
              corps: {
                resultat,
                ...(collecte ? { nbSacs: sacs ? Number(sacs) : undefined, natures: choisies, poidsKg: poidsNombre, tri: tri || null } : {}),
                ...(photoAvant ? { photoAvant } : {}),
                ...(photoApres ? { photoApres } : {}),
              },
            }),
          trad('Évacuation enregistrée.'),
          onFini,
        )
      }
    >
      <ChoixCartes legende={trad('Résultat')} valeur={resultat} colonnes={3} onChange={setResultat} options={Object.entries(RESULTAT_PASSAGE).map(([k, v]) => ({ id: k, titre: v }))} />

      {collecte ? (
        <>
          <div className="gs-modale__deux">
            <label>
              {trad('Nombre de sacs')}
              <input className="gs-champ" inputMode="numeric" value={sacs} onChange={(e) => setSacs(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="3" />
            </label>
            <label>
              {trad('Poids (kg, estimé ou pesé)')}
              <input className="gs-champ" inputMode="decimal" value={poids} onChange={(e) => setPoids(e.target.value.replace(/[^\d.,]/g, '').slice(0, 8))} placeholder="25" aria-invalid={poidsInvalide} />
            </label>
          </div>
          <ChoixCartes<Tri>
            legende={trad('Les déchets étaient')}
            valeur={tri}
            colonnes={3}
            onChange={setTri}
            options={[
              { id: 'TRIES', titre: trad('Triés'), detail: trad('Séparés par l’abonné (plastiques, organiques…)') },
              { id: 'EN_VRAC', titre: trad('En vrac'), detail: trad('Tout mélangé') },
              { id: '', titre: trad('Non précisé') },
            ]}
          />
          {natures?.some((n) => n.actif) ? (
            <fieldset className="gs-natures-choix">
              <legend>{trad('Nature des déchets')}</legend>
              <div>
                {natures
                  .filter((n) => n.actif)
                  .map((n) => {
                    const coche = choisies.includes(n.id);
                    return (
                      <label key={n.id} className={`gs-puce-choix${coche ? ' gs-puce-choix--actif' : ''}`}>
                        <input type="checkbox" checked={coche} onChange={() => setChoisies(coche ? choisies.filter((x) => x !== n.id) : [...choisies, n.id])} />
                        {nomNature(n)}
                      </label>
                    );
                  })}
              </div>
            </fieldset>
          ) : null}
        </>
      ) : null}

      <div className="gs-modale__deux">
        <ChampImage libelle={trad('Photo avant (facultatif)')} valeur={photoAvant || null} onChange={setPhotoAvant} dossier="passages" />
        <ChampImage libelle={trad('Photo après (facultatif)')} valeur={photoApres || null} onChange={setPhotoApres} dossier="passages" />
      </div>
    </ModaleFormulaire>
  );
}
