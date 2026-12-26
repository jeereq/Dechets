'use client';

import { BoutonDetail, cliquable, Lignes, Tiroir } from './Fiche';
import { afficheVideo, imageOptimisee, videoOptimisee } from '@/lib/images';
import { useState } from 'react';
import { g, type RealisationGestion } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { ChampImage, ChampVideo } from './ChampImage';
import { dateFr } from './libelles';
import { BoutonAjout, Chargement, Chiffres, Confirmer, EnTete, Etat, ModaleFormulaire, Onglets, Vide, usePageLocale } from './Petits';
import { trad, tradf } from '@/lib/i18n-gestion';

export function VueRealisations({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<RealisationGestion[]>('/realisations', ctx);
  const { occupe, agir } = useAction(ctx);
  const gere = ctx.peut('site.gerer');
  const [ajout, setAjout] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<'toutes' | 'publiees' | 'brouillons'>('toutes');
  const [lieu, setLieu] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [legende, setLegende] = useState('');
  const [photoAvant, setPhotoAvant] = useState('');
  const [photoApres, setPhotoApres] = useState('');
  const [video, setVideo] = useState('');

  const liste = (donnees ?? []).filter((r) => filtre === 'toutes' || (filtre === 'publiees' ? r.publiee : !r.publiee));
  const { visibles, barre } = usePageLocale(liste, filtre);

  return (
    <>
      <EnTete
        titre={trad('Réalisations')}
        aide={trad('Les chantiers et nettoyages montrés sur la page « Nos réalisations ». Une réalisation apparaît sur le site quand elle est publiée et qu’elle a ses deux photos ; sans aucune, la section disparaît.')}
        actions={gere ? <BoutonAjout onClick={() => setAjout(true)}>{trad('Ajouter une réalisation')}</BoutonAjout> : undefined}
      />
      {gere ? null : <p className="gs-lecture-seule">{trad('Lecture seule : votre rôle permet de consulter cette page, pas de la modifier.')}</p>}

      {ajout ? (
        <ModaleFormulaire
          titre={trad('Ajouter une réalisation')}
          aide={trad('Elle est créée en brouillon : publiez-la quand ses deux photos sont prêtes.')}
          large
          occupe={occupe}
          onFermer={() => setAjout(false)}
          onEnvoyer={() =>
            void agir(
              () => g('/realisations', { corps: { lieu, date: `${date}T12:00:00.000Z`, legende: legende || null, photoAvant, photoApres, video: video || null, publiee: false } }),
              trad('Réalisation ajoutée en brouillon.'),
              () => {
                setAjout(false);
                setLieu('');
                setLegende('');
                setPhotoAvant('');
                setPhotoApres('');
                setVideo('');
                recharger();
              },
            )
          }
        >
          <div className="gs-modale__deux">
            <label>
              {trad('Lieu')}
              <input className="gs-champ" value={lieu} onChange={(e) => setLieu(e.target.value)} required minLength={2} autoFocus placeholder={trad('Avenue de la Paix, Lingwala')} />
            </label>
            <label>
              {trad('Date')}
              <input className="gs-champ" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
          </div>
          <label>
            {trad('Légende (facultatif)')}
            <textarea className="gs-champ" rows={3} value={legende} onChange={(e) => setLegende(e.target.value)} maxLength={400} />
          </label>
          <div className="gs-images">
            <ChampImage libelle={trad('Photo avant')} valeur={photoAvant || null} dossier="realisations" onChange={setPhotoAvant} />
            <ChampImage libelle={trad('Photo après')} valeur={photoApres || null} dossier="realisations" onChange={setPhotoApres} />
          </div>
          <ChampVideo libelle={trad('Courte vidéo (facultatif, 60 s au plus)')} valeur={video || null} dossier="realisations" onChange={setVideo} />
        </ModaleFormulaire>
      ) : null}

      {donnees && donnees.length > 0 ? (
        <Chiffres
          elements={[
            { libelle: trad('Publiées'), valeur: donnees.filter((r) => r.publiee).length, ton: 'ok' },
            { libelle: trad('Brouillons'), valeur: donnees.filter((r) => !r.publiee).length },
            { libelle: trad('Photos manquantes'), valeur: donnees.filter((r) => !r.photoAvant || !r.photoApres).length, ton: donnees.some((r) => !r.photoAvant || !r.photoApres) ? 'attention' : undefined },
          ]}
        />
      ) : null}

      <Onglets
        etiquette={trad('État des réalisations')}
        actif={filtre}
        onChange={setFiltre}
        onglets={[
          { id: 'toutes', libelle: trad('Toutes') },
          { id: 'publiees', libelle: trad('Publiées') },
          { id: 'brouillons', libelle: trad('Brouillons') },
        ]}
      />

      {!donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} />
      ) : liste.length === 0 ? (
        <Vide icone="realisations" action={donnees.length === 0 && gere ? <BoutonAjout onClick={() => setAjout(true)}>{trad('Ajouter une réalisation')}</BoutonAjout> : undefined}>{donnees.length === 0 ? trad('Aucune réalisation enregistrée.') : trad('Aucune réalisation dans cet onglet.')}</Vide>
      ) : (
        <ul className="gs-cartes-liste gs-cartes-liste--grille gs-cartes-liste--larges">
          {visibles.map((r) => (
            <li key={r.id} className="gs-demande gs-cliquable" {...cliquable(() => setDetail(r.id), tradf('Voir le détail de {0}', r.lieu))}>
              <div className="gs-demande__tete">
                <div>
                  <strong>{r.lieu}</strong>
                  <div className="gs-discret">{dateFr(r.date)}</div>
                </div>
                <Etat statut={r.publiee ? 'VALIDE' : 'RECUE'} libelle={r.publiee ? trad('Publiée') : trad('Brouillon')} />
              </div>
              {r.legende ? <p className="gs-demande__corps">{r.legende}</p> : null}
              {r.publiee && (!r.photoAvant || !r.photoApres) ? (
                <p className="gs-discret">{trad('Publiée, mais invisible sur le site tant qu’il manque la photo avant ou après.')}</p>
              ) : null}
              <div className="gs-images">
                {(['photoAvant', 'photoApres'] as const).map((cle) => (
                  <ChampImage
                    key={cle}
                    libelle={cle === 'photoAvant' ? trad('Photo avant') : trad('Photo après')}
                    valeur={r[cle]}
                    dossier="realisations"
                    desactive={occupe || !gere}
                    onChange={(adresse) =>
                      agir(() => g(`/realisations/${r.id}`, { methode: 'PATCH', corps: { [cle]: adresse } }), adresse ? trad('Photo enregistrée.') : trad('Photo retirée.'), recharger).then(() => undefined)
                    }
                  />
                ))}
              </div>
              <ChampVideo
                libelle={trad('Courte vidéo (facultatif)')}
                valeur={r.video ?? null}
                dossier="realisations"
                desactive={occupe || !gere}
                onChange={(adresse) =>
                  agir(() => g(`/realisations/${r.id}`, { methode: 'PATCH', corps: { video: adresse || null } }), adresse ? trad('Vidéo enregistrée.') : trad('Vidéo retirée.'), recharger).then(() => undefined)
                }
              />
              <div className="gs-actions-ligne">
                {gere ? <button
                  className="gs-bouton"
                  disabled={occupe}
                  onClick={() => void agir(() => g(`/realisations/${r.id}`, { methode: 'PATCH', corps: { publiee: !r.publiee } }), r.publiee ? trad('Retirée de la publication.') : trad('Publiée.'), recharger)}
                >
                  {r.publiee ? trad('Dépublier') : trad('Publier')}
                </button> : null}
                <BoutonDetail onClick={() => setDetail(r.id)} />
                {gere ? <Confirmer libelle={trad('Supprimer')} question={trad('Supprimer définitivement cette réalisation ?')} occupe={occupe} onConfirme={() => void agir(() => g(`/realisations/${r.id}`, { methode: 'DELETE' }), trad('Réalisation supprimée.'), recharger)} /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {barre}
      {(() => {
        const vue = detail ? donnees?.find((x) => x.id === detail) : undefined;
        if (!vue) return null;
        return (
          <Tiroir
            etiquette={trad('Détail de la réalisation')}
            titre={vue.lieu}
            sousTitre={dateFr(vue.date)}
            etat={<Etat statut={vue.publiee ? 'VALIDE' : 'RECUE'} libelle={vue.publiee ? trad('Publiée') : trad('Brouillon')} />}
            onFermer={() => setDetail(null)}
          >
            {vue.legende ? <p className="gs-detail__message">{vue.legende}</p> : null}
            <div className="gs-detail__photos">
              {(['photoAvant', 'photoApres'] as const).map((cle) => (
                <figure key={cle}>
                  {vue[cle] ? <img src={imageOptimisee(vue[cle], 800, 600)} alt={cle === 'photoAvant' ? trad('Photo avant') : trad('Photo après')} /> : <div className="gs-detail__sans-photo">{trad('Pas de photo')}</div>}
                  <figcaption>{cle === 'photoAvant' ? trad('Avant') : trad('Après')}</figcaption>
                </figure>
              ))}
            </div>
            {vue.video ? <video className="gs-actu__photo gs-actu__photo--grande" src={videoOptimisee(vue.video)} poster={afficheVideo(vue.video)} controls playsInline preload="metadata" /> : null}
            <Lignes
              lignes={[
                [trad('Lieu'), vue.lieu],
                [trad('Date'), dateFr(vue.date)],
                [trad('Sur le site'), vue.publiee ? (vue.photoAvant && vue.photoApres ? trad('Visible') : trad('Invisible : il manque une photo')) : trad('Non publiée')],
              ]}
            />
          </Tiroir>
        );
      })()}
    </>
  );
}
