'use client';

import { useMemo, useState } from 'react';
import { g, texteErreurGestion } from '@/lib/gestion-api';
import { trad, tradf } from '@/lib/i18n-gestion';
import { useCharge, type ContexteGestion } from './contexte';
import { Chargement } from './Petits';

interface ElementSecteur {
  nom: string;
  abonnes: number;
  equipes: Array<{ id: string; nom: string }>;
}

const cle = (n: string) =>
  n
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`.,;:()-]/g, ' ')
    .replace(/^\s*(avenue|av|ave|quartier|qtr|q)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Le secteur d'une équipe dans sa commune : on coche des quartiers entiers et/ou des avenues
 * précises, tirés des adresses des abonnés (avec leur nombre) ; on peut aussi en ajouter un.
 * Rien de coché : l'équipe couvre toute la commune.
 */
export function ChoixSecteur({
  ctx,
  commune,
  equipeId,
  quartiers,
  avenues,
  onChange,
}: {
  ctx: ContexteGestion;
  commune: string;
  equipeId: string | null;
  quartiers: string[];
  avenues: string[];
  onChange: (s: { quartiers: string[]; avenues: string[] }) => void;
}) {
  const { donnees, erreur, recharger } = useCharge<{ quartiers: ElementSecteur[]; avenues: ElementSecteur[] }>(`/secteurs?commune=${commune}`, ctx);
  if (!donnees) return <Chargement erreur={erreur} onReessayer={recharger} />;
  return (
    <div className="gs-secteur">
      <p className="gs-discret">
        {quartiers.length + avenues.length === 0
          ? trad('Rien de coché : l’équipe couvre toute la commune.')
          : tradf('Secteur : {0} quartier(s) et {1} avenue(s).', quartiers.length, avenues.length)}
      </p>
      <ListeSecteur
        titre={trad('Quartiers entiers')}
        elements={donnees.quartiers}
        choisis={quartiers}
        equipeId={equipeId}
        onChange={(q) => onChange({ quartiers: q, avenues })}
        ajout={trad('Ajouter un quartier')}
      />
      <ListeSecteur
        titre={trad('Avenues')}
        elements={donnees.avenues}
        choisis={avenues}
        equipeId={equipeId}
        onChange={(a) => onChange({ quartiers, avenues: a })}
        ajout={trad('Ajouter une avenue')}
        recherche
      />
    </div>
  );
}

function ListeSecteur({
  titre,
  elements,
  choisis,
  equipeId,
  onChange,
  ajout,
  recherche,
}: {
  titre: string;
  elements: ElementSecteur[];
  choisis: string[];
  equipeId: string | null;
  onChange: (liste: string[]) => void;
  ajout: string;
  recherche?: boolean;
}) {
  const [filtre, setFiltre] = useState('');
  const [nouveau, setNouveau] = useState('');
  const coches = useMemo(() => new Set(choisis.map(cle)), [choisis]);
  // Les choix qui ne viennent pas des adresses (ajoutés à la main) restent visibles.
  const tous = useMemo(() => {
    const connus = new Set(elements.map((e) => cle(e.nom)));
    return [...elements, ...choisis.filter((c) => !connus.has(cle(c))).map((nom) => ({ nom, abonnes: 0, equipes: [] }))];
  }, [elements, choisis]);
  const f = cle(filtre);
  const visibles = f ? tous.filter((e) => cle(e.nom).includes(f)) : tous;

  const basculer = (nom: string, oui: boolean) =>
    onChange(oui ? [...choisis, nom] : choisis.filter((c) => cle(c) !== cle(nom)));

  return (
    <fieldset className="gs-secteur__liste">
      <legend>
        {titre} {choisis.length ? <span className="gs-discret">· {tradf('{0} choisi(s)', choisis.length)}</span> : null}
      </legend>
      {recherche && tous.length > 8 ? (
        <input className="gs-champ" type="search" value={filtre} onChange={(e) => setFiltre(e.target.value)} placeholder={trad('Filtrer…')} aria-label={tradf('Filtrer : {0}', titre)} />
      ) : null}
      {visibles.length === 0 ? (
        <p className="gs-discret">{trad('Aucune adresse d’abonné ici pour l’instant.')}</p>
      ) : (
        <ul>
          {visibles.map((e) => {
            const autres = e.equipes.filter((x) => x.id !== equipeId);
            return (
              <li key={e.nom}>
                <label>
                  <input type="checkbox" checked={coches.has(cle(e.nom))} onChange={(ev) => basculer(e.nom, ev.target.checked)} />
                  <span>{e.nom}</span>
                  <span className="gs-discret">{tradf('{0} abonné(s)', e.abonnes)}</span>
                  {autres.length ? <span className="gs-etat gs-etat--attente">{autres.map((x) => x.nom).join(', ')}</span> : null}
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <div className="gs-secteur__ajout">
        <input
          className="gs-champ"
          value={nouveau}
          onChange={(e) => setNouveau(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (nouveau.trim()) {
                basculer(nouveau.trim(), true);
                setNouveau('');
              }
            }
          }}
          placeholder={ajout}
          aria-label={ajout}
        />
        <button
          type="button"
          className="gs-bouton"
          disabled={!nouveau.trim()}
          onClick={() => {
            basculer(nouveau.trim(), true);
            setNouveau('');
          }}
        >
          {trad('Ajouter')}
        </button>
      </div>
    </fieldset>
  );
}

/** Dans le détail d'une équipe : rattacher les abonnés de son secteur (aperçu d'abord). */
export function RattacherSecteur({ equipe, onFini }: { equipe: { id: string; nom: string; commune: unknown }; onFini: () => void }) {
  const [apercu, setApercu] = useState<{ sansEquipe: number; autreEquipe: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  if (!equipe.commune) return null;
  async function lancer(remplacer: boolean | null) {
    setOccupe(true);
    setMessage(null);
    try {
      const r = await g<{ sansEquipe: number; autreEquipe: number; rattaches: number }>(`/equipes/${equipe.id}/rattacher`, {
        corps: remplacer === null ? { simuler: true } : { remplacer },
      });
      if (remplacer === null) setApercu(r);
      else {
        setApercu(null);
        setMessage(tradf('{0} abonné(s) rattaché(s) à {1}.', r.rattaches, equipe.nom));
        onFini();
      }
    } catch (e) {
      setMessage(texteErreurGestion(e));
    } finally {
      setOccupe(false);
    }
  }
  return (
    <section className="gs-detail__section">
      <h3>{trad('Abonnés du secteur')}</h3>
      {!apercu ? (
        <button type="button" className="gs-bouton" disabled={occupe} onClick={() => void lancer(null)}>
          {trad('Voir qui rattacher à cette équipe')}
        </button>
      ) : apercu.sansEquipe + apercu.autreEquipe === 0 ? (
        <p className="gs-discret">{trad('Tous les abonnés du secteur sont déjà dans cette équipe.')}</p>
      ) : (
        <>
          <p>
            {tradf('{0} abonné(s) du secteur sans équipe, {1} suivi(s) par une autre équipe.', apercu.sansEquipe, apercu.autreEquipe)}
          </p>
          <div className="gs-actions-ligne">
            {apercu.sansEquipe ? (
              <button type="button" className="gs-bouton gs-bouton--plein" disabled={occupe} onClick={() => void lancer(false)}>
                {tradf('Rattacher les {0} sans équipe', apercu.sansEquipe)}
              </button>
            ) : null}
            {apercu.autreEquipe ? (
              <button type="button" className="gs-bouton" disabled={occupe} onClick={() => void lancer(true)}>
                {tradf('Rattacher aussi les {0} d’une autre équipe', apercu.autreEquipe)}
              </button>
            ) : null}
          </div>
        </>
      )}
      {message ? <p className="gs-discret" role="status">{message}</p> : null}
    </section>
  );
}
