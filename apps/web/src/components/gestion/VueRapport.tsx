'use client';

import { useState } from 'react';
import { formaterMontant, type DeviseAffichage } from '@/lib/format';
import { telechargerGestion } from '@/lib/gestion-api';
import { langueGestion, trad, tradf } from '@/lib/i18n-gestion';
import { useAction, useCharge, type ContexteGestion } from './contexte';
import { dateFr, listeMois, MODES, moisCourant, moisFr, OBJETS } from './libelles';
import { Chargement, EnTete, Personne } from './Petits';
import { nomNature } from './VueNatures';

type Reglement = 'CREDIT' | 'APRES_PASSAGE' | 'FIN_DE_MOIS';

interface Rapport {
  mois: string;
  devise: DeviseAffichage & { code: string };
  encaissements: {
    total: number;
    nombre: number;
    moisPrecedent: number;
    parMode: Array<{ cle: string; montant: number; nombre: number }>;
    parObjet: Array<{ cle: string; montant: number; nombre: number }>;
    parDevise: Array<{ devise: string; montant: number; francs: number; nombre: number }>;
    parJour: Array<{ jour: number; montant: number }>;
  };
  passagesEnPlus: {
    nombre: number;
    montant: number;
    parReglement: Array<{ reglement: Reglement; nombre: number; montant: number; payes: number; montantPaye: number; aPayer: number; aVenir: number }>;
    restant: {
      montant: number;
      nombre: number;
      nombreAbonnes: number;
      abonnes: Array<{ id: string; nom: string; code: string; telephone: string; montant: number; nombre: number; finDeMois: number; rappels: number; depuis: string }>;
    };
  };
  abonnes: {
    nouveaux: number;
    mensuels: number;
    parPassage: number;
    enLigne: number;
    parEquipe: number;
    aValider: number;
    parCommune: Array<{ cle: string; nombre: number }>;
    actifs: number;
  };
  evacuations: { valides: number; faits: number; refuses: number; aFaire: number };
  dechets?: { collectes: number; sacs: number; sansNature: number; parNature: Array<{ id: string; nomFr: string; nomEn: string | null; collectes: number; sacs: number }> };
}

const REGLEMENT: Record<Reglement, string> = {
  CREDIT: trad('Avec le crédit'),
  APRES_PASSAGE: trad('Après le passage'),
  FIN_DE_MOIS: trad('À la fin du mois'),
};

