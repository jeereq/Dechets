'use client';

import { useState } from 'react';
import { g, type EquipementsGestion, type MembrePersonnel } from '@/lib/gestion-api';
import { Apercu, ChampUnite, ChoixCartes } from './ChampsFormulaire';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { CATEGORIE_EQUIPEMENT, dateFr, POSTES } from './libelles';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, Personne, Vide, usePageLocale } from './Petits';

type Type = EquipementsGestion['types'][number];
type Categorie = 'EPI' | 'OUTIL';

const CATEGORIES: Array<{ id: Categorie; titre: string; detail: string }> = [
  { id: 'EPI', titre: 'Protection', detail: 'Gilet, gants, bottes, masque, casque' },
  { id: 'OUTIL', titre: 'Outil', detail: 'Pelle, balai, râteau, bac, brouette' },
];

/** Créer ou modifier une sorte d'équipement du stock. */
function FormulaireType({ ctx, type, onFermer, onFini }: { ctx: ContexteGestion; type: Type | null; onFermer: () => void; onFini: (e: EquipementsGestion) => void }) {
  const { occupe, agir } = useAction(ctx);
  const [s, setS] = useState({ nom: type?.nom ?? '', categorie: (type?.categorie ?? 'EPI') as Categorie, total: type ? String(type.quantiteTotale) : '' });
  const total = Number(s.total || 0);
  const trop = type ? total < type.enDotation : false;

  return (
    <ModaleFormulaire
      titre={type ? `Modifier « ${type.nom} »` : 'Nouvel équipement'}
      aide={type ? 'Changez le total quand vous achetez de nouvelles pièces.' : 'Ajoutez une sorte de pièce et la quantité que BENIME possède.'}
      libelle={type ? 'Enregistrer' : 'Ajouter au stock'}
      occupe={occupe}
      desactive={s.nom.trim().length < 2 || trop}
      onFermer={onFermer}
      onEnvoyer={() => {
        const corps = { nom: s.nom, categorie: s.categorie, quantiteTotale: total };
        let etat: EquipementsGestion | null = null;
        void agir(
          async () => {
            etat = await g<EquipementsGestion>(type ? `/equipements/types/${type.id}` : '/equipements/types', { methode: type ? 'PATCH' : 'POST', corps });
          },
          type ? 'Équipement enregistré.' : `« ${s.nom} » ajouté au stock.`,
          () => etat && onFini(etat),
        );
      }}
    >
      <ChoixCartes legende="Catégorie" valeur={s.categorie} onChange={(c) => setS({ ...s, categorie: c })} colonnes={2} options={CATEGORIES} />
      <div className="gs-modale__deux">
        <label>
          Nom
          <input className="gs-champ" value={s.nom} onChange={(e) => setS({ ...s, nom: e.target.value })} required minLength={2} maxLength={40} placeholder={s.categorie === 'EPI' ? 'Gilet' : 'Pelle'} autoFocus />
        </label>
        <ChampUnite
          libelle="Quantité possédée"
          unite="pièces"
          valeur={s.total}
          onChange={(x) => setS({ ...s, total: x })}
          max={5}
          aide={type ? `${type.enDotation} remise(s) en ce moment : le total ne peut pas être plus bas.` : undefined}
        />
      </div>
      {type ? (
        <Apercu>
          {trop ? (
            <>Total trop bas : <strong>{type.enDotation}</strong> pièce(s) sont chez des personnes.</>
          ) : (
            <>Il restera <strong>{Math.max(0, total - type.enDotation)}</strong> pièce(s) disponible(s) en stock.</>
          )}
        </Apercu>
      ) : null}
    </ModaleFormulaire>
  );
}

