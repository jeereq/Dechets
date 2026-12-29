'use client';

import { InstallerApp } from '@/components/InstallerApp';
import { CartePush, type TextesPush } from '@/components/push/CartePush';
import { imageOptimisee } from '@/lib/images';
import Link from 'next/link';
import { useState } from 'react';
import { FormulaireMotDePasse } from '@/components/auth/FormulaireMotDePasse';
import { TEXTES_PERSONNEL } from '@/components/auth/textes';
import { appelerSimple, texteErreurGestion } from '@/lib/gestion-api';
import { appelerPersonnel, estChefPoste, texteErreurTerrain } from '@/lib/terrain-api';
import type { Locale } from '@/lib/i18n';
import { CarteFonds } from './CarteFonds';
import { POSTES, type ContexteTerrain } from './contexte';

const TEXTES_PUSH: TextesPush = {
  titre: 'Notifications sur ce téléphone',
  aide: 'Recevez ici le planning publié, les annonces et les alertes, même application fermée.',
  activer: 'Activer les notifications',
  desactiver: 'Ne plus recevoir de notifications ici',
  essai: 'Envoyer une notification d’essai',
  essaiEnvoye: 'Notification d’essai envoyée.',
  actif: 'Les notifications sont activées sur ce téléphone.',
  refuse: 'Les notifications sont bloquées : autorisez-les dans les réglages du navigateur, puis revenez ici.',
  indisponible: 'Ce navigateur ne reçoit pas les notifications. Sur iPhone, ajoutez d’abord l’application à l’écran d’accueil.',
  erreur: 'Impossible pour l’instant. Réessayez.',
};

export function VueMoi({ ctx, locale }: { ctx: ContexteTerrain; locale: Locale }) {
  const { agent, enAttente } = ctx;
  const [confirme, setConfirme] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  async function envoyer() {
    setEnvoi(true);
    await ctx.envoyer();
    setEnvoi(false);
  }

  return (
    <div className="app-page">
      <div className="tr-profil">
        <span className="tr-profil__photo" aria-hidden="true">
          {agent.photo ? <img src={imageOptimisee(agent.photo, 192, 192)} alt="" width={84} height={84} /> : agent.nom.trim().charAt(0).toUpperCase()}
        </span>
        <h1 className="app-page__titre">{agent.nom}</h1>
      </div>

      <section className="app-carte">
        <dl className="app-recap">
          <div>
            <dt>Rôle</dt>
            <dd>{agent.role ?? POSTES[agent.poste]}</dd>
          </div>
          <div>
            <dt>Équipe</dt>
            <dd>{agent.equipe ? `${agent.equipe.nom} · ${agent.equipe.vehicule === 'CAMION' ? 'camion' : 'tricycle'}` : 'Aucune'}</dd>
          </div>
          <div className="app-recap__fin">
            <dt>Téléphone</dt>
            <dd>{agent.telephone}</dd>
          </div>
        </dl>
      </section>

      <CarteFonds />

      <CarteEmail ctx={ctx} />
      <InstallerApp nomApp="BENIME Terrain" />

      <CartePush appel={appelerPersonnel} textes={TEXTES_PUSH} cible="equipes" />

      <section className="app-carte">
        <h2 className="app-titre">{TEXTES_PERSONNEL.compte.titre}</h2>
        <FormulaireMotDePasse
          textes={TEXTES_PERSONNEL}
          defini={agent.motDePasseDefini ?? false}
          texteErreur={texteErreurGestion}
          envoyer={async (corps) => {
            await appelerSimple('/auth/mot-de-passe', { methode: 'PUT', corps });
          }}
        />
      </section>

      {enAttente > 0 ? (
        <section className="app-carte">
          <h2 className="app-titre">
            {enAttente} passage{enAttente > 1 ? 's' : ''} pas encore envoyé{enAttente > 1 ? 's' : ''}
          </h2>
          <p className="discret">Ils sont gardés sur ce téléphone et partent dès que le réseau revient.</p>
          <button className="bouton bouton--principal" onClick={() => void envoyer()} disabled={envoi || !ctx.enLigne}>
            {envoi ? 'Envoi…' : ctx.enLigne ? 'Envoyer maintenant' : 'Pas de réseau'}
          </button>
        </section>
      ) : null}

      {estChefPoste(agent.poste) || agent.poste === 'RECOUVREMENT' ? (
        <Link className="bouton bouton--secondaire bouton--grand" href={`/${locale}/gestion`}>
          Ouvrir le back-office
        </Link>
      ) : null}

      {ctx.lancerVisite ? (
        <button className="bouton bouton--secondaire bouton--grand" onClick={ctx.lancerVisite}>
          Revoir la visite guidée
        </button>
      ) : null}

      {!confirme ? (
        <button className="app-lien app-lien--centre" onClick={() => (enAttente > 0 ? setConfirme(true) : ctx.deconnecter())}>
          Se déconnecter
        </button>
      ) : (
        <div className="app-confirmer" role="alert">
          <p>
            {enAttente} passage{enAttente > 1 ? 's' : ''} pas encore envoyé{enAttente > 1 ? 's' : ''} sera
            {enAttente > 1 ? 'ont' : ''} perdu{enAttente > 1 ? 's' : ''} si vous vous déconnectez maintenant.
          </p>
          <div className="app-confirmer__boutons">
            <button className="bouton bouton--secondaire" onClick={() => setConfirme(false)}>
              Rester connecté
            </button>
            <button className="bouton bouton--danger" onClick={ctx.deconnecter}>
              Me déconnecter quand même
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Adresse e-mail professionnelle : facultative, l'agent la tient à jour. */
function CarteEmail({ ctx }: { ctx: ContexteTerrain }) {
  const [email, setEmail] = useState(ctx.agent.email ?? '');
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const change = email.trim().toLowerCase() !== (ctx.agent.email ?? '');

  async function enregistrer(event: React.FormEvent) {
    event.preventDefault();
    setOccupe(true);
    setMessage(null);
    try {
      const r = await appelerPersonnel<{ email: string | null }>('/terrain/moi/email', { methode: 'PUT', corps: { email: email.trim() } });
      ctx.majAgent({ email: r.email });
      setEmail(r.email ?? '');
      setMessage({ ok: true, texte: r.email ? 'Adresse e-mail enregistrée.' : 'Adresse e-mail retirée.' });
    } catch (e) {
      setMessage({ ok: false, texte: texteErreurTerrain(e) });
    } finally {
      setOccupe(false);
    }
  }

  return (
    <form className="app-carte app-formulaire" onSubmit={enregistrer}>
      <div className="champ">
        <label htmlFor="tr-email">E-mail professionnel (facultatif)</label>
        <input id="tr-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} placeholder="prenom.nom@entreprise.cd" autoComplete="email" />
      </div>
      <button type="submit" className="bouton bouton--secondaire bouton--grand" disabled={!change || occupe}>
        {occupe ? 'Enregistrement…' : 'Enregistrer l’adresse'}
      </button>
      {message ? (
        <p className={message.ok ? 'app-succes' : 'app-erreur'} role={message.ok ? 'status' : 'alert'}>
          {message.texte}
        </p>
      ) : null}
    </form>
  );
}
