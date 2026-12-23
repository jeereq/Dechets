'use client';

import { useEffect, useState } from 'react';
import { g } from '@/lib/gestion-api';
import { trad, tradf } from '@/lib/i18n-gestion';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { ModaleFormulaire } from './Petits';

interface Candidat {
  id: string;
  code: string;
  nom: string;
  telephone: string;
  quartier: string | null;
  avenue: string;
  parcelle: string;
  equipe: { id: string; nom: string } | null;
  commune: { nom: string };
}

/**
 * Ajouter des abonnés à l'évacuation d'une équipe, un jour donné : ceux de l'équipe et de sa commune
 * sont proposés ; la recherche trouve n'importe quel abonné actif qui n'a pas encore de passage ce jour-là.
 */
export function AjoutPassages({
  ctx,
  date,
  equipe: equipeDonnee,
  equipes,
  onFermer,
  onFini,
}: {
  ctx: ContexteGestion;
  date: string;
  /** L'équipe, si on vient de son évacuation ; sinon on la choisit parmi `equipes`. */
  equipe?: { id: string; nom: string };
  equipes?: Array<{ id: string; nom: string }>;
  onFermer: () => void;
  onFini: () => void;
}) {
  const [saisie, setSaisie] = useState('');
  const [q, setQ] = useState('');
  const [choisis, setChoisis] = useState<Set<string>>(new Set());
  const { occupe, agir } = useAction(ctx);
  const [equipeId, setEquipeId] = useState(equipeDonnee?.id ?? '');
  const equipe = equipeDonnee ?? (equipes ?? []).find((e) => e.id === equipeId) ?? null;
  const { donnees, erreur } = useCharge<Candidat[]>(equipe ? `/tournees/${date}/${equipe.id}/candidats${q ? `?q=${encodeURIComponent(q)}` : ''}` : null, ctx);

  // Recherche lancée après une courte pause dans la frappe.
  useEffect(() => {
    const minuterie = setTimeout(() => setQ(saisie.trim()), 300);
    return () => clearTimeout(minuterie);
  }, [saisie]);

  const basculer = (id: string) =>
    setChoisis((x) => {
      const n = new Set(x);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const liste = donnees ?? [];
  const tousChoisis = liste.length > 0 && liste.every((c) => choisis.has(c.id));

  return (
    <ModaleFormulaire
      titre={equipe ? tradf('Ajouter des abonnés à l’évacuation de {0}', equipe.nom) : trad('Ajouter des abonnés à une évacuation')}
      aide={trad('Seuls les abonnés actifs qui n’ont pas encore de passage ce jour-là sont proposés. L’équipe les voit aussitôt dans son application.')}
      libelle={choisis.size ? tradf('Ajouter {0} abonné(s)', choisis.size) : trad('Ajouter')}
      large
      occupe={occupe}
      desactive={choisis.size === 0 || !equipe}
      onFermer={onFermer}
      onEnvoyer={() =>
        void agir(
          () => g<{ ajoutes: number }>(`/tournees/${date}/${equipe!.id}/passages`, { corps: { menageIds: [...choisis] } }),
          tradf('{0} abonné(s) ajouté(s) à l’évacuation.', choisis.size),
          onFini,
        )
      }
    >
      {!equipeDonnee ? (
        <label>
          {trad('Équipe')}
          <select className="gs-champ" value={equipeId} onChange={(e) => { setEquipeId(e.target.value); setChoisis(new Set()); }} required autoFocus>
            <option value="">{trad('Choisir…')}</option>
            {(equipes ?? []).map((e) => (
              <option key={e.id} value={e.id}>{e.nom}</option>
            ))}
          </select>
        </label>
      ) : null}
      <label>
        {trad('Chercher un abonné')}
        <input
          className="gs-champ"
          type="search"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          placeholder={trad('Nom, n°, avenue, quartier ou téléphone')}
          autoFocus={Boolean(equipeDonnee)}
          disabled={!equipe}
        />
      </label>
      {!equipe ? (
        <p className="gs-discret">{trad('Choisissez d’abord l’équipe.')}</p>
      ) : !donnees ? (
        <p className="gs-discret">{erreur ? trad('Impossible de charger les abonnés.') : trad('Chargement…')}</p>
      ) : liste.length === 0 ? (
        <p className="gs-discret">{q ? trad('Aucun abonné actif sans passage ce jour ne correspond.') : trad('Tous les abonnés de cette équipe et de sa commune ont déjà un passage ce jour-là. Cherchez un autre abonné.')}</p>
      ) : (
        <>
          <div className="gt-ajout__tete">
            <span className="gs-discret">{q ? tradf('{0} résultat(s)', liste.length) : trad('Abonnés de l’équipe et de sa commune')}</span>
            <button
              type="button"
              className="gs-lien"
              onClick={() => setChoisis((x) => (tousChoisis ? new Set([...x].filter((id) => !liste.some((c) => c.id === id))) : new Set([...x, ...liste.map((c) => c.id)])))}
            >
              {tousChoisis ? trad('Tout décocher') : trad('Tout cocher')}
            </button>
          </div>
          <ul className="gt-ajout">
            {liste.map((c) => (
              <li key={c.id}>
                <label className="gt-ajout__ligne">
                  <input type="checkbox" checked={choisis.has(c.id)} onChange={() => basculer(c.id)} />
                  <span>
                    <strong>{c.nom}</strong> <span className="gs-discret">{c.code}</span>
                    <span className="gs-discret gt-ajout__adresse">
                      {c.avenue}, {c.parcelle}
                      {c.quartier ? ` · ${c.quartier}` : ''} · {c.commune.nom}
                      {c.equipe && c.equipe.id !== equipe.id ? ` · ${tradf('équipe {0}', c.equipe.nom)}` : ''}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </ModaleFormulaire>
  );
}
