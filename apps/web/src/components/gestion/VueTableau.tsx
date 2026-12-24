'use client';

import type { Droit } from '@benime/shared';
import type { Tableau } from '@/lib/gestion-api';
import { formaterMontant } from '@/lib/format';
import { useCharge, type ContexteGestion, type PageGestion } from './contexte';
import { IconeGestion, type NomIconeGestion } from './IconesGestion';
import { dateFr, TYPE_DEMANDE } from './libelles';
import { BoutonGuide, Chargement } from './Petits';
import { localeDates, trad, tradf } from '@/lib/i18n-gestion';

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase())
    .join('') || '?';

interface Action {
  valeur: number;
  libelle: string;
  page: PageGestion;
  icone: NomIconeGestion;
  /** Droit qu'il faut pour voir la carte. */
  droit?: Droit;
  /** Onglet à ouvrir dans la page cible. */
  filtre?: string;
}

export function VueTableau({ ctx }: { ctx: ContexteGestion }) {
  const { donnees: d, erreur, recharger } = useCharge<Tableau>('/tableau', ctx);
  if (!d) return <Chargement erreur={erreur} onReessayer={recharger} forme="tableau-de-bord" />;

  // Ce qui attend une action en premier ; les chiffres de fond ensuite.
  const toutes: Action[] = [
    { valeur: d.comptesAValider, libelle: trad('comptes à valider'), page: 'abonnes', icone: 'abonnes', droit: 'abonnes.gerer', filtre: 'A_VALIDER' },
    { valeur: d.demandesARecevoir, libelle: trad('demandes à planifier'), page: 'demandes', icone: 'demandes', droit: 'demandes.voir' },
    { valeur: d.passagesAValider, libelle: trad('passages à valider'), page: 'tournees', icone: 'tournees', droit: 'tournees.gerer' },
    { valeur: d.equipesIncompletes, libelle: trad('équipes à planifier aujourd’hui'), page: 'planning', icone: 'planning', droit: 'planning.gerer' },
    { valeur: d.incidentsOuverts, libelle: trad('problèmes signalés'), page: 'parc', icone: 'message', droit: 'parc.gerer', filtre: 'incidents' },
    { valeur: d.entretiensAPrevoir, libelle: trad('entretiens ou papiers à prévoir'), page: 'parc', icone: 'parc', droit: 'parc.gerer', filtre: 'entretien' },
    { valeur: d.vehiculesEnPanne, libelle: trad('véhicules indisponibles'), page: 'parc', icone: 'parc', droit: 'parc.gerer', filtre: 'vehicules' },
    { valeur: d.paiementsARapprocher, libelle: trad('virements à rapprocher'), page: 'paiements', icone: 'paiements', droit: 'paiements.rapprocher' },
    { valeur: d.contactsATraiter, libelle: trad('messages du site à traiter'), page: 'zones', icone: 'message', droit: 'zones.voir' },
    { valeur: d.leadsEnAttente, libelle: trad('personnes à prévenir'), page: 'zones', icone: 'cloche', droit: 'zones.voir' },
  ];
  const actions = toutes.filter((a) => !a.droit || ctx.peut(a.droit));
  const enAttente = actions.filter((a) => a.valeur > 0);
  const total = enAttente.reduce((n, a) => n + a.valeur, 0);
  const premiere = enAttente[0];

  const prix = (francs: number) => formaterMontant(francs, d.devise);
  // Montants globaux (encaissements, crédit total) : seulement avec le droit « finances.voir ».
  const serie = d.serie ?? [];
  const max = Math.max(...serie.map((s) => s.montant), 1);
  const totalSemaine = serie.reduce((n, s) => n + s.montant, 0);
  const meilleur = serie.reduce((m, s) => (s.montant > m.montant ? s : m), serie[0] ?? { date: '', montant: 0 });
  const jour = (iso: string, long = false) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(localeDates(), { weekday: long ? 'long' : 'short', timeZone: 'UTC' });
  const dateLongue = new Date().toLocaleDateString(localeDates(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const aujourdhui = dateLongue.charAt(0).toUpperCase() + dateLongue.slice(1);

  const stats: Array<{ libelle: string; valeur: string; icone: NomIconeGestion }> = [
    { libelle: trad('Abonnés actifs'), valeur: String(d.menagesActifs), icone: 'abonnes' },
    ...(d.encaisseMois !== null ? [{ libelle: trad('Encaissé ce mois'), valeur: prix(d.encaisseMois), icone: 'paiements' as const }] : []),
    ...(d.creditTotal !== null ? [{ libelle: trad('Crédit total des abonnés'), valeur: prix(d.creditTotal), icone: 'portefeuille' as const }] : []),
    { libelle: trad('Communes desservies'), valeur: String(d.communesOuvertes), icone: 'zones' },
  ];

  return (
    <>
      <header className="gt-hero">
        <div className="gt-hero__texte">
          <p className="gt-hero__date">
            {aujourdhui}
            <BoutonGuide />
          </p>
          <h1>{trad('Bonjour')}{' '}{ctx.agent.nom.split(' ')[0]}</h1>
          <p className="gt-hero__resume">
            {total === 0
              ? trad('Tout est à jour : rien n’attend votre action pour le moment.')
              : tradf('{0} {1} votre attention aujourd’hui.', total, total > 1 ? trad('choses demandent') : trad('chose demande'))}
          </p>
        </div>
        {premiere ? (
          <button className="gt-hero__bouton" onClick={() => ctx.aller(premiere.page, premiere.filtre)}>
            {trad('Commencer :')}{' '}{premiere.libelle}
            <IconeGestion nom="fleche" taille={18} />
          </button>
        ) : (
          <span className="gt-hero__ok" aria-hidden="true">
            <IconeGestion nom="coche" taille={40} />
          </span>
        )}
      </header>

      <section aria-label={trad('À traiter')} className="gt-section">
        <h2 className="gt-titre">{trad('À traiter')}</h2>
        {enAttente.length > 0 ? (
          <div className="gt-actions">
            {enAttente.map((a) => (
              <button key={a.libelle} className="gt-action gt-action--active" onClick={() => ctx.aller(a.page, a.filtre)}>
                <span className="gt-puce" aria-hidden="true">
                  <IconeGestion nom={a.icone} taille={22} />
                </span>
                <strong>{a.valeur}</strong>
                <span className="gt-action__libelle">{a.libelle}</span>
                <IconeGestion nom="fleche" taille={18} />
              </button>
            ))}
          </div>
        ) : null}
        {/* Ce qui est à jour : une ligne de pastilles, pour ne pas remplir l'écran de zéros. */}
        {actions.length > enAttente.length ? (
          <div className="gt-ajour">
            <span className="gt-ajour__titre">
              <IconeGestion nom="coche" taille={16} />
              {trad('À jour')}
            </span>
            {actions
              .filter((a) => a.valeur === 0)
              .map((a) => (
                <button key={a.libelle} type="button" className="gt-ajour__puce" onClick={() => ctx.aller(a.page, a.filtre)}>
                  {a.libelle}
                </button>
              ))}
          </div>
        ) : null}
      </section>

      <section aria-label={trad('Chiffres clés')} className="gt-stats">
        {stats.map((s) => (
          <div key={s.libelle} className="gt-stat">
            <span className="gt-puce gt-puce--vert" aria-hidden="true">
              <IconeGestion nom={s.icone} taille={22} />
            </span>
            <div>
              <span className="gt-stat__libelle">{s.libelle}</span>
              <strong>{s.valeur}</strong>
            </div>
          </div>
        ))}
      </section>

      <div className={d.serie ? 'gt-deux' : 'gt-deux gt-deux--seul'}>
        {d.serie ? (
        <section className="gs-panneau gt-graphique">
          <div className="gt-graphique__tete">
            <div>
              <h2>{trad('Encaissements des 7 derniers jours')}</h2>
              <p className="gs-discret">
                {totalSemaine > 0
                  ? tradf('Meilleur jour : {0} ({1})', jour(meilleur.date, true), prix(meilleur.montant))
                  : trad('Aucun encaissement cette semaine.')}
              </p>
            </div>
            <strong className="gt-graphique__total">{prix(totalSemaine)}</strong>
          </div>
          <div className="gt-barres" role="img" aria-label={tradf('Encaissements par jour, total {0}', prix(totalSemaine))}>
            {serie.map((s, i) => (
              <div key={s.date} className="gt-barre" title={`${jour(s.date, true)} : ${prix(s.montant)}`}>
                <span className="gt-barre__valeur">{s.montant ? prix(s.montant) : ''}</span>
                <span className="gt-barre__zone">
                  <span
                    className={`gt-barre__fut${i === serie.length - 1 ? ' gt-barre__fut--jour' : ''}`}
                    style={{ height: `${Math.max((s.montant / max) * 100, s.montant ? 4 : 0)}%` }}
                  />
                </span>
                <span className="gt-barre__jour">{jour(s.date)}</span>
              </div>
            ))}
          </div>
        </section>
        ) : null}

        {ctx.peut('demandes.voir') ? (
          <section className="gs-panneau gt-recentes">
            <div className="gs-panneau__tete">
              <h2>{trad('Demandes les plus anciennes')}</h2>
              <button className="app-lien" onClick={() => ctx.aller('demandes')}>
                {trad('Tout voir')}
              </button>
            </div>
            {d.dernieresDemandes.length === 0 ? (
              <p className="gt-vide">
                <IconeGestion nom="coche" taille={28} />
                {trad('Aucune demande en attente.')}
              </p>
            ) : (
              <ul className="gt-demandes">
                {d.dernieresDemandes.map((x) => (
                  <li key={x.id}>
                    <span className="gt-avatar" aria-hidden="true">{initiales(x.menage.nom)}</span>
                    <div>
                      <strong>{x.menage.nom}</strong>
                      <span className="gs-discret">
                        {x.menage.avenue}, {x.menage.commune.nom}
                      </span>
                      <span className="gs-discret">
                        {x.reference} · {TYPE_DEMANDE[x.type]}
                        {x.dateSouhaitee ? ` · ${dateFr(x.dateSouhaitee)}` : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
      </div>
    </>
  );
}
