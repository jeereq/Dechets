'use client';

import { InstallerApp } from '@/components/InstallerApp';
import { useState } from 'react';
import { FormulaireMotDePasse } from '@/components/auth/FormulaireMotDePasse';
import { textesPersonnel } from '@/components/auth/textes';
import { appelerSimple, g, texteErreurGestion } from '@/lib/gestion-api';
import { ChampImage } from './ChampImage';
import { useAction, type ContexteGestion } from './contexte';
import { EnTete } from './Petits';
import { POSTES } from './libelles';
import { langueGestion, trad } from '@/lib/i18n-gestion';

/** Mon compte : qui je suis et mon mot de passe. Ouvert à tout le personnel du back-office. */
export function VueCompte({ ctx }: { ctx: ContexteGestion }) {
  const { agent } = ctx;
  const { agir } = useAction(ctx);
  return (
    <>
      <EnTete
        titre={trad('Mon compte')}
        aide={trad('Vos informations de connexion à l’espace équipe BENIME.')}
        actions={
          ctx.lancerVisite ? (
            <button type="button" className="gs-bouton" onClick={ctx.lancerVisite}>
              {trad('Revoir la visite guidée')}
            </button>
          ) : null
        }
      />
      <section className="gs-panneau gs-compte">
        <ChampImage
          libelle={trad('Votre photo')}
          valeur={agent.photo}
          dossier="personnel"
          onChange={(adresse) =>
            void agir(() => g('/moi/photo', { methode: 'PUT', corps: { photo: adresse || null } }), adresse ? trad('Photo enregistrée.') : trad('Photo retirée.'), () => ctx.rafraichirAgent?.())
          }
        />
        <dl className="gs-fiche">
          <div>
            <dt>{trad('Nom')}</dt>
            <dd>{agent.nom}</dd>
          </div>
          <div>
            <dt>{trad('Rôle')}</dt>
            <dd>{agent.role ? trad(agent.role.nom) : POSTES[agent.poste]}</dd>
          </div>
          <div>
            <dt>{trad('Téléphone')}</dt>
            <dd>{agent.telephone}</dd>
          </div>
        </dl>
        <FormulaireEmail ctx={ctx} />
      </section>
      <InstallerApp langue={langueGestion()} nomApp="BENIME Gestion" />
      <section className="gs-panneau">
        <h2 className="gs-panneau__titre">{textesPersonnel(langueGestion()).compte.titre}</h2>
        <FormulaireMotDePasse
          textes={textesPersonnel(langueGestion())}
          defini={agent.motDePasseDefini ?? false}
          texteErreur={texteErreurGestion}
          envoyer={async (corps) => {
            await appelerSimple('/auth/mot-de-passe', { methode: 'PUT', corps });
          }}
        />
      </section>
    </>
  );
}

/** Son adresse e-mail professionnelle : facultative, chacun la tient à jour. */
function FormulaireEmail({ ctx }: { ctx: ContexteGestion }) {
  const { occupe, agir } = useAction(ctx);
  const [email, setEmail] = useState(ctx.agent.email ?? '');
  const change = email.trim().toLowerCase() !== (ctx.agent.email ?? '');
  return (
    <form
      className="gs-compte__email"
      onSubmit={(e) => {
        e.preventDefault();
        const valeur = email.trim();
        void agir(() => g('/moi/email', { methode: 'PUT', corps: { email: valeur } }), valeur ? trad('Adresse e-mail enregistrée.') : trad('Adresse e-mail retirée.'), () => ctx.rafraichirAgent?.());
      }}
    >
      <label>
        {trad('E-mail professionnel')}
        <input className="gs-champ" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} placeholder={trad('prenom.nom@entreprise.cd')} autoComplete="email" />
      </label>
      <button type="submit" className="gs-bouton gs-bouton--plein" disabled={!change || Boolean(occupe)}>
        {trad('Enregistrer')}
      </button>
    </form>
  );
}
