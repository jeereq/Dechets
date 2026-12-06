'use client';

import { useState } from 'react';
import { g, type EquipementsGestion, type MembrePersonnel } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { CATEGORIE_EQUIPEMENT, dateFr, POSTES } from './libelles';
import { BoutonAjout, Chargement, Confirmer, ModaleFormulaire, Personne, Vide } from './Petits';

/** Équipements : le stock par sorte de pièce, puis ce qui a été remis à chaque personne. */
export function OngletEquipements({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<EquipementsGestion>('/equipements', ctx);
  const { donnees: personnel } = useCharge<MembrePersonnel[]>('/personnel', ctx);
  const [liste, setListe] = useState<EquipementsGestion | null>(null);
  const { occupe, agir } = useAction(ctx);
  const [type, setType] = useState({ nom: '', categorie: 'EPI', quantiteTotale: '' });
  const [remise, setRemise] = useState({ typeId: '', personnelId: '', quantite: '1' });
  const [totaux, setTotaux] = useState<Record<string, string>>({});
  const [modale, setModale] = useState<'type' | 'remise' | null>(null);
  const etat = liste ?? donnees;

  if (!etat) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />;
  const maj = (e: EquipementsGestion) => setListe(e);
  const gens = (personnel ?? []).filter((p) => p.actif && ['SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR', 'RECOUVREMENT'].includes(p.poste));

  function ajouterType() {
    void agir(
      async () => {
        maj(await g<EquipementsGestion>('/equipements/types', { corps: { nom: type.nom, categorie: type.categorie, quantiteTotale: Number(type.quantiteTotale || 0) } }));
        setType({ nom: '', categorie: 'EPI', quantiteTotale: '' });
        setModale(null);
      },
      `« ${type.nom} » ajouté au stock.`,
    );
  }

  function remettre() {
    void agir(
      async () => {
        maj(await g<EquipementsGestion>('/equipements/dotations', { corps: { typeId: remise.typeId, personnelId: remise.personnelId, quantite: Number(remise.quantite || 1) } }));
        setRemise({ ...remise, quantite: '1' });
        setModale(null);
      },
      'Équipement remis. La personne le confirmera depuis son téléphone.',
    );
  }

  return (
    <>
      <section className="gs-panneau gs-theme">
        <header className="gs-theme__tete gs-theme__tete--actions">
          <div>
          <h2>Stock</h2>
          <p className="gs-discret">Ce que BENIME possède, et ce qui reste disponible. Une pièce perdue ou abîmée sort du stock ; une pièce rendue y revient.</p>
          </div>
          <BoutonAjout onClick={() => setModale('type')}>Nouvel équipement</BoutonAjout>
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
                {etat.types.map((t) => {
                  const saisie = totaux[t.id];
                  const change = saisie !== undefined && saisie !== '' && Number(saisie) !== t.quantiteTotale;
                  return (
                    <tr key={t.id}>
                      <td><strong>{t.nom}</strong></td>
                      <td>{CATEGORIE_EQUIPEMENT[t.categorie]}</td>
                      <td className="gs-droite">
                        <input
                          className="gs-champ gs-champ--court"
                          inputMode="numeric"
                          aria-label={`Total de ${t.nom}`}
                          value={saisie ?? String(t.quantiteTotale)}
                          onChange={(e) => setTotaux({ ...totaux, [t.id]: e.target.value.replace(/\D/g, '') })}
                        />
                      </td>
                      <td className="gs-droite">{t.enDotation}</td>
                      <td className="gs-droite"><strong>{t.disponible}</strong></td>
                      <td className="gs-droite">
                        <div className="gs-devise__actions">
                          {change ? (
                            <button
                              className="gs-bouton gs-bouton--plein"
                              disabled={occupe}
                              onClick={() => void agir(async () => { maj(await g<EquipementsGestion>(`/equipements/types/${t.id}`, { methode: 'PATCH', corps: { quantiteTotale: Number(saisie) } })); setTotaux({ ...totaux, [t.id]: '' }); }, 'Total mis à jour.')}
                            >
                              Enregistrer
                            </button>
                          ) : null}
                          <Confirmer
                            libelle="Supprimer"
                            question={`Supprimer « ${t.nom} » ?`}
                            occupe={occupe}
                            onConfirme={() => void agir(async () => maj(await g<EquipementsGestion>(`/equipements/types/${t.id}`, { methode: 'DELETE' })), `« ${t.nom} » supprimé.`)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="gs-panneau gs-theme">
        <header className="gs-theme__tete gs-theme__tete--actions">
          <div>
            <h2>Remis aux personnes</h2>
            <p className="gs-discret">La personne confirme la réception depuis « Ma journée » sur son téléphone.</p>
          </div>
          <BoutonAjout onClick={() => setModale('remise')}>Remettre un équipement</BoutonAjout>
        </header>

        {etat.dotations.length === 0 ? (
          <Vide icone="equipe">Aucun équipement remis pour l’instant.</Vide>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr><th>Personne</th><th>Équipement</th><th className="gs-droite">Qté</th><th>Remis</th><th>Reçu</th><th /></tr>
              </thead>
              <tbody>
                {etat.dotations.map((d) => (
                  <tr key={d.id}>
                    <td><Personne nom={d.personne.nom} detail={POSTES[d.personne.poste as keyof typeof POSTES]} /></td>
                    <td>{d.type}</td>
                    <td className="gs-droite">{d.quantite}</td>
                    <td>{dateFr(d.remisLe)}</td>
                    <td>{d.confirmeLe ? <span className="gs-etat gs-etat--ok">Confirmé</span> : <span className="gs-etat gs-etat--attente">En attente</span>}</td>
                    <td className="gs-droite">
                      <div className="gs-devise__actions">
                        {(['RENDU', 'PERDU', 'ABIME'] as const).map((issue) => (
                          <button
                            key={issue}
                            className={`gs-bouton${issue === 'RENDU' ? '' : ' gs-bouton--danger'}`}
                            disabled={occupe}
                            onClick={() => void agir(async () => maj(await g<EquipementsGestion>(`/equipements/dotations/${d.id}/cloturer`, { corps: { issue } })), issue === 'RENDU' ? 'Équipement rendu : de retour en stock.' : 'Équipement sorti du stock.')}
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
      </section>
      {modale === 'type' ? (
        <ModaleFormulaire titre="Nouvel équipement" aide="Gilets, gants, bottes, pelles… avec la quantité que BENIME possède." libelle="Ajouter au stock" occupe={occupe} onFermer={() => setModale(null)} onEnvoyer={ajouterType}>
          <label>
            Nom
            <input className="gs-champ" value={type.nom} onChange={(e) => setType({ ...type, nom: e.target.value })} required minLength={2} maxLength={40} placeholder="Gilet" autoFocus />
          </label>
          <div className="gs-modale__deux">
            <label>
              Catégorie
              <select className="gs-champ" value={type.categorie} onChange={(e) => setType({ ...type, categorie: e.target.value })}>
                <option value="EPI">Protection (gilet, gants, bottes)</option>
                <option value="OUTIL">Outil (pelle, balai, bac)</option>
              </select>
            </label>
            <label>
              Quantité possédée
              <input className="gs-champ" inputMode="numeric" value={type.quantiteTotale} onChange={(e) => setType({ ...type, quantiteTotale: e.target.value.replace(/\D/g, '') })} placeholder="20" />
            </label>
          </div>
        </ModaleFormulaire>
      ) : null}

      {modale === 'remise' ? (
        <ModaleFormulaire titre="Remettre un équipement" aide="La pièce sort du stock disponible jusqu’à ce qu’elle soit rendue." libelle="Remettre" occupe={occupe} desactive={!remise.typeId || !remise.personnelId} onFermer={() => setModale(null)} onEnvoyer={remettre}>
          <label>
            Équipement
            <select className="gs-champ" value={remise.typeId} onChange={(e) => setRemise({ ...remise, typeId: e.target.value })} required autoFocus>
              <option value="">Choisir…</option>
              {etat.types.map((t) => <option key={t.id} value={t.id} disabled={t.disponible < 1}>{t.nom} ({t.disponible} dispo)</option>)}
            </select>
          </label>
          <div className="gs-modale__deux">
            <label>
              À
              <select className="gs-champ" value={remise.personnelId} onChange={(e) => setRemise({ ...remise, personnelId: e.target.value })} required>
                <option value="">Choisir…</option>
                {gens.map((p) => <option key={p.id} value={p.id}>{p.nom} · {POSTES[p.poste]}</option>)}
              </select>
            </label>
            <label>
              Quantité
              <input className="gs-champ" inputMode="numeric" value={remise.quantite} onChange={(e) => setRemise({ ...remise, quantite: e.target.value.replace(/\D/g, '') })} />
            </label>
          </div>
        </ModaleFormulaire>
      ) : null}
    </>
  );
}
