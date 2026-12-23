'use client';

import { LIBELLES_RUBRIQUE, RUBRIQUES, type Rubrique } from '@benime/shared';
import { useState } from 'react';
import { g, type Page, type PublicationGestion } from '@/lib/gestion-api';
import { afficheVideo, imageOptimisee, videoOptimisee } from '@/lib/images';
import { langueGestion, trad, tradf } from '@/lib/i18n-gestion';
import { ChampImage, ChampVideo } from './ChampImage';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { BoutonDetail, cliquable, Lignes, Tiroir } from './Fiche';
import { dateFr } from './libelles';
import { BoutonAjout, Chargement, Confirmer, EnTete, Etat, ModaleFormulaire, Pagination, Vide } from './Petits';

type Saisie = Omit<PublicationGestion, 'id' | 'publieLe' | 'auteur' | 'creeLe'>;

const VIDE: Saisie = {
  titre: '',
  texte: '',
  titreEn: '',
  texteEn: '',
  photo: null,
  video: null,
  rubrique: 'ANNONCE',
  publiee: false,
  surSite: true,
  pourAbonnes: true,
  pourEquipes: false,
};

/** Pour qui la publication est visible, en quelques mots. */
const publics = (p: Pick<PublicationGestion, 'surSite' | 'pourAbonnes' | 'pourEquipes'>) =>
  [p.surSite ? trad('Site public') : null, p.pourAbonnes ? trad('Abonnés') : null, p.pourEquipes ? trad('Équipes de terrain') : null]
    .filter(Boolean)
    .join(' · ');

/**
 * Fil d'actualités : on écrit une publication (titre, texte, photo, version anglaise facultative),
 * on choisit son public (site, abonnés, équipes), puis on la publie.
 */
