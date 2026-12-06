'use client';

import { useState } from 'react';
import { g, type MembreSiteGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { ChampImage } from './ChampImage';
import { Chargement, Confirmer, EnTete, Etat, Vide } from './Petits';

type Valeurs = {
  nom: string;
  fonctionFr: string;
  fonctionEn: string;
  presentationFr: string;
  presentationEn: string;
  photo: string;
};

const VIDE: Valeurs = { nom: '', fonctionFr: '', fonctionEn: '', presentationFr: '', presentationEn: '', photo: '' };

function FormulaireMembre({
  initial,
  libelleBouton,
  occupe,
  onEnvoyer,
  onAnnuler,
}: {
  initial: Valeurs;
  libelleBouton: string;
  occupe: boolean;
  onEnvoyer: (v: Valeurs) => void;
  onAnnuler: () => void;
}) {
  const [v, setV] = useState(initial);
  const champ = (cle: keyof Valeurs) => ({
    value: v[cle],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [cle]: e.target.value }),
  });

  return (
    <form
      className="gs-panneau gs-formulaire"
      onSubmit={(e) => {
        e.preventDefault();
        onEnvoyer(v);
      }}
    >
      <div className="gs-formulaire gs-formulaire--ligne">
        <label>
          Nom
          <input className="gs-champ" {...champ('nom')} required minLength={2} maxLength={120} placeholder="Prénom Nom" />
        </label>
        <label>
          Fonction (français)
          <input className="gs-champ" {...champ('fonctionFr')} required minLength={2} maxLength={120} placeholder="Responsable Assainissement" />
        </label>
        <label>
          Fonction (English)
          <input className="gs-champ" {...champ('fonctionEn')} maxLength={120} placeholder="Head of Sanitation" />
        </label>
      </div>
      <div className="gs-formulaire gs-formulaire--ligne">
        <label>
          Présentation (français, facultatif)
          <input className="gs-champ" {...champ('presentationFr')} maxLength={400} />
        </label>
        <label>
          Presentation (English, optional)
          <input className="gs-champ" {...champ('presentationEn')} maxLength={400} />
        </label>
      </div>
      <ChampImage libelle="Photo (facultatif)" valeur={v.photo || null} dossier="equipe" onChange={(adresse) => setV({ ...v, photo: adresse })} />
      <p className="gs-entete__aide">Publiez une photo uniquement avec l’accord de la personne. Les images sont envoyées sur Cloudinary.</p>
      <div className="gs-actions-ligne">
        <button className="gs-bouton gs-bouton--plein" disabled={occupe}>{libelleBouton}</button>
        <button type="button" className="gs-bouton" onClick={onAnnuler}>Annuler</button>
      </div>
    </form>
  );
}

const versCorps = (v: Valeurs) => ({
  nom: v.nom,
  fonctionFr: v.fonctionFr,
  fonctionEn: v.fonctionEn,
  presentationFr: v.presentationFr,
  presentationEn: v.presentationEn,
  photo: v.photo.trim(),
});

