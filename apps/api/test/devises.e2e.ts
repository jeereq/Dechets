import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { amorcer } from '../src/services/amorcage.js';

/** Devises : ajout, taux, devise par defaut, protections, et tableau de bord. La base est remise comme avant. */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown, jeton?: string) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL_ADMIN = '+243819000011';
const TEL_SUP = '+243819000012';
const nettoyer = async () => {
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: [TEL_ADMIN, TEL_SUP] } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: [TEL_ADMIN, TEL_SUP] } } });
  await prisma.devise.deleteMany({ where: { code: { in: ['EUR', 'ZAR'] } } });
};
await nettoyer();
await amorcer({ info: () => {}, warn: () => {} });
const avant = await prisma.devise.findMany({ orderBy: { code: 'asc' } });

async function session(telephone: string) {
  await prisma.codeConnexion.deleteMany({ where: { telephone } });
  const c = await appel('POST', '/auth/code', { telephone });
  const r = await appel('POST', '/auth/verifier', { telephone, code: c.corps.data.codeDeTest, espace: 'PERSONNEL' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps.data.jeton as string;
}

try {
  await prisma.personnel.create({ data: { nom: 'Test Admin', telephone: TEL_ADMIN, poste: 'ADMIN' } });
  await prisma.personnel.create({ data: { nom: 'Test Sup', telephone: TEL_SUP, poste: 'SUPERVISEUR' } });
  const tAdmin = await session(TEL_ADMIN);
  const tSup = await session(TEL_SUP);

  // lecture : tout le personnel ; ecriture : l'administrateur seul
  let r = await appel('GET', '/gestion/devises', undefined, tSup);
  assert.equal(r.statut, 200);
  assert.ok(r.corps.data.some((d: any) => d.code === 'CDF' && d.taux === 1));
  ok('le superviseur lit les devises (CDF et USD presents)');
  r = await appel('POST', '/gestion/devises', { code: 'EUR', nom: 'Euro', symbole: '€', taux: 3000 }, tSup);
  assert.equal(r.statut, 403);
  ok('le superviseur ne peut pas ajouter une devise');

  // ajout + validations
  r = await appel('POST', '/gestion/devises', { code: 'eur', nom: 'Euro', symbole: '€', taux: 3000 }, tAdmin);
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.ok(r.corps.data.some((d: any) => d.code === 'EUR' && d.taux === 3000 && d.decimales === 2));
  ok('ajout de l\'euro (code mis en majuscules)');
  r = await appel('POST', '/gestion/devises', { code: 'EUR', nom: 'Euro bis', symbole: '€', taux: 3000 }, tAdmin);
  assert.equal(r.statut, 409);
  r = await appel('POST', '/gestion/devises', { code: 'ZAR', nom: 'Rand', symbole: 'R', taux: 0 }, tAdmin);
  assert.equal(r.statut, 400);
  r = await appel('POST', '/gestion/devises', { code: 'E1', nom: 'Mauvais', symbole: 'x', taux: 5 }, tAdmin);
  assert.equal(r.statut, 400);
  ok('doublon, taux nul et code invalide refuses');

  // taux
  r = await appel('PATCH', '/gestion/devises/EUR', { taux: 3100.5 }, tAdmin);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.find((d: any) => d.code === 'EUR').taux, 3100.5);
  r = await appel('PATCH', '/gestion/devises/CDF', { taux: 2 }, tAdmin);
  assert.equal(r.statut, 400);
  ok('taux modifie ; le taux du franc reste 1');

  // devise par defaut
  r = await appel('POST', '/gestion/devises/EUR/defaut', undefined, tAdmin);
  assert.equal(r.statut, 200);
  assert.deepEqual(r.corps.data.filter((d: any) => d.parDefaut).map((d: any) => d.code), ['EUR']);
  let t = await appel('GET', '/gestion/tableau', undefined, tSup);
  assert.equal(t.statut, 200);
  assert.deepEqual(t.corps.data.devise, { code: 'EUR', symbole: '€', taux: 3100.5, decimales: 2 });
  ok('une seule devise par defaut ; le tableau de bord la renvoie avec son taux');

  r = await appel('PATCH', '/gestion/devises/EUR', { active: false }, tAdmin);
  assert.equal(r.statut, 409);
  r = await appel('DELETE', '/gestion/devises/EUR', undefined, tAdmin);
  assert.equal(r.statut, 409);
  ok('la devise par defaut ne se desactive ni ne se supprime');

  // retour au franc, puis suppression
  r = await appel('POST', '/gestion/devises/CDF/defaut', undefined, tAdmin);
  assert.equal(r.statut, 200);
  t = await appel('GET', '/gestion/tableau', undefined, tSup);
  assert.equal(t.corps.data.devise.code, 'CDF');
  r = await appel('PATCH', '/gestion/devises/EUR', { active: false }, tAdmin);
  assert.equal(r.statut, 200);
  r = await appel('POST', '/gestion/devises/EUR/defaut', undefined, tAdmin);
  assert.equal(r.statut, 409);
  r = await appel('DELETE', '/gestion/devises/CDF', undefined, tAdmin);
  assert.equal(r.statut, 409);
  r = await appel('DELETE', '/gestion/devises/EUR', undefined, tAdmin);
  assert.equal(r.statut, 200);
  assert.ok(!r.corps.data.some((d: any) => d.code === 'EUR'));
  ok('devise desactivee non choisissable ; franc non supprimable ; euro supprime');
} finally {
  await prisma.devise.updateMany({ data: { parDefaut: false } });
  await prisma.devise.update({ where: { code: 'CDF' }, data: { parDefaut: true } });
  for (const d of avant) await prisma.devise.update({ where: { code: d.code }, data: { taux: d.taux, active: d.active, parDefaut: d.parDefaut } });
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
console.log('\nDevises : tout est bon.');
