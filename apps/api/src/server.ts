import { construireApp } from './app.js';
import { env } from './env.js';
import { prisma } from './prisma.js';
import { amorcer } from './services/amorcage.js';

async function demarrer() {
  const app = await construireApp();

  // Base vide au premier deploiement : communes, reglages et premier superviseur.
  // Un echec ici ne doit pas empecher l'API de repondre (la base peut demarrer plus lentement).
  try {
    await amorcer(app.log);
  } catch (erreur) {
    app.log.error({ err: erreur }, "L'amorcage de la base a echoue");
  }

  try {
    await app.listen({ port: env.API_PORT, host: env.API_HOST });
    app.log.info(`API BENIME prete sur http://${env.API_HOST}:${env.API_PORT}`);
  } catch (erreur) {
    app.log.error(erreur);
    process.exit(1);
  }

  const arreter = async (signal: string) => {
    app.log.info(`Arret demande (${signal})`);
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void arreter('SIGINT'));
  process.on('SIGTERM', () => void arreter('SIGTERM'));
}

void demarrer();
