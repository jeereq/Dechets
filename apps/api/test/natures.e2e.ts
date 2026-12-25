import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { amorcerNatures } from '../src/lib/natures.js';

/** Nature des déchets collectés : la liste de la direction, cochée sur le terrain, comptée dans le rapport. */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, jeton: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: { authorization: `Bearer ${jeton}` } });
  return { statut: r.statusCode, corps: (r.body ? r.json() : null) as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = { admin: '+243819500001', sup: '+243819500002', ebo: '+243819500003', menage: '+243819500011' };
const tels = Object.values(TEL);
const NOM = 'TEST Déchets électroniques';
const nettoyer = async () => {
  await prisma.passage.deleteMany({ where: { menage: { telephone: TEL.menage } } });
  await prisma.notification.deleteMany({ where: { menage: { telephone: TEL.menage } } });
  await prisma.demandeCollecte.deleteMany({ where: { menage: { telephone: TEL.menage } } });
  await prisma.menage.deleteMany({ where: { telephone: TEL.menage } });
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.equipe.deleteMany({ where: { nom: 'TEST Natures' } });
  await prisma.natureDechet.deleteMany({ where: { nomFr: { startsWith: 'TEST ' } } });
};
await nettoyer();
await amorcerNatures();

const commune = await prisma.commune.findUniqueOrThrow({ where: { slug: 'lingwala' } });
const equipe = await prisma.equipe.create({ data: { nom: 'TEST Natures', vehicule: 'TRICYCLE', jours: [1, 2, 3, 4, 5, 6, 7] } });
await prisma.personnel.create({ data: { nom: 'Test Admin Natures', telephone: TEL.admin, poste: 'ADMIN' } });
await prisma.personnel.create({ data: { nom: 'Test Sup Natures', telephone: TEL.sup, poste: 'SUPERVISEUR' } });
await prisma.personnel.create({ data: { nom: 'Test Éboueur Natures', telephone: TEL.ebo, poste: 'EBOUEUR', equipeId: equipe.id } });
const menage = await prisma.menage.create({
  data: { code: 'TNA-001', nom: 'Test Natures Famille', telephone: TEL.menage, communeId: commune.id, avenue: 'Av. Test', parcelle: '1', formule: 'MENSUELLE', statut: 'ACTIF' },
});
// Aujourd'hui à Kinshasa (UTC+1), à minuit UTC comme les passages des tournées.
const jour = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
const passage = await prisma.passage.create({ data: { menageId: menage.id, equipeId: equipe.id, date: new Date(`${jour}T00:00:00.000Z`) } });

async function session(telephone: string) {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, espace: 'PERSONNEL' } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}

