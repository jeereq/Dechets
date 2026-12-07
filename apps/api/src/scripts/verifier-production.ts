import { controlerConfiguration } from '../lib/controle-production.js';
import { env } from '../env.js';

/**
 * À lancer sur le serveur de production (ou avec ses variables) avant d'ouvrir au public :
 *   pnpm --filter @benime/api verifier:production
 * Sort en erreur s'il reste un point bloquant.
 */
const points = controlerConfiguration({ ...env, JWT_SECRET: process.env.JWT_SECRET, CORS_ORIGINS: env.CORS_ORIGINS });
const marque = { ok: '  ok      ', attention: '  à voir  ', bloquant: '  BLOQUANT' } as const;
for (const p of points) console.log(`${marque[p.niveau]}  ${p.sujet} : ${p.message}`);
const bloquants = points.filter((p) => p.niveau === 'bloquant').length;
const attention = points.filter((p) => p.niveau === 'attention').length;
console.log(`\n${bloquants} point(s) bloquant(s), ${attention} à voir.`);
process.exit(bloquants ? 1 : 0);
