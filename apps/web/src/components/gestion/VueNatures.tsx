'use client';

import { useEffect, useState } from 'react';
import { g } from '@/lib/gestion-api';
import { langueGestion, trad, tradf } from '@/lib/i18n-gestion';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { BoutonAjout, Chargement, Confirmer, Etat, ModaleFormulaire } from './Petits';

export interface NatureDechet {
  id: string;
  nomFr: string;
  nomEn: string | null;
  descriptionFr: string | null;
  descriptionEn: string | null;
  ordre: number;
  actif: boolean;
  passages: number;
}

/** Le nom d'une nature dans la langue du back-office. */
export const nomNature = (n: { nomFr: string; nomEn: string | null }) => (langueGestion() === 'en' && n.nomEn ? n.nomEn : n.nomFr);

/** Les natures connues, pour afficher celles d'un passage (identifiants → noms). */
export function useNatures(ctx: ContexteGestion) {
  const { donnees } = useCharge<NatureDechet[]>('/natures', ctx);
  const parId = new Map((donnees ?? []).map((n) => [n.id, n]));
  return (ids: string[] | null | undefined) =>
    (ids ?? [])
      .map((id) => parId.get(id))
      .filter((n): n is NatureDechet => Boolean(n))
      .map(nomNature)
      .join(', ');
}

type Saisie = { nomFr: string; nomEn: string; descriptionFr: string; descriptionEn: string };
const VIDE: Saisie = { nomFr: '', nomEn: '', descriptionFr: '', descriptionEn: '' };

