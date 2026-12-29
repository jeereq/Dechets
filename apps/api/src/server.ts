import { construireApp } from './app.js';
import { env } from './env.js';
import { controlerConfiguration } from './lib/controle-production.js';
import { prisma } from './prisma.js';
import { amorcer } from './services/amorcage.js';
import { lancerRappels } from './lib/rappels.js';
import { rattraperPaiements } from './services/paiements.js';
import { rattraperVersements } from './services/versements.js';

async function demarrer() {
  const app = await construireApp();

  // Base vide au premier deploiement : communes, reglages et premier superviseur.
  // Un echec ici ne doit pas empecher l'API de repondre (la base peut demarrer plus lentement).
  try {
    await amorcer(app.log);
  } catch (erreur) {
    app.log.error({ err: erreur }, "L'amorcage de la base a echoue");
  }

  // En production, le journal dit tout de suite ce qui reste simulé ou mal réglé.
  if (env.NODE_ENV === 'production') {
    for (const p of controlerConfiguration({ ...env, JWT_SECRET: process.env.JWT_SECRET })) {
      if (p.niveau === 'bloquant') app.log.error(`Configuration — ${p.sujet} : ${p.message}`);
      else if (p.niveau === 'attention') app.log.warn(`Configuration — ${p.sujet} : ${p.message}`);
    }
  }

  try {
    await app.listen({ port: env.API_PORT, host: env.API_HOST });
    app.log.info(`API BENIME prete sur http://${env.API_HOST}:${env.API_PORT}`);
  } catch (erreur) {
    app.log.error(erreur);
    process.exit(1);
  }

  // Passages en plus à payer : messages et rappels aux abonnés.
  const arreterRappels = lancerRappels(app.log);
  // FlexPay : rattrape les rappels perdus (paiements et versements), toutes les 15 minutes.
  const rattrapage = setInterval(() => {
    void rattraperPaiements()
      .then(() => rattraperVersements())
      .catch((erreur) => app.log.error({ err: erreur }, 'Rattrapage FlexPay'));
  }, 15 * 60_000);
  rattrapage.unref();

  const arreter = async (signal: string) => {
    app.log.info(`Arret demande (${signal})`);
    arreterRappels();
    clearInterval(rattrapage);
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void arreter('SIGINT'));
  process.on('SIGTERM', () => void arreter('SIGTERM'));
}

void demarrer();