/** Remettre une pièce à une personne, nommément. */
function FormulaireRemise({
  ctx,
  etat,
  personnel,
  onFermer,
  onFini,
}: {
  ctx: ContexteGestion;
  etat: EquipementsGestion;
  personnel: MembrePersonnel[];
  onFermer: () => void;
  onFini: (e: EquipementsGestion) => void;
}) {
  const { occupe, agir } = useAction(ctx);
  const [s, setS] = useState({ typeId: '', personnelId: '', quantite: '1' });
  const type = etat.types.find((t) => t.id === s.typeId);
  const quantite = Number(s.quantite || 0);
  const deja = etat.dotations.filter((d) => d.personne.id === s.personnelId);
  const postes = ['CHAUFFEUR', 'EBOUEUR', 'SUPERVISEUR', 'RECOUVREMENT'] as const;
  const trop = type ? quantite > type.disponible : false;

  return (
    <ModaleFormulaire
      titre="Remettre un équipement"
      aide="La pièce sort du stock disponible jusqu’à ce qu’elle soit rendue. La personne confirme la réception sur son téléphone."
      libelle="Remettre"
      occupe={occupe}
      desactive={!s.typeId || !s.personnelId || quantite < 1 || trop}
      onFermer={onFermer}
      onEnvoyer={() => {
        let e: EquipementsGestion | null = null;
        void agir(
          async () => {
            e = await g<EquipementsGestion>('/equipements/dotations', { corps: { typeId: s.typeId, personnelId: s.personnelId, quantite } });
          },
          'Équipement remis. La personne le confirmera depuis son téléphone.',
          () => e && onFini(e),
        );
      }}
    >
      <div className="gs-modale__deux">
        <label>
          À qui
          <select className="gs-champ" value={s.personnelId} onChange={(e) => setS({ ...s, personnelId: e.target.value })} required autoFocus>
            <option value="">Choisir…</option>
            {postes.map((p) => {
              const gens = personnel.filter((x) => x.actif && x.poste === p);
              return gens.length ? (
                <optgroup key={p} label={POSTES[p]}>
                  {gens.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
                </optgroup>
              ) : null;
            })}
          </select>
        </label>
        <label>
          Équipement
          <select className="gs-champ" value={s.typeId} onChange={(e) => setS({ ...s, typeId: e.target.value })} required>
            <option value="">Choisir…</option>
            {CATEGORIES.map((c) => (
              <optgroup key={c.id} label={c.titre}>
                {etat.types.filter((t) => t.categorie === c.id).map((t) => (
                  <option key={t.id} value={t.id} disabled={t.disponible < 1}>
                    {t.nom} · {t.disponible} disponible{t.disponible > 1 ? 's' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <ChampUnite libelle="Quantité" unite="pièces" valeur={s.quantite} onChange={(x) => setS({ ...s, quantite: x })} max={3} />
      <Apercu>
        {type ? (
          trop ? (
            <>Seulement <strong>{type.disponible}</strong> {type.nom.toLowerCase()} disponible(s).</>
          ) : (
            <>Il restera <strong>{type.disponible - quantite}</strong> {type.nom.toLowerCase()} en stock.</>
          )
        ) : (
          'Choisissez la personne et l’équipement.'
        )}
        {s.personnelId ? (
          <>
            <br />
            {deja.length ? `A déjà : ${deja.map((d) => `${d.quantite > 1 ? `${d.quantite} × ` : ''}${d.type}`).join(', ')}.` : 'Aucun équipement remis à cette personne pour l’instant.'}
          </>
        ) : null}
      </Apercu>
    </ModaleFormulaire>
  );
}

/** Équipements : le stock par sorte de pièce, puis ce qui a été remis à chaque personne. */
export function OngletEquipements({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<EquipementsGestion>('/equipements', ctx);
  const { donnees: personnel } = useCharge<MembrePersonnel[]>('/personnel', ctx);
  const [liste, setListe] = useState<EquipementsGestion | null>(null);
  const { occupe, agir } = useAction(ctx);
  const [modale, setModale] = useState<{ quoi: 'type'; type: Type | null } | { quoi: 'remise' } | null>(null);
  const etat = liste ?? donnees;
  const { visibles: typesVisibles, barre: typesBarre } = usePageLocale(etat?.types);
  const { visibles: remisesVisibles, barre: remisesBarre } = usePageLocale(etat?.dotations);


  if (!etat) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />;
  const maj = (e: EquipementsGestion) => {
    setListe(e);
    setModale(null);
  };

  return (
    <>
      <section className="gs-panneau gs-theme">
        <header className="gs-theme__tete gs-theme__tete--actions">
          <div>
            <h2>Stock</h2>
            <p className="gs-discret">Ce que BENIME possède, et ce qui reste disponible. Une pièce perdue ou abîmée sort du stock ; une pièce rendue y revient.</p>
          </div>
          <BoutonAjout onClick={() => setModale({ quoi: 'type', type: null })}>Nouvel équipement</BoutonAjout>
        </header>
        {etat.types.length === 0 ? (
          <Vide icone="parc">Aucun équipement pour l’instant : ajoutez les gilets, gants, bottes, pelles… avec « Nouvel équipement ».</Vide>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr><th>Équipement</th><th>Catégorie</th><th className="gs-droite">Total</th><th className="gs-droite">Remis</th><th className="gs-droite">Disponible</th><th /></tr>
              </thead>
              <tbody>
                {typesVisibles.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.nom}</strong></td>
                    <td>{CATEGORIE_EQUIPEMENT[t.categorie]}</td>
                    <td className="gs-droite">{t.quantiteTotale}</td>
                    <td className="gs-droite">{t.enDotation}</td>
                    <td className="gs-droite">
                      <span className={`gs-etat gs-etat--${t.disponible === 0 ? 'ko' : t.disponible <= 2 ? 'attente' : 'ok'}`}>{t.disponible}</span>
                    </td>
                    <td className="gs-droite">
                      <div className="gs-devise__actions">
                        <button className="gs-bouton gs-bouton--petit" onClick={() => setModale({ quoi: 'type', type: t })}>Modifier</button>
                        <Confirmer
                          libelle="Supprimer"
                          question={`Supprimer « ${t.nom} » ?`}
                          occupe={occupe}
                          onConfirme={() => void agir(async () => setListe(await g<EquipementsGestion>(`/equipements/types/${t.id}`, { methode: 'DELETE' })), `« ${t.nom} » supprimé.`)}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {typesBarre}
      </section>

      <section className="gs-panneau gs-theme">
        <header className="gs-theme__tete gs-theme__tete--actions">
          <div>
            <h2>Remis aux personnes</h2>
            <p className="gs-discret">La personne confirme la réception depuis « Ma journée » sur son téléphone.</p>
          </div>
          <BoutonAjout onClick={() => setModale({ quoi: 'remise' })}>Remettre un équipement</BoutonAjout>
        </header>

        {etat.dotations.length === 0 ? (
          <Vide icone="equipe">Aucun équipement remis pour l’instant.</Vide>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr><th>Personne</th><th>Équipement</th><th className="gs-droite">Qté</th><th>Remis</th><th>Reçu</th><th>Clôturer</th></tr>
              </thead>
              <tbody>
                {remisesVisibles.map((d) => (
                  <tr key={d.id}>
                    <td><Personne nom={d.personne.nom} detail={POSTES[d.personne.poste as keyof typeof POSTES]} /></td>
                    <td>{d.type}</td>
                    <td className="gs-droite">{d.quantite}</td>
                    <td>{dateFr(d.remisLe)}</td>
                    <td>{d.confirmeLe ? <span className="gs-etat gs-etat--ok">Confirmé</span> : <span className="gs-etat gs-etat--attente">En attente</span>}</td>
                    <td>
                      <div className="gs-devise__actions gs-devise__actions--gauche">
                        {(['RENDU', 'PERDU', 'ABIME'] as const).map((issue) => (
                          <button
                            key={issue}
                            className={`gs-bouton gs-bouton--petit${issue === 'RENDU' ? '' : ' gs-bouton--danger'}`}
                            disabled={occupe}
                            onClick={() => void agir(async () => setListe(await g<EquipementsGestion>(`/equipements/dotations/${d.id}/cloturer`, { corps: { issue } })), issue === 'RENDU' ? 'Équipement rendu : de retour en stock.' : 'Équipement sorti du stock.')}
                          >
                            {issue === 'RENDU' ? 'Rendu' : issue === 'PERDU' ? 'Perdu' : 'Abîmé'}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {remisesBarre}
      </section>

      {modale?.quoi === 'type' ? <FormulaireType ctx={ctx} type={modale.type} onFermer={() => setModale(null)} onFini={maj} /> : null}
      {modale?.quoi === 'remise' ? <FormulaireRemise ctx={ctx} etat={etat} personnel={personnel ?? []} onFermer={() => setModale(null)} onFini={maj} /> : null}
    </>
  );
}