/** Réglages › Déchets : la liste que les équipes cochent à chaque collecte. */
export function CarteNatures({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<NatureDechet[]>('/natures', ctx);
  const [liste, setListe] = useState<NatureDechet[] | null>(null);
  const { occupe, agir } = useAction(ctx);
  const [fiche, setFiche] = useState<{ nature: NatureDechet | null; saisie: Saisie } | null>(null);

  useEffect(() => {
    if (donnees) setListe(donnees);
  }, [donnees]);
  if (!liste) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />;

  const ouvrir = (n: NatureDechet | null) =>
    setFiche({ nature: n, saisie: n ? { nomFr: n.nomFr, nomEn: n.nomEn ?? '', descriptionFr: n.descriptionFr ?? '', descriptionEn: n.descriptionEn ?? '' } : VIDE });
  const changer = (id: string, corps: object, message: string) =>
    void agir(async () => setListe(await g<NatureDechet[]>(`/natures/${id}`, { methode: 'PATCH', corps })), message);

  return (
    <div className="gs-panneau gs-theme gs-natures">
      <header className="gs-theme__tete">
        <h2>{trad('Nature des déchets collectés')}</h2>
        <p className="gs-discret">
          {trad('À chaque collecte, l’équipe coche les natures de déchets ramassées. Le rapport du mois en donne la répartition. Une nature masquée n’est plus proposée mais reste sur les anciens passages.')}
        </p>
      </header>

      <div className="gs-tableau-boite">
        <table className="gs-tableau">
          <thead>
            <tr>
              <th>{trad('Nature')}</th>
              <th>{trad('Description')}</th>
              <th className="gs-droite">{trad('Passages')}</th>
              <th>{trad('État')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {liste.map((n, i) => (
              <tr key={n.id} className={n.actif ? '' : 'gs-inactif'}>
                <td>
                  <strong>{n.nomFr}</strong>
                  {n.nomEn ? <span className="gs-discret gs-bloc">{n.nomEn}</span> : null}
                </td>
                <td className="gs-discret">{(langueGestion() === 'en' && n.descriptionEn) || n.descriptionFr || '—'}</td>
                <td className="gs-droite">{n.passages}</td>
                <td>
                  <Etat statut={n.actif ? 'ACTIF' : 'RESILIE'} libelle={n.actif ? trad('Proposée') : trad('Masquée')} />
                </td>
                <td className="gs-droite">
                  <span className="gs-actions-ligne">
                    <button type="button" className="gs-bouton gs-bouton--icone" disabled={Boolean(occupe) || i === 0} aria-label={tradf('Monter {0}', n.nomFr)} onClick={() => void agir(async () => setListe(await g<NatureDechet[]>(`/natures/${n.id}/deplacer`, { corps: { sens: 'haut' } })), trad('Ordre mis à jour.'))}>
                      ↑
                    </button>
                    <button type="button" className="gs-bouton gs-bouton--icone" disabled={Boolean(occupe) || i === liste.length - 1} aria-label={tradf('Descendre {0}', n.nomFr)} onClick={() => void agir(async () => setListe(await g<NatureDechet[]>(`/natures/${n.id}/deplacer`, { corps: { sens: 'bas' } })), trad('Ordre mis à jour.'))}>
                      ↓
                    </button>
                    <button type="button" className="gs-bouton" disabled={Boolean(occupe)} onClick={() => ouvrir(n)}>
                      {trad('Modifier')}
                    </button>
                    <button type="button" className="gs-bouton" disabled={Boolean(occupe)} onClick={() => changer(n.id, { actif: !n.actif }, n.actif ? tradf('{0} n’est plus proposée.', n.nomFr) : tradf('{0} est de nouveau proposée.', n.nomFr))}>
                      {n.actif ? trad('Masquer') : trad('Proposer')}
                    </button>
                    {n.passages === 0 ? (
                      <Confirmer
                        libelle={trad('Supprimer')}
                        question={tradf('Supprimer « {0} » ?', n.nomFr)}
                        occupe={Boolean(occupe)}
                        onConfirme={() => void agir(async () => setListe(await g<NatureDechet[]>(`/natures/${n.id}`, { methode: 'DELETE' })), tradf('{0} supprimée.', n.nomFr))}
                      />
                    ) : null}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="gs-theme__pied">
        <BoutonAjout onClick={() => ouvrir(null)}>{trad('Ajouter une nature')}</BoutonAjout>
      </div>

      {fiche ? (
        <ModaleFormulaire
          titre={fiche.nature ? fiche.nature.nomFr : trad('Ajouter une nature de déchets')}
          aide={trad('Le nom français est obligatoire ; l’anglais s’affiche pour les utilisateurs en anglais.')}
          libelle={fiche.nature ? trad('Enregistrer') : trad('Ajouter')}
          occupe={Boolean(occupe)}
          desactive={fiche.saisie.nomFr.trim().length < 2}
          onFermer={() => setFiche(null)}
          onEnvoyer={() => {
            const corps = fiche.saisie;
            void agir(
              async () => {
                setListe(await g<NatureDechet[]>(fiche.nature ? `/natures/${fiche.nature.id}` : '/natures', { methode: fiche.nature ? 'PATCH' : 'POST', corps }));
                setFiche(null);
              },
              fiche.nature ? tradf('{0} : mise à jour.', corps.nomFr) : tradf('{0} ajoutée.', corps.nomFr),
            );
          }}
        >
          <div className="gs-modale__deux">
            <label>
              {trad('Nom (français)')}
              <input className="gs-champ" value={fiche.saisie.nomFr} onChange={(e) => setFiche({ ...fiche, saisie: { ...fiche.saisie, nomFr: e.target.value } })} required minLength={2} maxLength={60} autoFocus placeholder={trad('Ex. : Déchets électroniques')} />
            </label>
            <label>
              {trad('Nom (anglais)')}
              <input className="gs-champ" value={fiche.saisie.nomEn} onChange={(e) => setFiche({ ...fiche, saisie: { ...fiche.saisie, nomEn: e.target.value } })} maxLength={60} placeholder="E-waste" />
            </label>
            <label>
              {trad('Description (français)')}
              <input className="gs-champ" value={fiche.saisie.descriptionFr} onChange={(e) => setFiche({ ...fiche, saisie: { ...fiche.saisie, descriptionFr: e.target.value } })} maxLength={200} placeholder={trad('Ex. : téléphones, piles, petits appareils')} />
            </label>
            <label>
              {trad('Description (anglais)')}
              <input className="gs-champ" value={fiche.saisie.descriptionEn} onChange={(e) => setFiche({ ...fiche, saisie: { ...fiche.saisie, descriptionEn: e.target.value } })} maxLength={200} />
            </label>
          </div>
        </ModaleFormulaire>
      ) : null}
    </div>
  );
}
