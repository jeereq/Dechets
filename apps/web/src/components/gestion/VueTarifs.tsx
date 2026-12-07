'use client';

import { useState } from 'react';
import { g, type TarifGestion } from '@/lib/gestion-api';
import { ChampMontant, lireNombre, useDevises } from './ChampMontant';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, Vide } from './Petits';
import { langueGestion, localeDates, trad, tradf } from '@/lib/i18n-gestion';

const FORMULES = [
  { id: 'PAR_PASSAGE', titre: trad('Évacuation (par passage)'), aide: trad('Prix d’un passage. Celui de référence est débité du crédit des abonnés de l’application.') },
  { id: 'MENSUELLE', titre: trad('Abonnement mensuel'), aide: trad('Prix par mois. Celui de référence est affiché dans l’application et à l’inscription.') },
] as const;
type Formule = (typeof FORMULES)[number]['id'];

const montantTexte = (t: TarifGestion) =>
  `${t.montant.toLocaleString(localeDates(), { maximumFractionDigits: t.decimales }).replace(/ | /g, ' ')} ${t.symbole}`;

interface Saisie {
  formule: Formule;
  nomFr: string;
  nomEn: string;
  montant: string;
  devise: string;
  actif: boolean;
}

function Formulaire({ ctx, tarif, formule, onFermer, onFini }: { ctx: ContexteGestion; tarif: TarifGestion | null; formule: Formule; onFermer: () => void; onFini: (liste: TarifGestion[]) => void }) {
  const { devises, parDefaut } = useDevises(ctx);
  const { occupe, agir } = useAction(ctx);
  const [s, setS] = useState<Saisie>(() =>
    tarif
      ? { formule: tarif.formule, nomFr: tarif.nomFr, nomEn: tarif.nomEn ?? '', montant: String(tarif.montant).replace('.', ','), devise: tarif.devise, actif: tarif.actif }
      : { formule, nomFr: '', nomEn: '', montant: '', devise: '', actif: true },
  );
  const devise = s.devise || parDefaut?.code || 'CDF';
  const maj = <K extends keyof Saisie>(k: K, v: Saisie[K]) => setS((x) => ({ ...x, [k]: v }));

  return (
    <ModaleFormulaire
      titre={tarif ? tradf('Modifier « {0} »', tarif.nomFr) : trad('Nouveau tarif')}
      aide={tarif?.reference ? trad('C’est le tarif de référence : son prix s’applique aux abonnés de l’application dès l’enregistrement.') : trad('Il apparaîtra dans la grille du site, le menu Tarification et le formulaire de contact.')}
      libelle={tarif ? trad('Enregistrer') : trad('Ajouter le tarif')}
      occupe={occupe}
      desactive={!(lireNombre(s.montant) > 0) || s.nomFr.trim().length < 2}
      onFermer={onFermer}
      onEnvoyer={() => {
        const corps = { formule: s.formule, nomFr: s.nomFr, nomEn: s.nomEn || null, montant: lireNombre(s.montant), devise, actif: s.actif };
        let liste: TarifGestion[] = [];
        void agir(
          async () => {
            liste = await g<TarifGestion[]>(tarif ? `/tarifs/${tarif.id}` : '/tarifs', { methode: tarif ? 'PATCH' : 'POST', corps });
          },
          tarif ? trad('Tarif enregistré. Le site l’affichera dans une minute.') : trad('Tarif ajouté à la grille.'),
          () => onFini(liste),
        );
      }}
    >
      <fieldset className="gs-choix">
        <legend>{trad('Formule')}</legend>
        {FORMULES.map((f) => (
          <label key={f.id} className={`gs-choix__option${s.formule === f.id ? ' gs-choix__option--actif' : ''}`}>
            <input type="radio" name="formule" checked={s.formule === f.id} disabled={tarif?.reference} onChange={() => maj('formule', f.id)} />
            {f.titre}
          </label>
        ))}
      </fieldset>
      <div className="gs-modale__deux">
        <label>
          {trad('Désignation (français)')}
          <input className="gs-champ" value={s.nomFr} onChange={(e) => maj('nomFr', e.target.value)} required minLength={2} maxLength={60} placeholder={trad('Ménage simple')} autoFocus />
        </label>
        <label>
          {trad('Designation (English)')}
          <input className="gs-champ" value={s.nomEn} onChange={(e) => maj('nomEn', e.target.value)} maxLength={60} placeholder={trad('Single household')} />
        </label>
      </div>
      <ChampMontant
        libelle={s.formule === 'PAR_PASSAGE' ? trad('Prix d’un passage') : trad('Prix par mois')}
        montant={s.montant}
        devise={devise}
        devises={devises}
        onMontant={(v) => maj('montant', v)}
        onDevise={(v) => maj('devise', v)}
        requis
        aide={trad('Les devises proposées sont celles de Réglages › Devises.')}
      />
      {!tarif?.reference ? (
        <label className="gs-interrupteur-ligne">
          <input type="checkbox" checked={s.actif} onChange={(e) => maj('actif', e.target.checked)} />
          {trad('Afficher ce tarif sur le site')}
        </label>
      ) : null}
    </ModaleFormulaire>
  );
}