/** L'équipe montrée sur le site public. Rien à voir avec le personnel de terrain (page « Équipe terrain »). */
export function VueEquipeSite({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<MembreSiteGestion[]>('/equipe-site', ctx);
  const { occupe, agir } = useAction(ctx);
  const [ajout, setAjout] = useState(false);
  const [edition, setEdition] = useState<string | null>(null);

  /** Échange la place de deux membres : on renumérote toute la liste pour éviter les égalités. */
  function deplacer(index: number, sens: -1 | 1) {
    if (!donnees) return;
    const ordre = donnees.map((m) => m.id);
    const cible = index + sens;
    if (cible < 0 || cible >= ordre.length) return;
    [ordre[index], ordre[cible]] = [ordre[cible]!, ordre[index]!];
    const aChanger = ordre
      .map((id, position) => ({ id, position }))
      .filter(({ id, position }) => donnees.find((m) => m.id === id)?.ordre !== position);
    void agir(
      () =>
        Promise.all(
          aChanger.map(({ id, position }) => g(`/equipe-site/${id}`, { methode: 'PATCH', corps: { ordre: position } })),
        ),
      'Ordre mis à jour.',
      recharger,
    );
  }

  return (
    <>
      <EnTete
        titre="Équipe du site"
        aide="Les personnes présentées dans « Notre équipe » sur le site web (direction, responsables…). Cette liste est indépendante du personnel de terrain : ajouter quelqu’un ici ne lui donne aucun accès."
        actions={
          <button className="gs-bouton gs-bouton--plein" onClick={() => { setAjout(!ajout); setEdition(null); }}>
            Ajouter une personne
          </button>
        }
      />

      {ajout ? (
        <FormulaireMembre
          initial={VIDE}
          libelleBouton="Ajouter au site"
          occupe={occupe}
          onAnnuler={() => setAjout(false)}
          onEnvoyer={(v) =>
            void agir(() => g('/equipe-site', { corps: versCorps(v) }), 'Personne ajoutée à l’équipe du site.', () => {
              setAjout(false);
              recharger();
            })
          }
        />
      ) : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : donnees.length === 0 ? (
        <Vide>Personne pour l’instant. La section « Notre équipe » n’apparaît pas sur le site tant que cette liste est vide.</Vide>
      ) : (
        <ul className="gs-cartes-liste">
          {donnees.map((m, index) => (
            <li key={m.id} className="gs-demande">
              {edition === m.id ? (
                <FormulaireMembre
                  initial={{
                    nom: m.nom,
                    fonctionFr: m.fonctionFr,
                    fonctionEn: m.fonctionEn ?? '',
                    presentationFr: m.presentationFr ?? '',
                    presentationEn: m.presentationEn ?? '',
                    photo: m.photo ?? '',
                  }}
                  libelleBouton="Enregistrer"
                  occupe={occupe}
                  onAnnuler={() => setEdition(null)}
                  onEnvoyer={(v) =>
                    void agir(() => g(`/equipe-site/${m.id}`, { methode: 'PATCH', corps: versCorps(v) }), 'Modifications enregistrées.', () => {
                      setEdition(null);
                      recharger();
                    })
                  }
                />
              ) : (
                <>
                  <div className="gs-demande__tete">
                    <div>
                      <strong>{m.nom}</strong>
                      <div className="gs-discret">
                        {m.fonctionFr}
                        {m.fonctionEn ? ` · ${m.fonctionEn}` : ''}
                      </div>
                    </div>
                    <Etat statut={m.visible ? 'VALIDE' : 'RECUE'} libelle={m.visible ? 'Affichée sur le site' : 'Masquée'} />
                  </div>
                  {m.presentationFr ? <p className="gs-demande__corps">{m.presentationFr}</p> : null}
                  <div className="gs-actions-ligne">
                    <button className="gs-bouton" disabled={occupe || index === 0} onClick={() => deplacer(index, -1)} aria-label={`Monter ${m.nom}`}>
                      ↑ Monter
                    </button>
                    <button className="gs-bouton" disabled={occupe || index === donnees.length - 1} onClick={() => deplacer(index, 1)} aria-label={`Descendre ${m.nom}`}>
                      ↓ Descendre
                    </button>
                    <button className="gs-bouton" disabled={occupe} onClick={() => { setEdition(m.id); setAjout(false); }}>
                      Modifier
                    </button>
                    <button
                      className="gs-bouton"
                      disabled={occupe}
                      onClick={() =>
                        void agir(() => g(`/equipe-site/${m.id}`, { methode: 'PATCH', corps: { visible: !m.visible } }), m.visible ? 'Masquée du site.' : 'Affichée sur le site.', recharger)
                      }
                    >
                      {m.visible ? 'Masquer' : 'Afficher'}
                    </button>
                    <Confirmer
                      libelle="Supprimer"
                      question={`Retirer ${m.nom} de l’équipe du site ? Cela ne supprime aucun accès au back-office.`}
                      occupe={occupe}
                      onConfirme={() => void agir(() => g(`/equipe-site/${m.id}`, { methode: 'DELETE' }), 'Personne retirée.', recharger)}
                    />
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