export function VueActualites({ ctx }: { ctx: ContexteGestion }) {
  const [page, setPage] = useState(1);
  const { donnees, erreur, recharger } = useCharge<Page<PublicationGestion>>(`/publications?page=${page}&taille=12`, ctx);
  const { occupe, agir } = useAction(ctx);
  const gere = ctx.peut('site.gerer');
  const [edition, setEdition] = useState<PublicationGestion | 'nouvelle' | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [s, setS] = useState<Saisie>(VIDE);
  const vue = detail ? donnees?.elements.find((p) => p.id === detail) : undefined;

  function ouvrir(p: PublicationGestion | 'nouvelle') {
    setDetail(null);
    setEdition(p);
    setS(
      p === 'nouvelle'
        ? VIDE
        : { titre: p.titre, texte: p.texte, titreEn: p.titreEn ?? '', texteEn: p.texteEn ?? '', photo: p.photo, video: p.video, rubrique: p.rubrique ?? 'ANNONCE', publiee: p.publiee, surSite: p.surSite, pourAbonnes: p.pourAbonnes, pourEquipes: p.pourEquipes },
    );
  }

  const basculerPublication = (p: PublicationGestion) =>
    void agir(
      () => g(`/publications/${p.id}`, { methode: 'PATCH', corps: { publiee: !p.publiee } }),
      p.publiee ? trad('Publication retirée.') : trad('Publication en ligne.'),
      recharger,
    );

  const actions = (p: PublicationGestion) => !gere ? null : (
    <>
      <button type="button" className={`gs-bouton${p.publiee ? '' : ' gs-bouton--plein'}`} disabled={occupe} onClick={() => basculerPublication(p)}>
        {p.publiee ? trad('Retirer') : trad('Publier')}
      </button>
      <button type="button" className="gs-bouton" onClick={() => ouvrir(p)}>
        {trad('Modifier')}
      </button>
      <Confirmer
        libelle={trad('Supprimer')}
        question={trad('Supprimer définitivement cette publication ?')}
        occupe={occupe}
        onConfirme={() =>
          agir(() => g(`/publications/${p.id}`, { methode: 'DELETE' }), trad('Publication supprimée.'), () => {
            setDetail(null);
            recharger();
          })
        }
      />
    </>
  );

  return (
    <>
      <EnTete
        titre={trad('Actualités')}
        aide={trad('Le fil d’actualités : sur le site public, dans l’espace des abonnés et dans l’application des équipes, selon le public choisi.')}
        actions={gere ? <BoutonAjout onClick={() => ouvrir('nouvelle')}>{trad('Nouvelle publication')}</BoutonAjout> : undefined}
      />
      {gere ? null : <p className="gs-lecture-seule">{trad('Lecture seule : votre rôle permet de consulter cette page, pas de la modifier.')}</p>}

      {edition ? (
        <ModaleFormulaire
          titre={edition === 'nouvelle' ? trad('Nouvelle publication') : trad('Modifier la publication')}
          aide={trad('Choisissez qui la voit. Une publication en brouillon n’apparaît nulle part.')}
          large
          occupe={occupe}
          desactive={!s.surSite && !s.pourAbonnes && !s.pourEquipes}
          onFermer={() => setEdition(null)}
          onEnvoyer={() => {
            const corps = { ...s, titreEn: s.titreEn?.trim() || null, texteEn: s.texteEn?.trim() || null };
            void agir(
              () => (edition === 'nouvelle' ? g('/publications', { corps }) : g(`/publications/${edition.id}`, { methode: 'PATCH', corps })),
              s.publiee ? trad('Publication en ligne.') : trad('Publication enregistrée en brouillon.'),
              () => {
                setEdition(null);
                recharger();
              },
            );
          }}
        >
          <label>
            {trad('Rubrique')}
            <select className="gs-champ" value={s.rubrique} onChange={(e) => setS({ ...s, rubrique: e.target.value as Rubrique })}>
              {RUBRIQUES.map((r) => (
                <option key={r} value={r}>
                  {LIBELLES_RUBRIQUE[r][langueGestion()]}
                </option>
              ))}
            </select>
            <span className="gs-discret">{trad('Sert de filtre sur la page Actualités du site.')}</span>
          </label>
          <label>
            {trad('Titre')}
            <input className="gs-champ" value={s.titre} onChange={(e) => setS({ ...s, titre: e.target.value })} required minLength={3} maxLength={140} autoFocus />
          </label>
          <label>
            {trad('Texte')}
            <textarea className="gs-champ" rows={6} value={s.texte} onChange={(e) => setS({ ...s, texte: e.target.value })} required minLength={3} maxLength={4000} />
          </label>
          <div className="gs-images">
            <ChampImage libelle={trad('Photo (facultatif)')} valeur={s.photo} dossier="actualites" onChange={(photo) => setS({ ...s, photo: photo || null })} />
            <ChampVideo libelle={trad('Vidéo courte (facultatif)')} valeur={s.video} onChange={(video) => setS({ ...s, video: video || null })} />
          </div>
          <fieldset className="gs-cases">
            <legend>{trad('Qui la voit ?')}</legend>
            <label>
              <input type="checkbox" checked={s.surSite} onChange={(e) => setS({ ...s, surSite: e.target.checked })} />
              {trad('Site public (page Actualités)')}
            </label>
            <label>
              <input type="checkbox" checked={s.pourAbonnes} onChange={(e) => setS({ ...s, pourAbonnes: e.target.checked })} />
              {trad('Espace des abonnés')}
            </label>
            <label>
              <input type="checkbox" checked={s.pourEquipes} onChange={(e) => setS({ ...s, pourEquipes: e.target.checked })} />
              {trad('Application des équipes de terrain')}
            </label>
            {!s.surSite && !s.pourAbonnes && !s.pourEquipes ? <span className="gs-discret">{trad('Choisissez au moins un public.')}</span> : null}
          </fieldset>
          <details className="gs-secteur__bloc">
            <summary>{trad('Version anglaise (facultatif)')}</summary>
            <label>
              {trad('Titre en anglais')}
              <input className="gs-champ" value={s.titreEn ?? ''} onChange={(e) => setS({ ...s, titreEn: e.target.value })} maxLength={140} />
            </label>
            <label>
              {trad('Texte en anglais')}
              <textarea className="gs-champ" rows={4} value={s.texteEn ?? ''} onChange={(e) => setS({ ...s, texteEn: e.target.value })} maxLength={4000} />
            </label>
          </details>
          <label className="gs-case">
            <input type="checkbox" checked={s.publiee} onChange={(e) => setS({ ...s, publiee: e.target.checked })} />
            {trad('Publier tout de suite')}
          </label>
        </ModaleFormulaire>
      ) : null}

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : donnees.elements.length === 0 ? (
        <Vide icone="messages" action={gere ? <BoutonAjout onClick={() => ouvrir('nouvelle')}>{trad('Nouvelle publication')}</BoutonAjout> : undefined}>
          {trad('Aucune publication. Annoncez une nouvelle commune, un changement de jour de passage ou une consigne pour les équipes.')}
        </Vide>
      ) : (
        <ul className="gs-cartes-liste gs-actus">
          {donnees.elements.map((p) => (
            <li key={p.id} className="gs-demande gs-cliquable gs-actu" {...cliquable(() => setDetail(p.id), tradf('Voir le détail de {0}', p.titre))}>
              {p.video ? (
                <div className="gs-actu__video">
                  <img className="gs-actu__photo" src={afficheVideo(p.video)} alt="" loading="lazy" />
                  <span className="gs-actu__lecture" aria-label={trad('Vidéo')}>▶</span>
                </div>
              ) : p.photo ? (
                <img className="gs-actu__photo" src={imageOptimisee(p.photo, 480, 270)} alt="" loading="lazy" />
              ) : null}
              <div className="gs-demande__tete">
                <strong>{p.titre}</strong>
                <Etat statut={p.publiee ? 'VALIDE' : 'RECUE'} libelle={p.publiee ? trad('En ligne') : trad('Brouillon')} />
              </div>
              <p className="gs-demande__corps gs-actu__texte">{p.texte}</p>
              <p className="gs-discret">
                {LIBELLES_RUBRIQUE[p.rubrique ?? 'ANNONCE']?.[langueGestion()]} · {p.publieLe ? tradf('Publiée le {0}', dateFr(p.publieLe)) : tradf('Créée le {0}', dateFr(p.creeLe))} · {publics(p)}
              </p>
              <div className="gs-actions-ligne">
                {actions(p)}
                <BoutonDetail onClick={() => setDetail(p.id)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {donnees && donnees.total > donnees.taille ? <Pagination page={donnees.page} taille={donnees.taille} total={donnees.total} onChange={setPage} /> : null}

      {vue ? (
        <Tiroir
          etiquette={trad('Détail de la publication')}
          titre={vue.titre}
          sousTitre={vue.publieLe ? tradf('Publiée le {0}', dateFr(vue.publieLe)) : trad('Brouillon')}
          etat={<Etat statut={vue.publiee ? 'VALIDE' : 'RECUE'} libelle={vue.publiee ? trad('En ligne') : trad('Brouillon')} />}
          onFermer={() => setDetail(null)}
          actions={actions(vue)}
        >
          {vue.video ? (
            <video className="gs-actu__photo gs-actu__photo--grande" src={videoOptimisee(vue.video)} poster={afficheVideo(vue.video)} controls playsInline preload="metadata" />
          ) : null}
          {vue.photo && !vue.video ? <img className="gs-actu__photo gs-actu__photo--grande" src={imageOptimisee(vue.photo, 960, 540)} alt="" /> : null}
          <p className="gs-detail__message">{vue.texte}</p>
          <Lignes
            lignes={[
              [trad('Visible par'), publics(vue)],
              [trad('Titre en anglais'), vue.titreEn],
              [trad('Texte en anglais'), vue.texteEn],
              [trad('Écrite par'), vue.auteur],
              [trad('Créée le'), dateFr(vue.creeLe)],
            ]}
          />
        </Tiroir>
      ) : null}
    </>
  );
}
