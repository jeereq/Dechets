'use client';

import { FormulaireMotDePasse } from '@/components/auth/FormulaireMotDePasse';
import { TEXTES_PERSONNEL } from '@/components/auth/textes';
import { appelerSimple, g, texteErreurGestion } from '@/lib/gestion-api';
import { ChampImage } from './ChampImage';
import { useAction, type ContexteGestion } from './contexte';
import { EnTete } from './Petits';
import { POSTES } from './libelles';

/** Mon compte : qui je suis et mon mot de passe. Ouvert à tout le personnel du back-office. */
export function VueCompte({ ctx }: { ctx: ContexteGestion }) {
  const { agent } = ctx;
  const { agir } = useAction(ctx);
  return (
    <>
      <EnTete
        titre="Mon compte"
        aide="Vos informations de connexion à l’espace équipe BENIME."
        actions={
          ctx.lancerVisite ? (
            <button type="button" className="gs-bouton" onClick={ctx.lancerVisite}>
              Revoir la visite guidée
            </button>
          ) : null
        }
      />
      <section className="gs-panneau gs-compte">
        <ChampImage
          libelle="Votre photo"
          valeur={agent.photo}
          dossier="personnel"
          onChange={(adresse) =>
            void agir(() => g('/moi/photo', { methode: 'PUT', corps: { photo: adresse || null } }), adresse ? 'Photo enregistrée.' : 'Photo retirée.', () => ctx.rafraichirAgent?.())
          }
        />
        <dl className="gs-fiche">
          <div>
            <dt>Nom</dt>
            <dd>{agent.nom}</dd>
          </div>
          <div>
            <dt>Rôle</dt>
            <dd>{agent.role?.nom ?? POSTES[agent.poste]}</dd>
          </div>
          <div>
            <dt>Téléphone</dt>
            <dd>{agent.telephone}</dd>
          </div>
        </dl>
      </section>
      <section className="gs-panneau">
        <h2 className="gs-panneau__titre">{TEXTES_PERSONNEL.compte.titre}</h2>
        <FormulaireMotDePasse
          textes={TEXTES_PERSONNEL}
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
