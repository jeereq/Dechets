import type { Menage } from '@/lib/espace-api';
import type { TextesEspace } from './contexte';
import { IconeApp } from './IconesApp';
import { remplir } from './utilitaires';

/** Bandeau pour un compte qui attend la validation de l'équipe (ou dont l'inscription a été refusée). */
export function NoteValidation({ menage, t }: { menage: Menage; t: TextesEspace }) {
  if (menage.statut === 'ACTIF') return null;
  const refuse = menage.statut === 'RESILIE';
  if (!refuse && menage.statut !== 'A_VALIDER') return null;

  return (
    <section className={`app-validation${refuse ? ' app-validation--refuse' : ''}`} role="status">
      <span className="app-validation__icone" aria-hidden="true">
        <IconeApp nom="horloge" taille={26} />
      </span>
      <div>
        <h2>{refuse ? t.accueil.closTitre : t.accueil.validationTitre}</h2>
        <p>{refuse ? t.accueil.closTexte : t.accueil.validationTexte}</p>
        {!refuse && menage.communeDesservie === false ? (
          <p>{remplir(t.accueil.validationBientot, { commune: menage.commune.nom })}</p>
        ) : null}
      </div>
    </section>
  );
}
