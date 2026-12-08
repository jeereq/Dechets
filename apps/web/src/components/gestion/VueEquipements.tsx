'use client';

import { cliquable, Lignes, SectionDetail, Tiroir } from './Fiche';
import { useState } from 'react';
import { g, type EquipementsGestion, type MembrePersonnel } from '@/lib/gestion-api';
import { Apercu, ChampUnite, ChoixCartes } from './ChampsFormulaire';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { CATEGORIE_EQUIPEMENT, dateFr, POSTES } from './libelles';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, Personne, Vide, usePageLocale } from './Petits';
import { trad, tradf } from '@/lib/i18n-gestion';

type Type = EquipementsGestion['types'][number];
type Categorie = 'EPI' | 'OUTIL';

const CATEGORIES: Array<{ id: Categorie; titre: string; detail: string }> = [
  { id: 'EPI', titre: trad('Protection'), detail: trad('Gilet, gants, bottes, masque, casque') },
  { id: 'OUTIL', titre: trad('Outil'), detail: trad('Pelle, balai, râteau, bac, brouette') },
];

/** Créer ou modifier une sorte d'équipement du stock. */
function FormulaireType({ ctx, type, onFermer, onFini }: { ctx: ContexteGestion; type: Type | null; onFermer: () => void; onFini: (e: EquipementsGestion) => void }) {
  const { occupe, agir } = useAction(ctx);
  const [s, setS] = useState({ nom: type?.nom ?? '', categorie: (type?.categorie ?? 'EPI') as Categorie, total: type ? String(type.quantiteTotale) : '' });
  const total = Number(s.total || 0);
  const trop = type ? total < type.enDotation : false;

  return (
    <ModaleFormulaire
      titre={type ? tradf('Modifier « {0} »', type.nom) : trad('Nouvel équipement')}
      aide={type ? trad('Changez le total quand vous achetez de nouvelles pièces.') : trad('Ajoutez une sorte de pièce et la quantité que BENIME possède.')}
      libelle={type ? trad('Enregistrer') : trad('Ajouter au stock')}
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
          type ? trad('Équipement enregistré.') : tradf('« {0} » ajouté au stock.', s.nom),
          () => etat && onFini(etat),
        );
      }}
    >
      <ChoixCartes legende={trad('Catégorie')} valeur={s.categorie} onChange={(c) => setS({ ...s, categorie: c })} colonnes={2} options={CATEGORIES} />
      <div className="gs-modale__deux">
        <label>
          {trad('Nom')}
          <input className="gs-champ" value={s.nom} onChange={(e) => setS({ ...s, nom: e.target.value })} required minLength={2} maxLength={40} placeholder={s.categorie === 'EPI' ? trad('Gilet') : trad('Pelle')} autoFocus />
        </label>
        <ChampUnite
          libelle={trad('Quantité possédée')}
          unite={trad('pièces')}
          valeur={s.total}
          onChange={(x) => setS({ ...s, total: x })}
          max={5}
          aide={type ? tradf('{0} remise(s) en ce moment : le total ne peut pas être plus bas.', type.enDotation) : undefined}
        />
      </div>
      {type ? (
        <Apercu>
          {trop ? (
            <>{trad('Total trop bas :')}{' '}<strong>{type.enDotation}</strong> {trad('pièce(s) sont chez des personnes.')}</>
          ) : (
            <>{trad('Il restera')}{' '}<strong>{Math.max(0, total - type.enDotation)}</strong> {trad('pièce(s) disponible(s) en stock.')}</>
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
      titre={trad('Remettre un équipement')}
      aide={trad('La pièce sort du stock disponible jusqu’à ce qu’elle soit rendue. La personne confirme la réception sur son téléphone.')}
      libelle={trad('Remettre')}
      occupe={occupe}
      desactive={!s.typeId || !s.personnelId || quantite < 1 || trop}
      onFermer={onFermer}
      onEnvoyer={() => {
        let e: EquipementsGestion | null = null;
        void agir(
          async () => {
            e = await g<EquipementsGestion>('/equipements/dotations', { corps: { typeId: s.typeId, personnelId: s.personnelId, quantite } });
          },
          trad('Équipement remis. La personne le confirmera depuis son téléphone.'),
          () => e && onFini(e),
        );
      }}
    >
      <div className="gs-modale__deux">
        <label>
          {trad('À qui')}
          <select className="gs-champ" value={s.personnelId} onChange={(e) => setS({ ...s, personnelId: e.target.value })} required autoFocus>
            <option value="">{trad('Choisir…')}</option>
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
          {trad('Équipement')}
          <select className="gs-champ" value={s.typeId} onChange={(e) => setS({ ...s, typeId: e.target.value })} required>
            <option value="">{trad('Choisir…')}</option>
            {CATEGORIES.map((c) => (
              <optgroup key={c.id} label={c.titre}>
                {etat.types.filter((t) => t.categorie === c.id).map((t) => (
                  <option key={t.id} value={t.id} disabled={t.disponible < 1}>
                    {t.nom} · {t.disponible} {trad('disponible')}{t.disponible > 1 ? 's' : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <ChampUnite libelle={trad('Quantité')} unite={trad('pièces')} valeur={s.quantite} onChange={(x) => setS({ ...s, quantite: x })} max={3} />
      <Apercu>
        {type ? (
          trop ? (
            <>{trad('Seulement')}{' '}<strong>{type.disponible}</strong> {type.nom.toLowerCase()} {trad('disponible(s).')}</>
          ) : (
            <>{trad('Il restera')}{' '}<strong>{type.disponible - quantite}</strong> {type.nom.toLowerCase()} {trad('en stock.')}</>
          )
        ) : (
          trad('Choisissez la personne et l’équipement.')
        )}
        {s.personnelId ? (
          <>
            <br />
            {deja.length ? tradf('A déjà : {0}.', deja.map((d) => `${d.quantite > 1 ? `${d.quantite} × ` : ''}${d.type}`).join(', ')) : trad('Aucun équipement remis à cette personne pour l’instant.')}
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
  const [detail, setDetail] = useState<{ quoi: 'type' | 'remise'; id: string } | null>(null);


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
            <h2>{trad('Stock')}</h2>
            <p className="gs-discret">{trad('Ce que BENIME possède, et ce qui reste disponible. Une pièce perdue ou abîmée sort du stock ; une pièce rendue y revient.')}</p>
          </div>
          <BoutonAjout onClick={() => setModale({ quoi: 'type', type: null })}>{trad('Nouvel équipement')}</BoutonAjout>
        </header>
        {etat.types.length === 0 ? (
          <Vide icone="parc">{trad('Aucun équipement pour l’instant : ajoutez les gilets, gants, bottes, pelles… avec « Nouvel équipement ».')}</Vide>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr><th>{trad('Équipement')}</th><th>{trad('Catégorie')}</th><th className="gs-droite">{trad('Total')}</th><th className="gs-droite">{trad('Remis')}</th><th className="gs-droite">{trad('Disponible')}</th><th /></tr>
              </thead>
              <tbody>
                {typesVisibles.map((t) => (
                  <tr key={t.id} className="gs-cliquable" {...cliquable(() => setDetail({ quoi: 'type', id: t.id }), tradf('Voir le détail de « {0} »', t.nom))}>
                    <td><strong>{t.nom}</strong></td>
                    <td>{CATEGORIE_EQUIPEMENT[t.categorie]}</td>
                    <td className="gs-droite">{t.quantiteTotale}</td>
                    <td className="gs-droite">{t.enDotation}</td>
                    <td className="gs-droite">
                      <span className={`gs-etat gs-etat--${t.disponible === 0 ? 'ko' : t.disponible <= 2 ? 'attente' : 'ok'}`}>{t.disponible}</span>
                    </td>
                    <td className="gs-droite">
                      <div className="gs-devise__actions">
                        <button className="gs-bouton gs-bouton--petit" onClick={() => setModale({ quoi: 'type', type: t })}>{trad('Modifier')}</button>
                        <Confirmer
                          libelle={trad('Supprimer')}
                          question={tradf('Supprimer « {0} » ?', t.nom)}
                          occupe={occupe}
                          onConfirme={() => void agir(async () => setListe(await g<EquipementsGestion>(`/equipements/types/${t.id}`, { methode: 'DELETE' })), tradf('« {0} » supprimé.', t.nom))}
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
            <h2>{trad('Remis aux personnes')}</h2>
            <p className="gs-discret">{trad('La personne confirme la réception depuis « Ma journée » sur son téléphone.')}</p>
          </div>
          <BoutonAjout onClick={() => setModale({ quoi: 'remise' })}>{trad('Remettre un équipement')}</BoutonAjout>
        </header>

        {etat.dotations.length === 0 ? (
          <Vide icone="equipe">{trad('Aucun équipement remis pour l’instant.')}</Vide>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr><th>{trad('Personne')}</th><th>{trad('Équipement')}</th><th className="gs-droite">{trad('Qté')}</th><th>{trad('Remis')}</th><th>{trad('Reçu')}</th><th>{trad('Clôturer')}</th></tr>
              </thead>
              <tbody>
                {remisesVisibles.map((d) => (
                  <tr key={d.id} className="gs-cliquable" {...cliquable(() => setDetail({ quoi: 'remise', id: d.id }), trad('Voir le détail de la remise'))}>
                    <td><Personne nom={d.personne.nom} detail={POSTES[d.personne.poste as keyof typeof POSTES]} /></td>
                    <td>{d.type}</td>
                    <td className="gs-droite">{d.quantite}</td>
                    <td>{dateFr(d.remisLe)}</td>
                    <td>{d.confirmeLe ? <span className="gs-etat gs-etat--ok">{trad('Confirmé')}</span> : <span className="gs-etat gs-etat--attente">{trad('En attente')}</span>}</td>
                    <td>
                      <div className="gs-devise__actions gs-devise__actions--gauche">
                        {(['RENDU', 'PERDU', 'ABIME'] as const).map((issue) => (
                          <button
                            key={issue}
                            className={`gs-bouton gs-bouton--petit${issue === 'RENDU' ? '' : ' gs-bouton--danger'}`}
                            disabled={occupe}
                            onClick={() => void agir(async () => setListe(await g<EquipementsGestion>(`/equipements/dotations/${d.id}/cloturer`, { corps: { issue } })), issue === 'RENDU' ? trad('Équipement rendu : de retour en stock.') : trad('Équipement sorti du stock.'))}
                          >
                            {issue === 'RENDU' ? trad('Rendu') : issue === 'PERDU' ? trad('Perdu') : trad('Abîmé')}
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

      {(() => {
        if (detail?.quoi === 'type') {
          const t = etat.types.find((x) => x.id === detail.id);
          if (!t) return null;
          const chez = etat.dotations.filter((d) => d.type === t.nom);
          return (
            <Tiroir etiquette={trad('Détail de l’équipement')} titre={t.nom} sousTitre={CATEGORIE_EQUIPEMENT[t.categorie]} onFermer={() => setDetail(null)}>
              <Lignes
                lignes={[
                  [trad('Quantité totale'), String(t.quantiteTotale)],
                  [trad('Remis aux personnes'), String(t.enDotation)],
                  [trad('Disponible en stock'), String(t.disponible)],
                ]}
              />
              <SectionDetail
                titre={trad('Qui l’a en ce moment')}
                vide={trad('Personne ne l’a en ce moment.')}
                elements={chez.map((d) => (
                  <>
                    <strong>{d.personne.nom}</strong>{d.quantite > 1 ? ` · ${d.quantite}` : ''}
                    <span className="gs-discret">
                      {tradf('remis le {0}', dateFr(d.remisLe))} · {d.confirmeLe ? trad('réception confirmée') : trad('réception en attente')}
                    </span>
                  </>
                ))}
              />
            </Tiroir>
          );
        }
        if (detail?.quoi === 'remise') {
          const d = etat.dotations.find((x) => x.id === detail.id);
          if (!d) return null;
          const autres = etat.dotations.filter((x) => x.personne.id === d.personne.id && x.id !== d.id);
          return (
            <Tiroir
              etiquette={trad('Détail de la remise')}
              titre={d.type}
              sousTitre={d.personne.nom}
              etat={d.confirmeLe ? <span className="gs-etat gs-etat--ok">{trad('Confirmé')}</span> : <span className="gs-etat gs-etat--attente">{trad('En attente')}</span>}
              onFermer={() => setDetail(null)}
            >
              <Lignes
                lignes={[
                  [trad('Personne'), `${d.personne.nom} · ${POSTES[d.personne.poste as keyof typeof POSTES] ?? d.personne.poste}`],
                  [trad('Catégorie'), CATEGORIE_EQUIPEMENT[d.categorie]],
                  [trad('Quantité'), String(d.quantite)],
                  [trad('Remis le'), dateFr(d.remisLe)],
                  [trad('Réception confirmée le'), d.confirmeLe ? dateFr(d.confirmeLe) : trad('Pas encore')],
                  [trad('Note'), d.note],
                ]}
              />
              <SectionDetail
                titre={tradf('Ce que {0} a aussi', d.personne.nom)}
                vide={trad('Aucun autre équipement.')}
                elements={autres.map((x) => (
                  <>
                    <strong>{x.type}</strong>{x.quantite > 1 ? ` · ${x.quantite}` : ''}
                    <span className="gs-discret">{tradf('remis le {0}', dateFr(x.remisLe))}</span>
                  </>
                ))}
              />
            </Tiroir>
          );
        }
        return null;
      })()}
      {modale?.quoi === 'type' ? <FormulaireType ctx={ctx} type={modale.type} onFermer={() => setModale(null)} onFini={maj} /> : null}
      {modale?.quoi === 'remise' ? <FormulaireRemise ctx={ctx} etat={etat} personnel={personnel ?? []} onFermer={() => setModale(null)} onFini={maj} /> : null}
    </>
  );
}
