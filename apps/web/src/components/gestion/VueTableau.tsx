'use client';

import type { Droit } from '@benime/shared';
import type { Tableau } from '@/lib/gestion-api';
import { formaterMontant } from '@/lib/format';
import { useCharge, type ContexteGestion, type PageGestion } from './contexte';
import { IconeGestion, type NomIconeGestion } from './IconesGestion';
import { dateFr, TYPE_DEMANDE } from './libelles';
import { BoutonGuide, Chargement } from './Petits';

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
    { valeur: d.comptesAValider, libelle: 'comptes à valider', page: 'abonnes', icone: 'abonnes', droit: 'abonnes.gerer', filtre: 'A_VALIDER' },
    { valeur: d.demandesARecevoir, libelle: 'demandes à planifier', page: 'demandes', icone: 'demandes', droit: 'demandes.voir' },
    { valeur: d.passagesAValider, libelle: 'passages à valider', page: 'tournees', icone: 'tournees', droit: 'tournees.gerer' },
    { valeur: d.equipesIncompletes, libelle: 'équipes à planifier aujourd’hui', page: 'planning', icone: 'planning', droit: 'planning.gerer' },
    { valeur: d.incidentsOuverts, libelle: 'problèmes signalés', page: 'parc', icone: 'message', droit: 'parc.gerer', filtre: 'incidents' },
    { valeur: d.entretiensAPrevoir, libelle: 'entretiens ou papiers à prévoir', page: 'parc', icone: 'parc', droit: 'parc.gerer', filtre: 'entretien' },
    { valeur: d.vehiculesEnPanne, libelle: 'véhicules indisponibles', page: 'parc', icone: 'parc', droit: 'parc.gerer', filtre: 'vehicules' },
    { valeur: d.paiementsARapprocher, libelle: 'virements à rapprocher', page: 'paiements', icone: 'paiements', droit: 'paiements.rapprocher' },
    { valeur: d.contactsATraiter, libelle: 'messages du site à traiter', page: 'zones', icone: 'message', droit: 'zones.voir' },
    { valeur: d.leadsEnAttente, libelle: 'personnes à prévenir', page: 'zones', icone: 'cloche', droit: 'zones.voir' },
  ];
  const actions = toutes.filter((a) => !a.droit || ctx.peut(a.droit));
  const enAttente = actions.filter((a) => a.valeur > 0);
  const total = enAttente.reduce((n, a) => n + a.valeur, 0);
  const premiere = enAttente[0];

  const prix = (francs: number) => formaterMontant(francs, d.devise);
  const max = Math.max(...d.serie.map((s) => s.montant), 1);
  const totalSemaine = d.serie.reduce((n, s) => n + s.montant, 0);
  const meilleur = d.serie.reduce((m, s) => (s.montant > m.montant ? s : m), d.serie[0]!);
  const jour = (iso: string, long = false) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: long ? 'long' : 'short', timeZone: 'UTC' });
  const dateLongue = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const aujourdhui = dateLongue.charAt(0).toUpperCase() + dateLongue.slice(1);

  const stats: Array<{ libelle: string; valeur: string; icone: NomIconeGestion }> = [
    { libelle: 'Abonnés actifs', valeur: String(d.menagesActifs), icone: 'abonnes' },
    { libelle: 'Encaissé ce mois', valeur: prix(d.encaisseMois), icone: 'paiements' },
    { libelle: 'Crédit total des abonnés', valeur: prix(d.creditTotal), icone: 'portefeuille' },
    { libelle: 'Communes desservies', valeur: String(d.communesOuvertes), icone: 'zones' },
  ];

  return (
    <>
      <header className="gt-hero">
        <div className="gt-hero__texte">
          <p className="gt-hero__date">
            {aujourdhui}
            <BoutonGuide />
          </p>
          <h1>Bonjour {ctx.agent.nom.split(' ')[0]}</h1>
          <p className="gt-hero__resume">
            {total === 0
              ? 'Tout est à jour : rien n’attend votre action pour le moment.'
              : `${total} ${total > 1 ? 'choses demandent' : 'chose demande'} votre attention aujourd’hui.`}
          </p>
        </div>
        {premiere ? (
          <button className="gt-hero__bouton" onClick={() => ctx.aller(premiere.page, premiere.filtre)}>
            Commencer : {premiere.libelle}
            <IconeGestion nom="fleche" taille={18} />
          </button>
        ) : (
          <span className="gt-hero__ok" aria-hidden="true">
            <IconeGestion nom="coche" taille={40} />
          </span>
        )}
      </header>

      <section aria-label="À traiter" className="gt-section">
        <h2 className="gt-titre">À traiter</h2>
        <div className="gt-actions">
          {actions.map((a) => (
            <button
              key={a.libelle}
              className={`gt-action${a.valeur > 0 ? ' gt-action--active' : ''}`}
              onClick={() => ctx.aller(a.page, a.filtre)}
            >
              <span className="gt-puce" aria-hidden="true">
                <IconeGestion nom={a.valeur > 0 ? a.icone : 'coche'} taille={22} />
              </span>
              <strong>{a.valeur}</strong>
              <span className="gt-action__libelle">{a.libelle}</span>
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Chiffres clés" className="gt-stats">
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

      <div className="gt-deux">
        <section className="gs-panneau gt-graphique">
          <div className="gt-graphique__tete">
            <div>
              <h2>Encaissements des 7 derniers jours</h2>
              <p className="gs-discret">
                {totalSemaine > 0
                  ? `Meilleur jour : ${jour(meilleur.date, true)} (${prix(meilleur.montant)})`
                  : 'Aucun encaissement cette semaine.'}
              </p>
            </div>
            <strong className="gt-graphique__total">{prix(totalSemaine)}</strong>
          </div>
          <div className="gt-barres" role="img" aria-label={`Encaissements par jour, total ${prix(totalSemaine)}`}>
            {d.serie.map((s, i) => (
              <div key={s.date} className="gt-barre" title={`${jour(s.date, true)} : ${prix(s.montant)}`}>
                <span className="gt-barre__valeur">{s.montant ? prix(s.montant) : ''}</span>
                <span className="gt-barre__zone">
                  <span
                    className={`gt-barre__fut${i === d.serie.length - 1 ? ' gt-barre__fut--jour' : ''}`}
                    style={{ height: `${Math.max((s.montant / max) * 100, s.montant ? 4 : 0)}%` }}
                  />
                </span>
                <span className="gt-barre__jour">{jour(s.date)}</span>
              </div>
            ))}
          </div>
        </section>

        {ctx.peut('demandes.voir') ? (
          <section className="gs-panneau gt-recentes">
            <div className="gs-panneau__tete">
              <h2>Demandes les plus anciennes</h2>
              <button className="app-lien" onClick={() => ctx.aller('demandes')}>
                Tout voir
              </button>
            </div>
            {d.dernieresDemandes.length === 0 ? (
              <p className="gt-vide">
                <IconeGestion nom="coche" taille={28} />
                Aucune demande en attente.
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