try {
  const tAdmin = await session(TEL.admin);
  const tSup = await session(TEL.sup);
  const tEbo = await session(TEL.ebo);

  // --- la liste de la direction ----------------------------------------------------------------------
  let r = await appel('GET', '/gestion/natures', tAdmin);
  assert.ok(r.corps.data.some((n: any) => n.nomFr === 'Plastiques'), 'liste de départ');
  r = await appel('POST', '/gestion/natures', tAdmin, { nomFr: NOM, nomEn: 'TEST E-waste', descriptionFr: 'Piles, téléphones' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const nouvelle = r.corps.data.find((n: any) => n.nomFr === NOM);
  assert.equal(nouvelle.passages, 0);
  assert.equal((await appel('POST', '/gestion/natures', tAdmin, { nomFr: NOM })).statut, 409, 'pas deux fois le même nom');
  assert.equal((await appel('POST', '/gestion/natures', tSup, { nomFr: 'TEST Autre' })).statut, 403, 'seule la direction change la liste');
  assert.equal((await appel('GET', '/gestion/natures', tSup)).statut, 200, 'le superviseur la lit');
  ok('la direction définit la liste ; les autres la lisent');

  // --- sur le terrain ----------------------------------------------------------------------------------
  r = await appel('GET', `/terrain/tournee?date=${jour}`, tEbo);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const proposees = r.corps.data.natures as Array<{ id: string; nomFr: string }>;
  assert.ok(proposees.some((n) => n.id === nouvelle.id));
  const plastiques = proposees.find((n) => n.nomFr === 'Plastiques')!;
  r = await appel('POST', `/terrain/passages/${passage.id}/marquer`, tEbo, { resultat: 'COLLECTE', nbSacs: 3, natures: [plastiques.id, nouvelle.id, plastiques.id] });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual((await prisma.passage.findUniqueOrThrow({ where: { id: passage.id } })).natures.sort(), [plastiques.id, nouvelle.id].sort());
  assert.equal((await appel('POST', `/terrain/passages/${passage.id}/marquer`, tEbo, { resultat: 'COLLECTE', nbSacs: 1, natures: ['inconnue'] })).statut, 400);
  // Un passage sans collecte ne garde aucune nature.
  await appel('POST', `/terrain/passages/${passage.id}/marquer`, tEbo, { resultat: 'PERSONNE_SUR_PLACE', natures: [plastiques.id] });
  assert.deepEqual((await prisma.passage.findUniqueOrThrow({ where: { id: passage.id } })).natures, []);
  await appel('POST', `/terrain/passages/${passage.id}/marquer`, tEbo, { resultat: 'COLLECTE', nbSacs: 3, natures: [plastiques.id, nouvelle.id] });
  ok('l’éboueur coche les natures ramassées (sans doublon ; seulement pour une collecte)');

  // --- au bureau et dans le rapport ------------------------------------------------------------------
  r = await appel('GET', `/gestion/tournees/${jour}/${equipe.id}`, tSup);
  assert.deepEqual(r.corps.data.passages.find((p: any) => p.id === passage.id).natures.length, 2);
  const rap = (await appel('GET', `/gestion/rapport?mois=${jour.slice(0, 7)}`, tAdmin)).corps.data;
  const ligne = rap.dechets.parNature.find((n: any) => n.id === nouvelle.id);
  assert.deepEqual([ligne.collectes, ligne.sacs], [1, 3]);
  ok('les natures s’affichent sur la tournée et le rapport du mois en fait la répartition');

  // --- l'abonné signale ce qu'il a à évacuer ------------------------------------------------------------
  await prisma.menage.update({ where: { id: menage.id }, data: { credit: 50_000, photo: 'https://res.cloudinary.com/demo/image/upload/v1/benime/abonnes/p.jpg' } });
  const cm = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone: TEL.menage } });
  const tMen = (await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone: TEL.menage, code: cm.json().data.codeDeTest } })).json().data.jeton as string;
  const apercu = (await appel('GET', '/demandes/apercu', tMen)).corps.data;
  const encombrants = apercu.natures.find((n: any) => n.nomFr === 'Encombrants');
  assert.ok(encombrants && encombrants.nomEn === 'Bulky waste');
  r = await appel('POST', '/demandes', tMen, { type: 'DES_QUE_POSSIBLE', natures: [encombrants.id] });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.deepEqual(r.corps.data.natures, [encombrants.id]);
  assert.equal((await appel('POST', '/demandes', tMen, { type: 'DES_QUE_POSSIBLE', natures: ['inconnue'] })).statut, 400);
  const liste = (await appel('GET', '/demandes', tMen)).corps.data;
  assert.equal(liste[0].naturesNoms[0].nomFr, 'Encombrants');
  const demandeGestion = (await appel('GET', '/gestion/demandes', tSup)).corps.data.elements.find((d: any) => d.id === r.corps.data.id);
  assert.deepEqual(demandeGestion.natures, [encombrants.id]);
  // Planifiée pour aujourd'hui : l'équipe voit ce qui a été signalé, et la photo de l'abonné.
  assert.equal((await appel('POST', `/gestion/demandes/${r.corps.data.id}/planifier`, tSup, { datePlanifiee: jour })).statut, 200);
  const ligneTerrain = (await appel('GET', `/terrain/tournee?date=${jour}`, tEbo)).corps.data.passages.find((p: any) => p.menage.id === menage.id);
  assert.deepEqual(ligneTerrain.naturesDemandees, [encombrants.id]);
  assert.match(ligneTerrain.menage.photo, /cloudinary/);
  const trouve = (await appel('GET', '/terrain/abonnes?q=TNA-001', tSup)).corps.data;
  assert.match((Array.isArray(trouve) ? trouve : trouve.elements)[0].photo, /cloudinary/);
  ok('l’abonné signale ce qu’il a à évacuer ; le bureau et l’équipe le voient, avec sa photo');

  // --- export Excel du rapport ---------------------------------------------------------------------------
  const excel = await app.inject({ method: 'GET', url: `/gestion/rapport/excel?mois=${jour.slice(0, 7)}&langue=fr`, headers: { authorization: `Bearer ${tAdmin}` } });
  assert.equal(excel.statusCode, 200, excel.body);
  assert.match(String(excel.headers['content-type']), /spreadsheetml/);
  assert.equal(excel.rawPayload.subarray(0, 2).toString(), 'PK', 'un vrai classeur (zip)');
  const ExcelJS = (await import('exceljs')).default;
  const classeur = new ExcelJS.Workbook();
  await classeur.xlsx.load(excel.rawPayload as unknown as ArrayBuffer);
  const noms = classeur.worksheets.map((w) => w.name);
  for (const n of ['Résumé', 'Encaissements par jour', 'Qui doit payer', 'Abonnés ajoutés', 'Nature des déchets']) assert.ok(noms.includes(n), n);
  const ajoutes = classeur.getWorksheet('Abonnés ajoutés')!;
  let vu = false;
  ajoutes.eachRow((ligne) => { if (ligne.getCell(2).value === 'TNA-001') vu = true; });
  assert.ok(vu, 'l’abonné du test est dans la feuille des abonnés ajoutés');
  const en = await app.inject({ method: 'GET', url: `/gestion/rapport/excel?mois=${jour.slice(0, 7)}&langue=en`, headers: { authorization: `Bearer ${tAdmin}` } });
  const classeurEn = new ExcelJS.Workbook();
  await classeurEn.xlsx.load(en.rawPayload as unknown as ArrayBuffer);
  assert.ok(classeurEn.worksheets.some((w) => w.name === 'Summary'));
  assert.equal((await app.inject({ method: 'GET', url: `/gestion/rapport/excel?mois=${jour.slice(0, 7)}`, headers: { authorization: `Bearer ${tSup}` } })).statusCode, 403);
  ok('rapport du mois en Excel (français ou anglais), réservé aux montants globaux');

  // --- masquer, ne pas supprimer ce qui sert déjà ----------------------------------------------------
  assert.equal((await appel('DELETE', `/gestion/natures/${nouvelle.id}`, tAdmin)).statut, 409);
  r = await appel('PATCH', `/gestion/natures/${nouvelle.id}`, tAdmin, { actif: false });
  assert.equal(r.corps.data.find((n: any) => n.id === nouvelle.id).passages, 1);
  r = await appel('GET', `/terrain/tournee?date=${jour}`, tEbo);
  assert.ok(!r.corps.data.natures.some((n: any) => n.id === nouvelle.id), 'masquée : plus proposée');
  assert.equal((await appel('POST', `/terrain/passages/${passage.id}/marquer`, tEbo, { resultat: 'COLLECTE', nbSacs: 2, natures: [nouvelle.id] })).statut, 400);
  r = await appel('POST', '/gestion/natures', tAdmin, { nomFr: 'TEST Jetable' });
  const jetable = r.corps.data.find((n: any) => n.nomFr === 'TEST Jetable');
  assert.equal((await appel('POST', `/gestion/natures/${jetable.id}/deplacer`, tAdmin, { sens: 'haut' })).statut, 200);
  assert.equal((await appel('DELETE', `/gestion/natures/${jetable.id}`, tAdmin)).statut, 200);
  ok('une nature utilisée se masque (elle reste sur les anciens passages) ; une nature jamais utilisée se supprime');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
console.log('\nNature des déchets : tout est bon.');
