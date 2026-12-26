'use client';

import { useState } from 'react';
import { g, type MembreSiteGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { ChampImage } from './ChampImage';
import { Avatar, BoutonAjout, Chargement, Confirmer, EnTete, Etat, ModaleFormulaire, Personne, Vide, usePageLocale } from './Petits';
import { Lignes, Tiroir } from './Fiche';
import { imageOptimisee } from '@/lib/images';
import { trad, tradf } from '@/lib/i18n-gestion';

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
      aide={trad('Publiez une photo uniquement avec l’accord de la personne.')}
      libelle={libelleBouton}
      large
      occupe={occupe}
      onFermer={onAnnuler}
      onEnvoyer={() => onEnvoyer(v)}
    >
      <label>
        {trad('Nom')}
        <input className="gs-champ" {...champ('nom')} required minLength={2} maxLength={120} placeholder={trad('Prénom Nom')} autoFocus />
      </label>
      <div className="gs-modale__deux">
        <label>
          {trad('Fonction (français)')}
          <input className="gs-champ" {...champ('fonctionFr')} required minLength={2} maxLength={120} placeholder={trad('Responsable Assainissement')} />
        </label>
        <label>
          {trad('Fonction (English)')}
          <input className="gs-champ" {...champ('fonctionEn')} maxLength={120} placeholder={trad('Head of Sanitation')} />
        </label>
        <label>
          {trad('Présentation (français, facultatif)')}
          <input className="gs-champ" {...champ('presentationFr')} maxLength={400} />
        </label>
        <label>
          {trad('Presentation (English, optional)')}
          <input className="gs-champ" {...champ('presentationEn')} maxLength={400} />
        </label>
      </div>
      <ChampImage libelle={trad('Photo (facultatif)')} valeur={v.photo || null} dossier="equipe" onChange={(adresse) => setV({ ...v, photo: adresse })} />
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
  const gere = ctx.peut('site.gerer');
  const [ajout, setAjout] = useState(false);
  const [edition, setEdition] = useState<string | null>(null);
  const [vue, setVue] = useState<string | null>(null);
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
      trad('Ordre mis à jour.'),
      recharger,
    );
  }

  return (
    <>
      <EnTete
        titre={trad('Équipe dirigeante')}
        aide={trad('Les personnes présentées dans « Notre équipe dirigeante » sur le site web (direction, responsables…). Cette liste est indépendante du personnel de terrain : ajouter quelqu’un ici ne lui donne aucun accès.')}
        actions={
          gere ? <BoutonAjout onClick={() => { setAjout(true); setEdition(null); }}>{trad('Ajouter une personne')}</BoutonAjout> : undefined
        }
      />
      {gere ? null : <p className="gs-lecture-seule">{trad('Lecture seule : votre rôle permet de consulter cette page, pas de la modifier.')}</p>}

      {ajout ? (
        <FormulaireMembre
          titre={trad('Ajouter à l’équipe dirigeante')}
          initial={VIDE}
          libelleBouton={trad('Ajouter au site')}
          occupe={occupe}
          onAnnuler={() => setAjout(false)}
          onEnvoyer={(v) =>
            void agir(() => g('/equipe-site', { corps: versCorps(v) }), trad('Personne ajoutée à l’équipe dirigeante.'), () => {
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
            titre={tradf('Modifier {0}', m.nom)}
            initial={{
              nom: m.nom,
              fonctionFr: m.fonctionFr,
              fonctionEn: m.fonctionEn ?? '',
              presentationFr: m.presentationFr ?? '',
              presentationEn: m.presentationEn ?? '',
              photo: m.photo ?? '',
            }}
            libelleBouton={trad('Enregistrer')}
            occupe={occupe}
            onAnnuler={() => setEdition(null)}
            onEnvoyer={(v) =>
              void agir(() => g(`/equipe-site/${m.id}`, { methode: 'PATCH', corps: versCorps(v) }), trad('Modifications enregistrées.'), () => {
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
        <Vide icone="equipeSite">{trad('Personne pour l’instant. La section « Notre équipe dirigeante » n’apparaît pas sur le site tant que cette liste est vide.')}</Vide>
      ) : (
        <ul className="gs-cartes-liste gs-cartes-liste--grille gs-cartes-liste--larges">
          {visibles.map((m, i) => {
            const index = debut + i;
            return (
            <li key={m.id} className="gs-demande">
                <>
                  <div className="gs-demande__tete">
                    <button type="button" className="gs-personne-lien" onClick={() => setVue(m.id)} aria-label={tradf('Voir le profil de {0}', m.nom)}>
                      <Personne nom={m.nom} photo={m.photo} detail={`${m.fonctionFr}${m.fonctionEn ? ` · ${m.fonctionEn}` : ''}`} />
                    </button>
                    <Etat statut={m.visible ? 'VALIDE' : 'RECUE'} libelle={m.visible ? trad('Affichée sur le site') : trad('Masquée')} />
                  </div>
                  {m.presentationFr ? <p className="gs-demande__corps">{m.presentationFr}</p> : null}
                  {gere ? <div className="gs-actions-ligne gs-actions-ligne--petit">
                    <button className="gs-bouton" disabled={occupe || index === 0} onClick={() => deplacer(index, -1)} aria-label={tradf('Monter {0}', m.nom)} title={trad('Monter')}>
                      ↑
                    </button>
                    <button className="gs-bouton" disabled={occupe || index === donnees.length - 1} onClick={() => deplacer(index, 1)} aria-label={tradf('Descendre {0}', m.nom)} title={trad('Descendre')}>
                      ↓
                    </button>
                    <button className="gs-bouton" disabled={occupe} onClick={() => { setEdition(m.id); setAjout(false); }}>
                      {trad('Modifier')}
                    </button>
                    <button
                      className="gs-bouton"
                      disabled={occupe}
                      onClick={() =>
                        void agir(() => g(`/equipe-site/${m.id}`, { methode: 'PATCH', corps: { visible: !m.visible } }), m.visible ? trad('Masquée du site.') : trad('Affichée sur le site.'), recharger)
                      }
                    >
                      {m.visible ? trad('Masquer') : trad('Afficher')}
                    </button>
                    <Confirmer
                      libelle={trad('Supprimer')}
                      question={tradf('Retirer {0} de l’équipe dirigeante ? Cela ne supprime aucun accès au back-office.', m.nom)}
                      occupe={occupe}
                      onConfirme={() => void agir(() => g(`/equipe-site/${m.id}`, { methode: 'DELETE' }), trad('Personne retirée.'), recharger)}
                    />
                  </div> : null}
                </>
            </li>
          );
          })}
        </ul>
      )}
      {barre}
      {(() => {
        const m = vue ? donnees?.find((x) => x.id === vue) : undefined;
        if (!m) return null;
        return (
          <Tiroir
            etiquette={trad('Profil de la personne')}
            titre={
              <span className="gs-tiroir__titre-photo">
                <Avatar nom={m.nom} photo={m.photo} taille={48} />
                {m.nom}
              </span>
            }
            sousTitre={m.fonctionFr}
            etat={<Etat statut={m.visible ? 'VALIDE' : 'RECUE'} libelle={m.visible ? trad('Affichée sur le site') : trad('Masquée')} />}
            onFermer={() => setVue(null)}
            actions={
              gere ? (
                <button type="button" className="gs-bouton gs-bouton--plein" onClick={() => { setVue(null); setEdition(m.id); setAjout(false); }}>
                  {trad('Modifier')}
                </button>
              ) : undefined
            }
          >
            {m.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="gs-profil-photo" src={imageOptimisee(m.photo, 640, 640)} alt={m.nom} />
            ) : null}
            <Lignes
              lignes={[
                [trad('Fonction'), m.fonctionFr],
                [trad('Fonction (anglais)'), m.fonctionEn || null],
                [trad('Présentation'), m.presentationFr || null],
                [trad('Présentation (anglais)'), m.presentationEn || null],
              ]}
            />
          </Tiroir>
        );
      })()}
    </>
  );
}