/** Rapport du mois pour la direction : encaissements, passages en plus, abonnés, évacuations. Imprimable. */
export function VueRapport({ ctx }: { ctx: ContexteGestion }) {
  const [mois, setMois] = useState(moisCourant());
  const { donnees: r, erreur, recharger } = useCharge<Rapport>(`/rapport?mois=${mois}`, ctx);
  const { occupe, agir } = useAction(ctx);
  const choix = listeMois(17, 0).reverse();

  return (
    <>
      <EnTete
        titre={trad('Rapport du mois')}
        aide={trad('Ce que le mois a rapporté, ce qui reste à payer et les nouveaux abonnés. Réservé à la direction et aux rôles qui voient les montants globaux.')}
        actions={
          <span className="gr-actions">
            <label className="gr-mois">
              <span className="sr-only">{trad('Mois')}</span>
              <select className="gs-champ" value={mois} onChange={(e) => setMois(e.target.value)}>
                {choix.map((m) => (
                  <option key={m} value={m}>
                    {moisFr(m)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="gs-bouton"
              disabled={!r || Boolean(occupe)}
              onClick={() => void agir(() => telechargerGestion(`/rapport/excel?mois=${mois}&langue=${langueGestion()}`, `benime-rapport-${mois}.xlsx`), trad('Rapport téléchargé.'))}
            >
              {occupe ? trad('Préparation…') : trad('Télécharger en Excel')}
            </button>
            <button type="button" className="gs-bouton" onClick={() => window.print()} disabled={!r}>
              {trad('Imprimer ou PDF')}
            </button>
          </span>
        }
      />
      {!r || r.mois !== mois ? <Chargement erreur={erreur} onReessayer={recharger} forme="tableau" /> : <Contenu r={r} ctx={ctx} />}
    </>
  );
}

function Contenu({ r, ctx }: { r: Rapport; ctx: ContexteGestion }) {
  const prix = (francs: number) => formaterMontant(francs, r.devise);
  const e = r.encaissements;
  const p = r.passagesEnPlus;
  const ecart = e.moisPrecedent > 0 ? Math.round(((e.total - e.moisPrecedent) / e.moisPrecedent) * 100) : null;
  const max = Math.max(...e.parJour.map((j) => j.montant), 1);
  const enCours = r.mois === moisCourant();

  return (
    <div className="gr-rapport">
      <h1 className="gr-imprime-titre">{tradf('BENIME — Rapport de {0}', moisFr(r.mois))}</h1>

      <dl className="gr-chiffres">
        <div className="gr-chiffre gr-chiffre--fort">
          <dt>{trad('Encaissé')}</dt>
          <dd>{prix(e.total)}</dd>
          <span className="gs-discret">
            {tradf('{0} paiements', String(e.nombre))}
            {ecart !== null ? ` · ${tradf('{0} % par rapport au mois d’avant', `${ecart > 0 ? '+' : ''}${ecart}`)}` : ''}
          </span>
        </div>
        <div className="gr-chiffre">
          <dt>{trad('Passages en plus demandés')}</dt>
          <dd>{p.nombre}</dd>
          <span className="gs-discret">{prix(p.montant)}</span>
        </div>
        <div className={`gr-chiffre${p.restant.montant > 0 ? ' gr-chiffre--attention' : ''}`}>
          <dt>{trad('Reste à payer aujourd’hui')}</dt>
          <dd>{prix(p.restant.montant)}</dd>
          <span className="gs-discret">{tradf('{0} passages · {1} abonnés', String(p.restant.nombre), String(p.restant.nombreAbonnes))}</span>
        </div>
        <div className="gr-chiffre">
          <dt>{trad('Nouveaux abonnés')}</dt>
          <dd>{r.abonnes.nouveaux}</dd>
          <span className="gs-discret">{tradf('{0} abonnés actifs aujourd’hui', String(r.abonnes.actifs))}</span>
        </div>
      </dl>

      <section className="gs-panneau">
        <div className="gs-panneau__tete">
          <h2>{trad('Encaissements par jour')}</h2>
          {enCours ? <span className="gs-discret">{trad('Mois en cours')}</span> : null}
        </div>
        <div className="gr-jours" role="img" aria-label={tradf('Encaissements par jour, total {0}', prix(e.total))}>
          {e.parJour.map((j) => (
            <span key={j.jour} className="gr-jour" title={`${j.jour} : ${prix(j.montant)}`}>
              <span className="gr-jour__fut" style={{ height: `${Math.max((j.montant / max) * 100, j.montant ? 4 : 0)}%` }} />
              <span className="gr-jour__n">{j.jour === 1 || j.jour % 5 === 0 ? j.jour : ''}</span>
            </span>
          ))}
        </div>
        <div className="gr-deux">
          <Repartition titre={trad('Par moyen de paiement')} lignes={e.parMode.map((m) => ({ libelle: MODES[m.cle] ?? m.cle, montant: m.montant, nombre: m.nombre }))} total={e.total} prix={prix} />
          <Repartition titre={trad('Par objet')} lignes={e.parObjet.map((o) => ({ libelle: OBJETS[o.cle] ?? o.cle, montant: o.montant, nombre: o.nombre }))} total={e.total} prix={prix} />
        </div>
        {e.parDevise.length > 1 ? (
          <p className="gs-discret">
            {trad('Perçu par devise :')}{' '}
            {e.parDevise.map((d) => `${d.montant.toLocaleString('fr-FR')} ${d.devise === 'CDF' ? 'FC' : d.devise} (${d.nombre})`).join(' · ')}
          </p>
        ) : null}
      </section>

      <section className="gs-panneau">
        <div className="gs-panneau__tete">
          <h2>{trad('Passages en plus')}</h2>
          <span className="gs-discret">{trad('Demandés dans le mois, hors annulés')}</span>
        </div>
        <div className="gs-tableau-boite">
          <table className="gs-tableau">
            <thead>
              <tr>
                <th>{trad('Paiement')}</th>
                <th className="gs-droite">{trad('Demandes')}</th>
                <th className="gs-droite">{trad('Montant')}</th>
                <th className="gs-droite">{trad('Payé')}</th>
                <th className="gs-droite">{trad('Fait, à payer')}</th>
                <th className="gs-droite">{trad('Pas encore fait')}</th>
              </tr>
            </thead>
            <tbody>
              {p.parReglement.map((l) => (
                <tr key={l.reglement}>
                  <td>{REGLEMENT[l.reglement]}</td>
                  <td className="gs-droite">{l.nombre}</td>
                  <td className="gs-droite">{prix(l.montant)}</td>
                  <td className="gs-droite">{prix(l.montantPaye)}</td>
                  <td className={`gs-droite${l.aPayer ? ' gr-a-payer' : ''}`}>{prix(l.aPayer)}</td>
                  <td className="gs-droite">{prix(l.aVenir)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="gr-sous-titre">{tradf('Qui doit encore payer ({0})', String(p.restant.nombreAbonnes))}</h3>
        {p.restant.abonnes.length === 0 ? (
          <p className="gs-discret">{trad('Aucun passage fait en attente de paiement.')}</p>
        ) : (
          <div className="gs-tableau-boite">
            <table className="gs-tableau">
              <thead>
                <tr>
                  <th>{trad('Abonné')}</th>
                  <th className="gs-droite">{trad('Passages')}</th>
                  <th className="gs-droite">{trad('À payer')}</th>
                  <th>{trad('Depuis')}</th>
                  <th className="gs-droite">{trad('Rappels')}</th>
                </tr>
              </thead>
              <tbody>
                {p.restant.abonnes.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Personne nom={a.nom} detail={`${a.code} · ${a.telephone}`} />
                    </td>
                    <td className="gs-droite">{a.nombre}</td>
                    <td className="gs-droite">
                      <strong>{prix(a.montant)}</strong>
                      {a.finDeMois ? <span className="gs-discret">{tradf('dont {0} sur le paiement du mois', prix(a.finDeMois))}</span> : null}
                    </td>
                    <td>{dateFr(a.depuis)}</td>
                    <td className="gs-droite">{a.rappels}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {p.restant.nombreAbonnes > p.restant.abonnes.length ? (
          <p className="gs-discret">{tradf('Les {0} plus gros montants sont affichés.', String(p.restant.abonnes.length))}</p>
        ) : null}
      </section>

      <div className="gr-deux">
        <section className="gs-panneau">
          <div className="gs-panneau__tete">
            <h2>{trad('Abonnés ajoutés')}</h2>
            {ctx.peut('abonnes.voir') ? (
              <button type="button" className="app-lien" onClick={() => ctx.aller('abonnes')}>
                {trad('Voir les abonnés')}
              </button>
            ) : null}
          </div>
          <dl className="gs-fiche">
            <div><dt>{trad('Formule mensuelle')}</dt><dd>{r.abonnes.mensuels}</dd></div>
            <div><dt>{trad('Par passage')}</dt><dd>{r.abonnes.parPassage}</dd></div>
            <div><dt>{trad('Inscrits en ligne')}</dt><dd>{r.abonnes.enLigne}</dd></div>
            <div><dt>{trad('Inscrits par l’équipe')}</dt><dd>{r.abonnes.parEquipe}</dd></div>
            <div><dt>{trad('Encore à valider')}</dt><dd>{r.abonnes.aValider}</dd></div>
          </dl>
          {r.abonnes.parCommune.length ? (
            <p className="gs-discret">
              {trad('Par commune :')} {r.abonnes.parCommune.map((c) => `${c.cle} (${c.nombre})`).join(' · ')}
            </p>
          ) : null}
        </section>
        <section className="gs-panneau">
          <div className="gs-panneau__tete">
            <h2>{trad('Évacuations du mois')}</h2>
          </div>
          <dl className="gs-fiche">
            <div><dt>{trad('Validées')}</dt><dd>{r.evacuations.valides}</dd></div>
            <div><dt>{trad('Faites, à valider')}</dt><dd>{r.evacuations.faits}</dd></div>
            <div><dt>{trad('Refusées')}</dt><dd>{r.evacuations.refuses}</dd></div>
            <div><dt>{trad('Prévues, pas encore faites')}</dt><dd>{r.evacuations.aFaire}</dd></div>
          </dl>
        </section>
      </div>
      {r.dechets ? (
        <section className="gs-panneau">
          <div className="gs-panneau__tete">
            <h2>{trad('Nature des déchets collectés')}</h2>
            <span className="gs-discret">{tradf('{0} collectes · {1} sacs', String(r.dechets.collectes), String(r.dechets.sacs))}</span>
          </div>
          {r.dechets.parNature.length === 0 ? (
            <p className="gs-discret">{trad('Aucune nature de déchets notée ce mois-ci.')}</p>
          ) : (
            <div className="gr-repartition">
              <ul>
                {r.dechets.parNature.map((n) => (
                  <li key={n.id}>
                    <span className="gr-repartition__libelle">{nomNature(n)}</span>
                    <span className="gr-repartition__barre" aria-hidden="true">
                      <span style={{ width: `${r.dechets!.collectes ? Math.max((n.collectes / r.dechets!.collectes) * 100, 2) : 0}%` }} />
                    </span>
                    <strong>
                      {tradf('{0} collectes', String(n.collectes))} <span className="gs-discret">· {tradf('{0} sacs', String(n.sacs))}</span>
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="gs-discret">
            {trad('Une collecte peut compter plusieurs natures.')}
            {r.dechets.sansNature ? ` ${tradf('{0} collectes sans nature notée.', String(r.dechets.sansNature))}` : ''}
          </p>
        </section>
      ) : null}

      <p className="gs-discret gr-pied">
        {tradf('Montants en {0}. « Reste à payer » : tous les passages faits et pas encore payés, à ce jour.', r.devise.code)}
      </p>
    </div>
  );
}

function Repartition({ titre, lignes, total, prix }: { titre: string; lignes: Array<{ libelle: string; montant: number; nombre: number }>; total: number; prix: (n: number) => string }) {
  return (
    <div className="gr-repartition">
      <h3 className="gr-sous-titre">{titre}</h3>
      {lignes.length === 0 ? (
        <p className="gs-discret">{trad('Aucun encaissement.')}</p>
      ) : (
        <ul>
          {lignes.map((l) => (
            <li key={l.libelle}>
              <span className="gr-repartition__libelle">
                {l.libelle} <span className="gs-discret">({l.nombre})</span>
              </span>
              <span className="gr-repartition__barre" aria-hidden="true">
                <span style={{ width: `${total ? Math.max((l.montant / total) * 100, 2) : 0}%` }} />
              </span>
              <strong>{prix(l.montant)}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