/** La grille tarifaire : ce que le site affiche, et le prix de référence appliqué aux abonnés. */
export function CarteTarifs({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<TarifGestion[]>('/tarifs', ctx);
  const [liste, setListe] = useState<TarifGestion[] | null>(null);
  const [edition, setEdition] = useState<{ tarif: TarifGestion | null; formule: Formule } | null>(null);
  const { occupe, agir } = useAction(ctx);
  const tarifs = liste ?? donnees;
  const modifiable = ctx.peut('reglages.gerer');

  if (!tarifs) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />;

  const action = (chemin: string, message: string, corps?: object) => {
    let l: TarifGestion[] = [];
    void agir(
      async () => {
        l = await g<TarifGestion[]>(chemin, { methode: 'POST', corps: corps ?? {} });
      },
      message,
      () => setListe(l),
    );
  };

  return (
    <>
      {!modifiable ? <p className="gs-modale__note">{trad('Lecture seule : seule la direction modifie les tarifs.')}</p> : null}
      {FORMULES.map((f) => {
        const lignes = tarifs.filter((t) => t.formule === f.id);
        return (
          <section key={f.id} className="gs-panneau gs-theme">
            <header className="gs-theme__tete gs-theme__tete--actions">
              <div>
                <h2>{f.titre}</h2>
                <p className="gs-discret">{f.aide}</p>
              </div>
              {modifiable ? <BoutonAjout onClick={() => setEdition({ tarif: null, formule: f.id })}>{trad('Ajouter un tarif')}</BoutonAjout> : null}
            </header>
            {lignes.length === 0 ? (
              <Vide icone="paiements">{trad('Aucun tarif dans cette formule.')}</Vide>
            ) : (
              <div className="gs-tableau-boite">
                <table className="gs-tableau">
                  <thead>
                    <tr><th>{trad('Désignation')}</th><th className="gs-droite">{trad('Prix')}</th><th>{trad('Sur le site')}</th><th /></tr>
                  </thead>
                  <tbody>
                    {lignes.map((t, i) => (
                      <tr key={t.id} className={t.actif ? '' : 'gs-ligne--attenuee'}>
                        <td>
                          <strong>{langueGestion() === 'en' && t.nomEn ? t.nomEn : t.nomFr}</strong>
                          {t.reference ? <span className="gs-etat gs-etat--ok gs-etat--marge">{trad('Référence')}</span> : null}
                          <span className="gs-discret">{t.nomEn || '—'}</span>
                        </td>
                        <td className="gs-droite">
                          <span className="gs-montant">{montantTexte(t)}</span>
                          {t.devise !== 'CDF' && t.enFrancs !== null ? <span className="gs-discret">≈ {t.enFrancs.toLocaleString(localeDates()).replace(/ | /g, ' ')} FC</span> : null}
                        </td>
                        <td>{t.actif ? trad('Affiché') : <span className="gs-discret">{trad('Masqué')}</span>}</td>
                        <td className="gs-droite">
                          {modifiable ? (
                            <div className="gs-devise__actions">
                              <button className="gs-bouton gs-bouton--petit" disabled={occupe || i === 0} onClick={() => action(`/tarifs/${t.id}/deplacer`, trad('Ordre enregistré.'), { sens: 'haut' })} aria-label={tradf('Monter {0}', langueGestion() === 'en' && t.nomEn ? t.nomEn : t.nomFr)} title={trad('Monter')}>↑</button>
                              <button className="gs-bouton gs-bouton--petit" disabled={occupe || i === lignes.length - 1} onClick={() => action(`/tarifs/${t.id}/deplacer`, trad('Ordre enregistré.'), { sens: 'bas' })} aria-label={tradf('Descendre {0}', langueGestion() === 'en' && t.nomEn ? t.nomEn : t.nomFr)} title={trad('Descendre')}>↓</button>
                              {!t.reference && t.actif ? (
                                <button className="gs-bouton gs-bouton--petit" disabled={occupe} onClick={() => action(`/tarifs/${t.id}/reference`, tradf('« {0} » est le nouveau tarif de référence.', t.nomFr))}>
                                  {trad('Référence')}
                                </button>
                              ) : null}
                              <button className="gs-bouton gs-bouton--petit" onClick={() => setEdition({ tarif: t, formule: f.id })}>{trad('Modifier')}</button>
                              {!t.reference ? (
                                <Confirmer
                                  libelle={trad('Supprimer')}
                                  question={tradf('Retirer « {0} » de la grille ?', t.nomFr)}
                                  occupe={occupe}
                                  onConfirme={() => {
                                    let l: TarifGestion[] = [];
                                    void agir(async () => { l = await g<TarifGestion[]>(`/tarifs/${t.id}`, { methode: 'DELETE' }); }, trad('Tarif supprimé.'), () => setListe(l));
                                  }}
                                />
                              ) : null}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
      {edition ? (
        <Formulaire
          ctx={ctx}
          tarif={edition.tarif}
          formule={edition.formule}
          onFermer={() => setEdition(null)}
          onFini={(l) => {
            setEdition(null);
            setListe(l);
          }}
        />
      ) : null}
    </>
  );
}
