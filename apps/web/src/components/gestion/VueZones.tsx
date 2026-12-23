'use client';

import { useState } from 'react';
import { g, type CommuneGestion, type ContactGestion, type Page } from '@/lib/gestion-api';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, dateHeureFr, STATUT_COMMUNE } from './libelles';
import { BoutonDetail, cliquable, Lignes, Tiroir } from './Fiche';
import { Chargement, Confirmer, EnTete, Etat, Onglets, Pagination, TAILLE_PAGE, Vide, usePageLocale } from './Petits';
import { trad, tradf } from '@/lib/i18n-gestion';

export function VueZones({ ctx }: { ctx: ContexteGestion }) {
  const { donnees, erreur, recharger } = useCharge<CommuneGestion[]>('/communes', ctx);
  const [pageMessages, setPageMessages] = useState(1);
  const { donnees: pageContacts, recharger: rechargerContacts } = useCharge<Page<ContactGestion> & { aTraiter: number }>(`/contacts?page=${pageMessages}&taille=${TAILLE_PAGE}`, ctx);
  const contacts = pageContacts?.elements;
  const { occupe, agir } = useAction(ctx);
  const [onglet, setOnglet] = useState<'communes' | 'messages'>('communes');
  const [detail, setDetail] = useState<{ quoi: 'commune' | 'message'; id: string } | null>(null);
  const aTraiter = pageContacts?.aTraiter ?? 0;
  const enAttente = (donnees ?? []).reduce((n, c) => n + (c.statut === 'OUVERTE' ? c.leadsEnAttente : 0), 0);

  const ouvertes = (donnees ?? []).filter((c) => c.statut === 'OUVERTE');
  const autres = (donnees ?? []).filter((c) => c.statut !== 'OUVERTE');
  const { visibles: communesVisibles, barre: communesBarre } = usePageLocale([...ouvertes, ...autres]);

  const traiter = (m: ContactGestion) =>
    !m.traiteLe ? (
      <button className="gs-bouton" disabled={occupe} onClick={() => void agir(() => g(`/contacts/${m.id}/traiter`, { corps: {} }), trad('Message marqué comme traité.'), rechargerContacts)}>
        {trad('Marquer traité')}
      </button>
    ) : null;
  const commune = detail?.quoi === 'commune' ? donnees?.find((c) => c.slug === detail.id) : undefined;
  const message = detail?.quoi === 'message' ? contacts?.find((m) => m.id === detail.id) : undefined;

  return (
    <>
      <EnTete
        titre={trad('Zones et contacts')}
        aide={trad('Ouvrir une commune la montre en vert sur le site. Ensuite, prévenez par SMS les personnes qui attendaient.')}
      />

      <Onglets
        etiquette={trad('Zones et messages')}
        actif={onglet}
        onChange={setOnglet}
        onglets={[
          { id: 'communes', libelle: trad('Communes'), compte: enAttente },
          { id: 'messages', libelle: trad('Messages du site'), compte: aTraiter },
        ]}
      />

      {onglet !== 'communes' ? null : !donnees ? (
        <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" />
      ) : (
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>{trad('Commune')}</th>
                <th>{trad('État sur le site')}</th>
                <th className="gs-droite">{trad('Abonnés')}</th>
                <th className="gs-droite">{trad('À prévenir')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {communesVisibles.map((c) => (
                <tr key={c.slug} className="gs-cliquable" {...cliquable(() => setDetail({ quoi: 'commune', id: c.slug }), tradf('Voir le détail de {0}', c.nom))}>
                  <td>
                    <strong>{c.nom}</strong>
                    {c.ouverteLe ? <span className="gs-discret">{trad('depuis le')}{' '}{dateFr(c.ouverteLe)}</span> : null}
                  </td>
                  <td>
                    <select
                      className="gs-champ gs-champ--discret"
                      value={c.statut}
                      disabled={occupe || !ctx.peut('zones.gerer')}
                      aria-label={tradf('État de {0}', c.nom)}
                      onChange={(e) => void agir(() => g(`/communes/${c.slug}`, { methode: 'PATCH', corps: { statut: e.target.value } }), tradf('{0} : état mis à jour.', c.nom), recharger)}
                    >
                      {Object.entries(STATUT_COMMUNE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td className="gs-droite">{c.menages}</td>
                  <td className="gs-droite">{c.leadsEnAttente}</td>
                  <td className="gs-droite">
                    {ctx.peut('zones.gerer') && c.statut === 'OUVERTE' && c.leadsEnAttente > 0 ? (
                      <Confirmer
                        danger={false}
                        libelle={trad('Prévenir')}
                        question={tradf('Envoyer un SMS aux {0} personnes qui attendent {1} ?', c.leadsEnAttente, c.nom)}
                        occupe={occupe}
                        onConfirme={() =>
                          void agir(
                            async () => {
                              const r = await g<{ envoyes: number; echecs: number }>(`/communes/${c.slug}/prevenir`, { corps: {} });
                              ctx.annoncer(tradf('{0} SMS envoyés{1}.', r.envoyes, r.echecs ? tradf(', {0} échecs', r.echecs) : ''), r.echecs === 0);
                            },
                            '',
                            recharger,
                          )
                        }
                      />
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {onglet === 'communes' ? communesBarre : null}

      {onglet !== 'messages' ? null : !contacts ? (
        <Chargement />
      ) : contacts.length === 0 ? (
        <Vide>{trad('Aucun message.')}</Vide>
      ) : (
        <ul className="gs-cartes-liste">
          {contacts.map((m) => (
            <li key={m.id} className="gs-demande gs-cliquable" {...cliquable(() => setDetail({ quoi: 'message', id: m.id }), trad('Voir le détail du message'))}>
              <div className="gs-demande__tete">
                <div>
                  <strong>{m.nom}</strong>
                  <div className="gs-discret">
                    <a href={`tel:${m.telephone}`}>{m.telephone}</a>
                    {m.email ? <> · <a href={`mailto:${m.email}`}>{m.email}</a></> : null} · {dateHeureFr(m.creeLe)}
                  </div>
                </div>
                <Etat statut={m.traiteLe ? 'TERMINEE' : 'RECUE'} libelle={m.traiteLe ? trad('Traité') : trad('À traiter')} />
              </div>
              <p className="gs-demande__corps">{m.message}</p>
              <div className="gs-actions-ligne">
                {traiter(m)}
                <BoutonDetail onClick={() => setDetail({ quoi: 'message', id: m.id })} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {commune ? (
        <Tiroir
          etiquette={trad('Détail de la commune')}
          titre={commune.nom}
          etat={<Etat statut={commune.statut} libelle={STATUT_COMMUNE[commune.statut] ?? commune.statut} />}
          onFermer={() => setDetail(null)}
          actions={
            ctx.peut('abonnes.voir') || ctx.peut('abonnes.gerer') ? (
              <button type="button" className="gs-bouton gs-bouton--plein" onClick={() => ctx.aller('abonnes', `zone:${commune.slug}`)}>
                {trad('Voir ses abonnés')}
              </button>
            ) : null
          }
        >
          <Lignes
            lignes={[
              [trad('État sur le site'), STATUT_COMMUNE[commune.statut] ?? commune.statut],
              [trad('Desservie depuis le'), commune.ouverteLe ? dateFr(commune.ouverteLe) : null],
              [trad('Abonnés'), String(commune.menages)],
              [trad('Personnes à prévenir'), String(commune.leadsEnAttente)],
            ]}
          />
          <p className="gs-discret">
            {commune.statut === 'OUVERTE'
              ? trad('La commune apparaît en vert sur le site : les habitants peuvent s’inscrire.')
              : trad('Les habitants peuvent demander à être prévenus de son ouverture depuis le site.')}
          </p>
        </Tiroir>
      ) : null}
      {message ? (
        <Tiroir
          etiquette={trad('Détail du message')}
          titre={message.nom}
          sousTitre={dateHeureFr(message.creeLe)}
          etat={<Etat statut={message.traiteLe ? 'TERMINEE' : 'RECUE'} libelle={message.traiteLe ? trad('Traité') : trad('À traiter')} />}
          onFermer={() => setDetail(null)}
          actions={
            <>
              <a className="gs-bouton" href={`tel:${message.telephone}`}>{trad('Appeler')}</a>
              {message.email ? <a className="gs-bouton" href={`mailto:${message.email}`}>{trad('Écrire un e-mail')}</a> : null}
              {traiter(message)}
            </>
          }
        >
          <p className="gs-detail__message">{message.message}</p>
          <Lignes
            lignes={[
              [trad('Téléphone'), message.telephone],
              [trad('E-mail'), message.email],
              [trad('Reçu le'), dateHeureFr(message.creeLe)],
              [trad('Traité le'), message.traiteLe ? dateHeureFr(message.traiteLe) : null],
            ]}
          />
        </Tiroir>
      ) : null}
      {onglet === 'messages' && pageContacts && pageContacts.total > TAILLE_PAGE ? (
        <Pagination page={pageMessages} taille={TAILLE_PAGE} total={pageContacts.total} onChange={setPageMessages} />
      ) : null}
    </>
  );
}
