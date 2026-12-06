import { Chargeur, Squelette, SqueletteGrille, SqueletteTexte } from '@/components/Squelette';

/** Affiche pendant qu'une page du site se charge : l'en-tete de page, puis des blocs. */
export default function Chargement() {
  return (
    <Chargeur className="squelette-page">
      <div className="squelette-entete">
        <div className="conteneur" style={{ display: 'grid', gap: 18 }}>
          <Squelette hauteur={14} largeur={120} />
          <Squelette hauteur={40} largeur="min(560px, 80%)" />
          <Squelette hauteur={16} largeur="min(720px, 100%)" />
          <Squelette hauteur={16} largeur="min(520px, 70%)" />
        </div>
      </div>
      <div className="conteneur" style={{ display: 'grid', gap: 32, padding: '40px 0' }}>
        <SqueletteTexte lignes={3} />
        <SqueletteGrille n={3} />
      </div>
    </Chargeur>
  );
}
