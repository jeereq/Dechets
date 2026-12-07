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

  // --- type d'abonné, prix, évacuations et jours ------------------------------
  const tarifs = (await appel('GET', '/gestion/tarifs', tSup)).corps.data as any[];
  const appart = tarifs.find((t) => t.formule === 'MENSUELLE' && t.nomFr === 'Appartement');
  const passageRef = tarifs.find((t) => t.formule === 'PAR_PASSAGE');
  r = await appel('POST', '/gestion/menages', tSup, {
    ...base, telephone: '0819000073', quartier: 'Bon Marché', formule: 'MENSUELLE', tarifId: appart.id, evacuationsParSemaine: 2, joursPassage: [6, 3],
  });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  let n = await prisma.menage.findUniqueOrThrow({ where: { id: r.corps.data.id } });
  assert.deepEqual([n.quartier, n.typeAbonne, n.prix, n.prixDevise, n.evacuationsParSemaine, n.joursPassage], ['Bon Marché', 'Appartement', appart.montant, appart.devise, 2, [3, 6]]);
  ok('type pris dans la grille : prix et devise préremplis, 2 évacuations le mercredi et le samedi, quartier gardé');
  r = await appel('GET', '/gestion/menages?q=' + encodeURIComponent('0819 000 073'), tSup);
  const ligne = (r.corps.data.elements as any[]).find((m) => m.id === n.id);
  assert.ok(ligne, 'recherche par téléphone tapé avec le 0');
  assert.deepEqual([ligne.quartier, ligne.typeAbonne, ligne.prix, ligne.prixDevise], ['Bon Marché', 'Appartement', appart.montant, appart.devise]);
  ok('liste : retrouvé par « 0819 000 073 », avec quartier, type et prix');

  r = await appel('PATCH', `/gestion/menages/${n.id}`, tSup, { prix: 45000, prixDevise: 'CDF', evacuationsParSemaine: 3, joursPassage: [1, 3, 5] });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  n = await prisma.menage.findUniqueOrThrow({ where: { id: n.id } });
  assert.deepEqual([n.prix, n.prixDevise, n.evacuationsParSemaine, n.joursPassage, n.typeAbonne], [45000, 'CDF', 3, [1, 3, 5], 'Appartement']);
  ok('prix négocié et rythme modifiés depuis la fiche');

  for (const [nom, corps] of [
    ['jours ≠ évacuations', { evacuationsParSemaine: 2, joursPassage: [1, 2, 3] }],
    ['type de l’autre formule', { tarifId: passageRef.id }],
    ['devise inconnue', { prix: 10, prixDevise: 'XYZ' }],
  ] as const) {
    r = await appel('PATCH', `/gestion/menages/${n.id}`, tSup, corps);
    assert.equal(r.statut, 400, `${nom} : ${r.statut}`);
  }
  r = await appel('PATCH', `/gestion/menages/${n.id}`, tSup, { formule: 'PAR_PASSAGE', tarifId: passageRef.id, prix: null });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  n = await prisma.menage.findUniqueOrThrow({ where: { id: n.id } });
  assert.deepEqual([n.formule, n.evacuationsParSemaine, n.joursPassage, n.prix, n.typeAbonne], ['PAR_PASSAGE', null, [], passageRef.montant, passageRef.nomFr]);
  ok('jours et évacuations incohérents, type de l’autre formule et devise inconnue refusés ; passage à la formule « par passage »');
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
  {
    const p1 = (await appel('GET', '/gestion/demandes?statut=TERMINEE&taille=1&page=1', tSup)).corps.data;
    assert.deepEqual(Object.keys(p1).sort(), ['elements', 'page', 'taille', 'total']);
    assert.ok(p1.elements.length <= 1);
    const c = (await appel('GET', '/gestion/contacts?taille=2', tSup)).corps.data;
    assert.ok(c.elements.length <= 2 && typeof c.total === 'number' && typeof c.aTraiter === 'number');
    ok('demandes et messages du site : servis par pages');
  }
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
