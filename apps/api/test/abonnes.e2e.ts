import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';

/** Inscription d'un abonné par l'équipe depuis le back-office. Les données de test sont supprimées à la fin. */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST', url: string, jeton: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: { authorization: `Bearer ${jeton}` } });
  return { statut: r.statusCode, corps: r.json() as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = { sup: '+243819000061', rec: '+243819000062', chauf: '+243819000063' };
const ABONNES = ['+243819000071', '+243819000072', '+243819000073'];
const nettoyer = async () => {
  await prisma.notification.deleteMany({ where: { menage: { telephone: { in: ABONNES } } } });
  await prisma.menage.deleteMany({ where: { telephone: { in: ABONNES } } });
  await prisma.equipe.deleteMany({ where: { nom: 'TEST A' } });
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
};
const makala = await prisma.commune.findUniqueOrThrow({ where: { slug: 'makala' }, select: { statut: true } });
await nettoyer();
await prisma.personnel.create({ data: { nom: 'Test Sup', telephone: TEL.sup, poste: 'SUPERVISEUR' } });
await prisma.personnel.create({ data: { nom: 'Test Rec', telephone: TEL.rec, poste: 'RECOUVREMENT' } });
await prisma.personnel.create({ data: { nom: 'Test Chauf', telephone: TEL.chauf, poste: 'CHAUFFEUR' } });
const equipe = await prisma.equipe.create({ data: { nom: 'TEST A', vehicule: 'TRICYCLE', jours: [2, 6] } });

async function session(telephone: string) {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, espace: 'PERSONNEL' } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}
const base = { nom: 'Ménage Kasongo', communeSlug: 'lingwala', avenue: 'Avenue de la Paix', parcelle: '12', repere: 'En face de la pharmacie' };

try {
  const tSup = await session(TEL.sup);
  const tRec = await session(TEL.rec);
  const tChauf = await session(TEL.chauf);

  let r = await appel('POST', '/gestion/menages', tSup, { ...base, telephone: '081 900 0071', equipeId: equipe.id, formule: 'MENSUELLE' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.match(r.corps.data.code, /^MN-\d{4,}$/);
  assert.equal(r.corps.data.communeDesservie, true);
  const m = await prisma.menage.findUnique({ where: { id: r.corps.data.id } });
  assert.equal(m!.telephone, '+243819000071');
  assert.equal(m!.statut, 'ACTIF');
  assert.ok(m!.valideLe);
  assert.equal(m!.equipeId, equipe.id);
  assert.equal(m!.repere, 'En face de la pharmacie');
  ok('le superviseur inscrit un abonné : compte actif, numéro MN, équipe, téléphone normalisé');

  r = await appel('POST', '/gestion/menages', tSup, { ...base, telephone: '+243819000071' });
  assert.equal(r.statut, 409);
  ok('un téléphone déjà abonné est refusé');

  r = await appel('POST', '/gestion/menages', tRec, { ...base, telephone: '0819000072', equipeId: equipe.id });
  assert.equal(r.statut, 403);
  r = await appel('POST', '/gestion/menages', tRec, { ...base, telephone: '0819000072', communeSlug: 'makala' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.equal(r.corps.data.communeDesservie, false);
  assert.equal((await prisma.menage.findUnique({ where: { id: r.corps.data.id } }))!.attendOuverture, true);
  ok('l’agent de recouvrement inscrit aussi, sans choisir l’équipe ; une commune non desservie est signalée');

  assert.equal((await appel('POST', '/gestion/menages', tChauf, { ...base, telephone: '0819000073' })).statut, 403);
  for (const [nom, corps] of [
    ['commune inconnue', { ...base, telephone: '0819000073', communeSlug: 'atlantide' }],
    ['téléphone invalide', { ...base, telephone: '12' }],
    ['parcelle vide', { ...base, telephone: '0819000073', parcelle: '' }],
  ] as const) {
    r = await appel('POST', '/gestion/menages', tSup, corps);
    assert.ok([400, 404].includes(r.statut), `${nom} : ${r.statut}`);
  }
  ok('le terrain n’inscrit pas ; commune, téléphone et parcelle sont contrôlés');

  // --- par zone -------------------------------------------------------------
  const zones = (await appel('GET', '/gestion/menages/zones', tRec)).corps.data as Array<{ slug: string; nombre: number }>;
  assert.ok((zones.find((z) => z.slug === 'makala')?.nombre ?? 0) >= 1);
  const makala = await appel('GET', '/gestion/menages?communeSlug=makala&q=Kasongo', tRec);
  assert.ok(makala.corps.data.elements.some((m: any) => m.telephone === '+243819000072'));
  const lingwala = await appel('GET', '/gestion/menages?communeSlug=lingwala&q=Kasongo', tRec);
  assert.ok(!lingwala.corps.data.elements.some((m: any) => m.telephone === '+243819000072'));
  assert.equal((await appel('GET', '/gestion/demandes?communeSlug=lingwala', tSup)).statut, 200);
  assert.equal((await appel('GET', '/gestion/demandes/zones?statut=RECUE', tSup)).statut, 200);
  assert.equal((await appel('GET', '/gestion/demandes/zones', tRec)).statut, 403);
  ok('abonnés et demandes se filtrent par zone, avec le nombre par commune');

  const liste = await appel('GET', '/gestion/menages?q=Kasongo', tSup);
  assert.ok(liste.corps.data.elements?.length ?? liste.corps.data.menages?.length ?? JSON.stringify(liste.corps).includes('MN-'));
  ok('le nouvel abonné apparaît dans la liste');
} finally {
  await nettoyer();
  await prisma.commune.update({ where: { slug: 'makala' }, data: { statut: makala.statut } });
  await app.close();
  await prisma.$disconnect();
}
console.log('\nInscription par l’équipe : tout est bon.');
