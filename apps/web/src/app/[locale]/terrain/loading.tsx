import { Chargeur, Squelette, SqueletteListe } from '@/components/Squelette';

/** Pendant l'ouverture de l'application : la forme d'un ecran d'accueil, pas la page du site. */
export default function Chargement() {
  return (
    <div className="app-plein" style={{ padding: 20, display: 'grid', gap: 20, alignContent: 'start' }}>
      <Chargeur>
        <Squelette hauteur={28} largeur={180} />
        <Squelette hauteur={120} rayon={20} />
        <SqueletteListe n={3} />
      </Chargeur>
    </div>
  );
}
