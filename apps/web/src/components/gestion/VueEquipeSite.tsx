'use client';

import { useState } from 'react';
import { g, type MembreSiteGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { ChampImage } from './ChampImage';
import { BoutonAjout, Chargement, Confirmer, EnTete, Etat, ModaleFormulaire, Personne, Vide, usePageLocale } from './Petits';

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
  titre,
  initial,
  libelleBouton,
  occupe,
  onEnvoyer,
  onAnnuler,
}: {
  titre: string;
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
    <ModaleFormulaire
      titre={titre}
      aide="Publiez une photo uniquement avec l’accord de la personne."
      libelle={libelleBouton}
      large
      occupe={occupe}
      onFermer={onAnnuler}
      onEnvoyer={() => onEnvoyer(v)}
    >
      <label>
        Nom
        <input className="gs-champ" {...champ('nom')} required minLength={2} maxLength={120} placeholder="Prénom Nom" autoFocus />
      </label>
      <div className="gs-modale__deux">
        <label>
          Fonction (français)
          <input className="gs-champ" {...champ('fonctionFr')} required minLength={2} maxLength={120} placeholder="Responsable Assainissement" />
        </label>
        <label>
          Fonction (English)
          <input className="gs-champ" {...champ('fonctionEn')} maxLength={120} placeholder="Head of Sanitation" />
        </label>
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
    </ModaleFormulaire>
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
  const { visibles, barre } = usePageLocale(donnees);
  const debut = donnees ? donnees.indexOf(visibles[0]!) : 0;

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
        aide="Les personnes présentées dans « Notre équipe dirigeante » sur le site web (direction, responsables…). Cette liste est indépendante du personnel de terrain : ajouter quelqu’un ici ne lui donne aucun accès."
        actions={
          <BoutonAjout onClick={() => { setAjout(true); setEdition(null); }}>Ajouter une personne</BoutonAjout>
        }
      />

      {ajout ? (
        <FormulaireMembre
          titre="Ajouter à l’équipe du site"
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

      {edition && donnees?.find((m) => m.id === edition) ? (() => {
        const m = donnees.find((x) => x.id === edition)!;
        return (
          <FormulaireMembre
            titre={`Modifier ${m.nom}`}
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
        );
      })() : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : donnees.length === 0 ? (
        <Vide icone="equipeSite">Personne pour l’instant. La section « Notre équipe dirigeante » n’apparaît pas sur le site tant que cette liste est vide.</Vide>
      ) : (
        <ul className="gs-cartes-liste gs-cartes-liste--grille gs-cartes-liste--larges">
          {visibles.map((m, i) => {
            const index = debut + i;
            return (
            <li key={m.id} className="gs-demande">
                <>
                  <div className="gs-demande__tete">
                    <Personne nom={m.nom} photo={m.photo} detail={`${m.fonctionFr}${m.fonctionEn ? ` · ${m.fonctionEn}` : ''}`} />
                    <Etat statut={m.visible ? 'VALIDE' : 'RECUE'} libelle={m.visible ? 'Affichée sur le site' : 'Masquée'} />
                  </div>
                  {m.presentationFr ? <p className="gs-demande__corps">{m.presentationFr}</p> : null}
                  <div className="gs-actions-ligne gs-actions-ligne--petit">
                    <button className="gs-bouton" disabled={occupe || index === 0} onClick={() => deplacer(index, -1)} aria-label={`Monter ${m.nom}`} title="Monter">
                      ↑
                    </button>
                    <button className="gs-bouton" disabled={occupe || index === donnees.length - 1} onClick={() => deplacer(index, 1)} aria-label={`Descendre ${m.nom}`} title="Descendre">
                      ↓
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
            </li>
          );
          })}
        </ul>
      )}
      {barre}
    </>
  );
}
