import { amorcer } from '../src/services/amorcage.js';
import { prisma } from '../src/prisma.js';

/**
 * Donnees de depart (meme code que l'amorcage automatique au demarrage de l'API).
 * Seules les communes et les reglages sont des donnees reelles : les prix
 * sont a verifier dans le back-office (Reglages) avant toute mise en ligne.
 */
amorcer()
  .then(() => console.info('Donnees de depart verifiees.'))
  .catch((erreur) => {
    console.error(erreur);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
