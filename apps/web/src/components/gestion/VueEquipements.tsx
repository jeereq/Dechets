'use client';

import { cliquable, Lignes, SectionDetail, Tiroir } from './Fiche';
import { useState } from 'react';
import { g, type CategorieEquipement, type EquipementsGestion, type LigneMenage, type MembrePersonnel } from '@/lib/gestion-api';
import { formaterPrix } from '@/lib/format';
import { useDevises } from './ChampMontant';
import { Apercu, ChampUnite, ChoixCartes } from './ChampsFormulaire';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { CATEGORIE_EQUIPEMENT, dateFr, POSTES } from './libelles';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, Personne, Vide, usePageLocale } from './Petits';
import { trad, tradf } from '@/lib/i18n-gestion';
import { ChercherAbonne } from './VuePaiements';

type Type = EquipementsGestion['types'][number];
type Categorie = CategorieEquipement;

const CATEGORIES: Array<{ id: Categorie; titre: string; detail: string }> = [
  { id: 'EPI', titre: trad('Protection'), detail: trad('Gilet, gants, bottes, masque, casque') },
  { id: 'OUTIL', titre: trad('Outil'), detail: trad('Pelle, balai, râteau, bac, brouette') },
  { id: 'TENUE', titre: trad('Tenue'), detail: trad('Polo, képi, t-shirt aux couleurs de BENIME') },
  { id: 'FOURNITURE', titre: trad('Fournitures'), detail: trad('Sachets, bacs poubelles… vendus aux abonnés') },
];

/** Un prix de fourniture dans sa devise : « 2 500 FC », « 1,5 USD ». */
const prixFourniture = (montant: number, devise = 'CDF') =>
  devise === 'CDF' ? formaterPrix(montant) : `${montant.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${devise}`;

