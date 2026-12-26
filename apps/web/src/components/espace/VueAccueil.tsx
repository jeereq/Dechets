'use client';

import { InstallerApp } from '@/components/InstallerApp';
import { Chargeur, SqueletteListe } from '@/components/Squelette';
import { useEffect, useState } from 'react';
import { appeler, type Demande, type Message } from '@/lib/espace-api';
import { formaterPrix } from '@/lib/format';
import { estSessionExpiree, type Contexte } from './contexte';
import { IconeApp } from './IconesApp';
import { FilActualites, type Actualite } from '../actualites/FilActualites';
import { NoteValidation } from './NoteValidation';
import { dateCourte, dateHeure, remplir } from './utilitaires';

export function VueAccueil({ ctx }: { ctx: Contexte }) {
  const { t, locale, menage } = ctx;
  const [demandes, setDemandes] = useState<Demande[] | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [actualites, setActualites] = useState<Actualite[]>([]);

  useEffect(() => {
    appeler<{ elements: Actualite[] }>('/moi/actualites')
      .then((d) => setActualites(d.elements))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let actif = true;
    Promise.all([appeler<Demande[]>('/demandes'), appeler<Message[]>('/messages')])
      .then(([d, m]) => {
        if (!actif) return;
        setDemandes(d);
        setMessages(m);
      })
      .catch((e) => {
        if (estSessionExpiree(e)) ctx.expirer();
        else if (actif) {
          setDemandes([]);
          setMessages([]);
        }
      });
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const actif = menage.statut === 'ACTIF';
  const enCours = demandes?.find((d) => d.statut === 'RECUE' || d.statut === 'PLANIFIEE');
  const derniers = (messages ?? []).slice(0, 2);

  return (
    <div className="app-page app-page--accueil">
      <NoteValidation menage={menage} t={t} />

      <section className="app-solde" data-visite="credit">
        <p className="app-solde__salut">{remplir(t.accueil.bonjour, { nom: menage.nom.split(' ')[0] ?? menage.nom })}</p>
        <p className="app-solde__code">{remplir(t.accueil.numero, { code: menage.code })}</p>
        <p className="app-solde__libelle">{t.accueil.credit}</p>
        <p className="app-solde__montant">{formaterPrix(menage.credit)}</p>
        <button className="bouton bouton--soleil" onClick={() => ctx.aller('credit')} disabled={!actif} data-visite="recharger">
          <IconeApp nom="plus" taille={20} />
          {t.accueil.recharger}
        </button>
      </section>

      <button className="app-action" onClick={() => ctx.aller('passages')} disabled={!actif} data-visite="demander">
        <span className="app-action__icone">
          <IconeApp nom="passages" taille={30} />
        </span>
        <span className="app-action__texte">
          <strong>{t.accueil.demander}</strong>
          <span>{t.accueil.demanderAide}</span>
        </span>
      </button>

      <section className="app-carte app-carte--demande">
        <h2 className="app-titre">{t.accueil.prochain}</h2>
        {demandes === null ? (
          <Chargeur libelle={t.chargement}><SqueletteListe n={2} /></Chargeur>
        ) : enCours ? (
          <div className="app-ligne">
            <span className="app-ligne__icone">
              <IconeApp nom="horloge" />
            </span>
            <span className="app-ligne__texte">
              <strong>{enCours.reference}</strong>
              <span>
                {t.passages.types[enCours.type]}
                {enCours.dateSouhaitee ? ` · ${dateCourte(enCours.dateSouhaitee, locale)}` : ''}
              </span>
            </span>
            <span className={`etat ${enCours.statut === 'PLANIFIEE' ? 'etat--ok' : 'etat--attente'}`}>
              {t.passages.statuts[enCours.statut]}
            </span>
          </div>
        ) : (
          <p className="discret">{t.accueil.aucune}</p>
        )}
      </section>

      <section className="app-carte app-carte--messages">
        <div className="app-carte__tete">
          <h2 className="app-titre">{t.accueil.messages}</h2>
          <button className="app-lien" onClick={() => ctx.aller('messages')}>
            {t.accueil.toutVoir}
          </button>
        </div>
        {messages === null ? (
          <Chargeur libelle={t.chargement}><SqueletteListe n={2} /></Chargeur>
        ) : derniers.length ? (
          <ul className="app-liste">
            {derniers.map((m) => (
              <li key={m.id} className="app-apercu">
                <span className="app-apercu__date">{dateHeure(m.creeLe, locale)}</span>
                <span>{m.contenu}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="discret">{t.accueil.aucunMessage}</p>
        )}
      </section>
      {actualites.length ? (
        <section className="app-carte app-carte--actualites">
          <h2 className="app-titre">{t.accueil.actualites}</h2>
          <FilActualites elements={actualites.slice(0, 3)} langue={locale === 'en' ? 'en' : 'fr'} />
        </section>
      ) : null}
      <InstallerApp langue={locale} nomApp="My BENIME" masquerSiInstallee />
    </div>
  );
}