/** Créer ou modifier une sorte d'équipement du stock. */
function FormulaireType({ ctx, type, onFermer, onFini }: { ctx: ContexteGestion; type: Type | null; onFermer: () => void; onFini: (e: EquipementsGestion) => void }) {
  const { occupe, agir } = useAction(ctx);
  const { devises } = useDevises(ctx);
  const [s, setS] = useState({ nom: type?.nom ?? '', categorie: (type?.categorie ?? 'EPI') as Categorie, total: type ? String(type.quantiteTotale) : '', prix: type?.prix != null ? String(type.prix).replace('.', ',') : '', prixDevise: type?.prixDevise ?? 'CDF' });
  const total = Number(s.total || 0);
  const trop = type ? total < type.enDotation : false;
  const vendu = s.categorie === 'FOURNITURE';
  const prix = s.prix.trim() ? Number(s.prix.replace(/\s/g, '').replace(',', '.')) : null;
  const prixInvalide = vendu && (prix === null || !Number.isFinite(prix) || prix <= 0);

  return (
    <ModaleFormulaire
      titre={type ? tradf('Modifier « {0} »', type.nom) : trad('Nouvel équipement')}
      aide={type ? trad('Changez le total quand vous achetez de nouvelles pièces.') : trad('Ajoutez une sorte de pièce et la quantité que BENIME possède.')}
      libelle={type ? trad('Enregistrer') : trad('Ajouter au stock')}
      occupe={occupe}
      desactive={s.nom.trim().length < 2 || trop || prixInvalide}
      onFermer={onFermer}
      onEnvoyer={() => {
        const corps = { nom: s.nom, categorie: s.categorie, quantiteTotale: total, prix: vendu ? prix : null, ...(vendu ? { prixDevise: s.prixDevise } : {}) };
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
          <input className="gs-champ" value={s.nom} onChange={(e) => setS({ ...s, nom: e.target.value })} required minLength={2} maxLength={40} placeholder={s.categorie === 'EPI' ? trad('Gilet') : s.categorie === 'TENUE' ? trad('Polo') : s.categorie === 'FOURNITURE' ? trad('Sachets poubelle') : trad('Pelle')} autoFocus />
        </label>
        <ChampUnite
          libelle={trad('Quantité possédée')}
          unite={trad('pièces')}
          valeur={s.total}
          onChange={(x) => setS({ ...s, total: x })}
          max={5}
          aide={type ? tradf('{0} remise(s) en ce moment : le total ne peut pas être plus bas.', type.enDotation) : undefined}
        />
        {vendu ? (
          <div className="gs-prix-devise">
            <ChampUnite
              libelle={trad('Prix de vente à l’abonné')}
              unite={tradf('{0} / pièce', s.prixDevise === 'CDF' ? 'FC' : s.prixDevise)}
              valeur={s.prix}
              onChange={(x) => setS({ ...s, prix: x.replace(/[^\d.,\s]/g, '') })}
              max={9}
              aide={trad('Le prix payé par l’abonné pour une pièce.')}
            />
            <label>
              {trad('Devise')}
              <select className="gs-champ" value={s.prixDevise} onChange={(e) => setS({ ...s, prixDevise: e.target.value })}>
                {(devises.length ? devises : [{ code: 'CDF' }]).map((d) => (
                  <option key={d.code} value={d.code}>{d.code === 'CDF' ? trad('Francs (CDF)') : d.code === 'USD' ? trad('Dollars (USD)') : d.code}</option>
                ))}
              </select>
            </label>
          </div>
        ) : null}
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
  // Toute personne active peut recevoir un équipement, rangée par rôle.
  const actifs = personnel.filter((x) => x.actif);
  const groupes = [...new Set(actifs.map((x) => x.role?.nom ?? POSTES[x.poste]))].sort((a, b) => a.localeCompare(b));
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
            {groupes.map((groupe) => (
              <optgroup key={groupe} label={groupe}>
                {actifs
                  .filter((x) => (x.role?.nom ?? POSTES[x.poste]) === groupe)
                  .map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
              </optgroup>
            ))}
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

/** Vendre des fournitures (sachets poubelle…) à un abonné : payées sur place ou prélevées sur son crédit. */
function FormulaireVente({ ctx, etat, onFermer, onFini }: { ctx: ContexteGestion; etat: EquipementsGestion; onFermer: () => void; onFini: (e: EquipementsGestion) => void }) {
  const { occupe, agir } = useAction(ctx);
  const { devises, parDefaut } = useDevises(ctx);
  const fournitures = etat.types.filter((t) => t.categorie === 'FOURNITURE');
  // Avec l'accès aux abonnés, on cherche par nom ; sinon on tape le numéro.
  const chercher = ctx.peut('abonnes.voir');
  const [abonne, setAbonne] = useState<LigneMenage | null>(null);
  const [s, setS] = useState({ typeId: fournitures[0]?.id ?? '', code: '', quantite: '1', reglement: 'ESPECES' as 'ESPECES' | 'CREDIT', devise: '' });
  const type = fournitures.find((t) => t.id === s.typeId);
  const quantite = Number(s.quantite || 0);
  // Le prix est dans sa devise : le total aussi, avec son équivalent en francs au taux du jour.
  const devisePrix = type?.prixDevise ?? 'CDF';
  const tauxPrix = devises.find((d) => d.code === devisePrix)?.taux ?? 1;
  const totalDevisePrix = type?.prix ? Math.round(type.prix * quantite * 100) / 100 : 0;
  const total = devisePrix === 'CDF' ? Math.round(totalDevisePrix) : Math.round(totalDevisePrix * tauxPrix);
  const devise = s.devise || devisePrix || parDefaut?.code || 'CDF';
  const taux = devises.find((d) => d.code === devise)?.taux ?? 1;
  const trop = type ? quantite > type.disponible : false;
  const code = chercher ? (abonne?.code ?? '') : s.code.trim();

  return (
    <ModaleFormulaire
      titre={trad('Vendre des fournitures à un abonné')}
      aide={trad('Les pièces sortent du stock. Payées sur place, un paiement « fournitures » est enregistré ; elles peuvent aussi être prélevées sur le crédit de l’abonné.')}
      libelle={trad('Enregistrer la vente')}
      occupe={occupe}
      desactive={!type || !type.prix || code.length < 3 || quantite < 1 || trop}
      onFermer={onFermer}
      onEnvoyer={() => {
        let e: EquipementsGestion | null = null;
        void agir(
          async () => {
            e = await g<EquipementsGestion>('/equipements/ventes', {
              corps: { typeId: s.typeId, menageCode: code, quantite, reglement: s.reglement, ...(s.reglement === 'ESPECES' ? { devise } : {}) },
            });
          },
          s.reglement === 'ESPECES' ? trad('Vente enregistrée avec son paiement.') : trad('Vente enregistrée : le montant est prélevé sur le crédit.'),
          () => e && onFini(e),
        );
      }}
    >
      {fournitures.length === 0 ? (
        <p className="gs-modale__note">{trad('Aucune fourniture en stock : ajoutez d’abord un équipement de catégorie « Fournitures » avec son prix.')}</p>
      ) : null}
      {chercher ? <ChercherAbonne ctx={ctx} choisi={abonne} onChoisir={setAbonne} /> : null}
      <div className={chercher ? undefined : 'gs-modale__deux'}>
        {chercher ? null : (
          <label>
            {trad('N° d’abonné')}
            <input className="gs-champ" value={s.code} onChange={(e) => setS({ ...s, code: e.target.value.toUpperCase() })} required minLength={3} maxLength={20} placeholder="MN-0012" autoFocus />
          </label>
        )}
        <label>
          {trad('Fourniture')}
          <select className="gs-champ" value={s.typeId} onChange={(e) => setS({ ...s, typeId: e.target.value })} required>
            {fournitures.map((t) => (
              <option key={t.id} value={t.id} disabled={t.disponible < 1 || !t.prix}>
                {t.nom} · {t.prix ? prixFourniture(t.prix, t.prixDevise) : trad('prix à fixer')} · {t.disponible} {trad('en stock')}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ChampUnite libelle={trad('Quantité')} unite={trad('pièces')} valeur={s.quantite} onChange={(x) => setS({ ...s, quantite: x })} max={4} />
      <ChoixCartes
        legende={trad('Paiement')}
        valeur={s.reglement}
        onChange={(reglement) => setS({ ...s, reglement })}
        colonnes={2}
        options={[
          { id: 'ESPECES', titre: trad('Payé sur place'), detail: trad('En espèces, reçu par vous') },
          { id: 'CREDIT', titre: trad('Sur son crédit'), detail: trad('Prélevé sur le crédit de l’abonné') },
        ]}
      />
      {s.reglement === 'ESPECES' && devises.length > 1 ? (
        <label>
          {trad('Devise reçue')}
          <select className="gs-champ" value={devise} onChange={(e) => setS({ ...s, devise: e.target.value })}>
            {devises.map((d) => (
              <option key={d.code} value={d.code}>{d.code}</option>
            ))}
          </select>
        </label>
      ) : null}
      <Apercu>
        {type && type.prix ? (
          trop ? (
            <>{trad('Seulement')}{' '}<strong>{type.disponible}</strong> {trad('en stock.')}</>
          ) : (
            <>
              {trad('À payer :')}{' '}<strong>{prixFourniture(totalDevisePrix, devisePrix)}</strong>
              {devisePrix !== 'CDF' ? <> {tradf('(soit {0})', formaterPrix(total))}</> : null}
              {s.reglement === 'ESPECES' && devise !== devisePrix && devise !== 'CDF' && taux > 0 ? <> {tradf('(soit {0} {1})', (Math.round((total / taux) * 100) / 100).toLocaleString('fr-FR'), devise)}</> : null}
              {s.reglement === 'CREDIT' && abonne && abonne.credit < total ? <><br />{tradf('Crédit de l’abonné : {0}, insuffisant.', formaterPrix(abonne.credit))}</> : null}
            </>
          )
        ) : (
          trad('Choisissez la fourniture.')
        )}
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
  const [modale, setModale] = useState<{ quoi: 'type'; type: Type | null } | { quoi: 'remise' } | { quoi: 'vente' } | null>(null);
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
                    <td>
                      {CATEGORIE_EQUIPEMENT[t.categorie]}
                      {t.categorie === 'FOURNITURE' ? <span className="gs-discret">{t.prix ? tradf('{0} la pièce', prixFourniture(t.prix, t.prixDevise)) : trad('prix à fixer')}</span> : null}
                    </td>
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
                    <td><Personne nom={d.personne.nom} detail={d.personne.role ? trad(d.personne.role.nom) : POSTES[d.personne.poste as keyof typeof POSTES]} /></td>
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

      <section className="gs-panneau gs-theme">
        <header className="gs-theme__tete gs-theme__tete--actions">
          <div>
            <h2>{trad('Vendu aux abonnés')}</h2>
            <p className="gs-discret">{trad('Sachets, bacs poubelles et autres fournitures vendus aux abonnés.')}</p>
          </div>
          <BoutonAjout onClick={() => setModale({ quoi: 'vente' })}>{trad('Vendre à un abonné')}</BoutonAjout>
        </header>
        {(etat.ventes ?? []).length === 0 ? (
          <Vide icone="paiements">{trad('Aucune vente pour l’instant. Créez une fourniture (catégorie « Fournitures », avec son prix), puis « Vendre à un abonné ».')}</Vide>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr><th>{trad('Abonné')}</th><th>{trad('Fourniture')}</th><th className="gs-droite">{trad('Qté')}</th><th className="gs-droite">{trad('Montant')}</th><th>{trad('Paiement')}</th><th>{trad('Date')}</th></tr>
              </thead>
              <tbody>
                {etat.ventes.map((v) => (
                  <tr key={v.id}>
                    <td><Personne nom={v.menage.nom} detail={v.menage.code} /></td>
                    <td>{v.type}</td>
                    <td className="gs-droite">{v.quantite}</td>
                    <td className="gs-droite">
                      {v.prixDevise && v.prixDevise !== 'CDF' ? prixFourniture(Math.round(v.prixUnitaire * v.quantite * 100) / 100, v.prixDevise) : formaterPrix(v.montant)}
                      {v.prixDevise && v.prixDevise !== 'CDF' ? <span className="gs-discret">{formaterPrix(v.montant)}</span> : null}
                    </td>
                    <td>
                      {v.reglement === 'ESPECES' ? trad('Payé sur place') : trad('Sur son crédit')}
                      <span className="gs-discret">{[v.paiement?.reference, v.agent].filter(Boolean).join(' · ')}</span>
                    </td>
                    <td>{dateFr(v.creeLe)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
                  [trad('Personne'), `${d.personne.nom} · ${d.personne.role ? trad(d.personne.role.nom) : (POSTES[d.personne.poste as keyof typeof POSTES] ?? d.personne.poste)}`],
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
      {modale?.quoi === 'vente' ? <FormulaireVente ctx={ctx} etat={etat} onFermer={() => setModale(null)} onFini={maj} /> : null}
      {modale?.quoi === 'remise' ? <FormulaireRemise ctx={ctx} etat={etat} personnel={personnel ?? []} onFermer={() => setModale(null)} onFini={maj} /> : null}
    </>
  );
}
