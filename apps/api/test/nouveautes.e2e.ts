import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { assurerRoles } from '../src/lib/roles.js';
import { choisirEquipe, cleSecteur } from '../src/lib/secteurs.js';

/** Géolocalisation, secteurs d'équipe, fil d'actualités, agent commercial sur le terrain. */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, jeton?: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: (r.body ? r.json() : null) as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = { admin: '+243819100001', com: '+243819100002', ebo: '+243819100003', ab1: '+243819100011', ab2: '+243819100012', ab3: '+243819100013', ins: '+243819100021' };
const NOM_EQ = ['Test Secteur Nord', 'Test Secteur Sud'];
const nettoyer = async () => {
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.affectationMembre.deleteMany({ where: { personnel: { telephone: { in: Object.values(TEL) } } } });
  await prisma.affectation.deleteMany({ where: { equipe: { nom: { in: NOM_EQ } } } });
  // Les SMS partent en arrière-plan : on laisse finir ceux en cours.
  await new Promise((fin) => setTimeout(fin, 400));
  await prisma.notification.deleteMany({ where: { menage: { telephone: { in: Object.values(TEL) } } } });
  await prisma.menage.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.equipe.deleteMany({ where: { nom: { in: NOM_EQ } } });
  await prisma.publication.deleteMany({ where: { titre: { startsWith: 'Test actu' } } });
};
await nettoyer();
await assurerRoles();

// --- logique des secteurs, sans base ---------------------------------------------
assert.equal(cleSecteur('Av. Kasa-Vubu'), 'kasa vubu');
assert.equal(cleSecteur('AVENUE  kasa vubu'), 'kasa vubu');
assert.equal(cleSecteur('Quartier Révolution'), 'revolution');
const eqs = [
  { id: 'a', quartiers: ['Révolution'], avenues: [] },
  { id: 'b', quartiers: [], avenues: ['Av. Kasa-Vubu'] },
  { id: 'c', quartiers: [], avenues: [] },
];
assert.equal(choisirEquipe(eqs, 'Revolution', 'Avenue Kasa Vubu'), 'b');
assert.equal(choisirEquipe(eqs, 'revolution', 'Av. Lumumba'), 'a');
assert.equal(choisirEquipe(eqs, 'Autre', 'Av. Lumumba'), 'c');
assert.equal(choisirEquipe([...eqs, { id: 'd', quartiers: [], avenues: [] }], 'Autre', 'Av. X'), null);
ok('secteurs : avenue d’abord, puis quartier entier, puis l’équipe sans secteur ; pas de choix si doute');

const role = async (code: string) => prisma.role.findUniqueOrThrow({ where: { code } });
const commune = await prisma.commune.findUniqueOrThrow({ where: { slug: 'lingwala' } });
await prisma.personnel.create({ data: { nom: 'Test Admin Nouveautés', telephone: TEL.admin, poste: 'ADMIN', roleId: (await role('ADMIN')).id } });
const nord = await prisma.equipe.create({ data: { nom: NOM_EQ[0]!, jours: [1, 3], communeId: commune.id } });
const sud = await prisma.equipe.create({ data: { nom: NOM_EQ[1]!, jours: [2, 4], communeId: commune.id } });
const commercial = await prisma.personnel.create({ data: { nom: 'Test Commercial Terrain', telephone: TEL.com, poste: 'BUREAU', roleId: (await role('COMMERCIAL')).id, equipeId: nord.id } });
const eboueur = await prisma.personnel.create({ data: { nom: 'Test Éboueur Nord', telephone: TEL.ebo, poste: 'EBOUEUR', roleId: (await role('EBOUEUR')).id, equipeId: nord.id } });

async function session(telephone: string) {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, espace: 'PERSONNEL' } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}

try {
  const tAdmin = await session(TEL.admin);

  // --- secteurs d'équipe -----------------------------------------------------------
  let r = await appel('PATCH', `/gestion/equipes/${nord.id}`, tAdmin, { avenues: ['Av. Testnord', 'avenue testnord', 'Av. Testmongala'] });
  assert.equal(r.statut, 200);
  await appel('PATCH', `/gestion/equipes/${sud.id}`, tAdmin, { quartiers: ['Testquartier-Sud'] });
  r = await appel('GET', '/gestion/equipes', tAdmin);
  assert.deepEqual(r.corps.data.find((e: any) => e.id === nord.id).avenues, ['Av. Testmongala', 'Av. Testnord']);
  ok('secteur d’une équipe enregistré, sans doublon');

  const creer = (telephone: string, quartier: string, avenue: string) =>
    appel('POST', '/gestion/menages', tAdmin, { nom: `Test Abonné ${avenue}`, telephone, communeSlug: 'lingwala', quartier, avenue, parcelle: '5', formule: 'MENSUELLE' });
  const a1 = await creer(TEL.ab1, 'Testquartier-Sud', 'Avenue Testnord');
  const a2 = await creer(TEL.ab2, 'Testquartier-Sud', 'Av. Testlukusa');
  assert.equal(a1.statut, 201, JSON.stringify(a1.corps));
  const m1 = await prisma.menage.findUniqueOrThrow({ where: { telephone: TEL.ab1 } });
  const m2 = await prisma.menage.findUniqueOrThrow({ where: { telephone: TEL.ab2 } });
  assert.equal(m1.equipeId, nord.id);
  assert.equal(m2.equipeId, sud.id);
  ok('nouvel abonné : rattaché à l’équipe de son avenue, sinon de son quartier');

  await prisma.menage.update({ where: { id: m2.id }, data: { equipeId: null } });
  r = await appel('POST', `/gestion/equipes/${sud.id}/rattacher`, tAdmin, { simuler: true });
  assert.equal(r.corps.data.sansEquipe, 1);
  assert.equal(r.corps.data.rattaches, 0);
  r = await appel('POST', `/gestion/equipes/${sud.id}/rattacher`, tAdmin, {});
  assert.equal(r.corps.data.rattaches, 1);
  assert.equal((await prisma.menage.findUniqueOrThrow({ where: { id: m2.id } })).equipeId, sud.id);
  r = await appel('GET', '/gestion/secteurs?commune=lingwala', tAdmin);
  const kv = r.corps.data.avenues.find((a: any) => cleSecteur(a.nom) === 'testnord');
  assert.ok(kv && kv.equipes.some((e: any) => e.id === nord.id));
  ok('rattacher les abonnés du secteur (aperçu, puis pour de vrai) ; liste des avenues avec leur équipe');

  // --- géolocalisation ---------------------------------------------------------------
  r = await appel('PATCH', `/gestion/menages/${m1.id}`, tAdmin, { position: { latitude: -4.3217, longitude: 15.3125 } });
  assert.equal(r.statut, 200);
  let m = await prisma.menage.findUniqueOrThrow({ where: { id: m1.id } });
  assert.equal(m.positionSource, 'BUREAU');
  assert.equal((await appel('PATCH', `/gestion/menages/${m1.id}`, tAdmin, { position: { latitude: 15.31, longitude: -4.32 } })).statut, 400);
  r = await appel('GET', '/gestion/menages/carte?communeSlug=lingwala', tAdmin);
  assert.ok(r.corps.data.points.some((p: any) => p.id === m1.id && p.latitude === -4.3217));
  assert.ok(r.corps.data.sansPosition >= 1);
  ok('le bureau place un abonné sur la carte ; coordonnées inversées refusées ; carte des abonnés');

  const tEbo = await session(TEL.ebo);
  r = await appel('PUT', `/terrain/menages/${m1.id}/position`, tEbo, { latitude: -4.32181, longitude: 15.31262, precision: 12 });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  m = await prisma.menage.findUniqueOrThrow({ where: { id: m1.id } });
  assert.equal(m.positionSource, 'AGENT');
  assert.equal((await appel('PUT', `/terrain/menages/${m2.id}/position`, tEbo, { latitude: -4.32, longitude: 15.31 })).statut, 403);
  assert.equal((await appel('PUT', `/terrain/menages/${m1.id}/position`, tEbo, { latitude: -4.32, longitude: 15.31, precision: 900 })).statut, 400);
  ok('l’agent enregistre la position sur place (son équipe seulement, précision suffisante)');

  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone: TEL.ab1 } });
  const v = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone: TEL.ab1, code: c.json().data.codeDeTest } });
  const tAb = v.json().data.jeton as string;
  r = await appel('PUT', '/moi/position', tAb, { latitude: -4.3219, longitude: 15.3127 });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual([r.corps.data.position.latitude, r.corps.data.position.longitude], [-4.3219, 15.3127]);
  assert.equal((await prisma.menage.findUniqueOrThrow({ where: { id: m1.id } })).positionSource, 'ABONNE');
  ok('l’abonné enregistre sa position depuis son espace');

  // --- fil d'actualités ------------------------------------------------------------------
  r = await appel('POST', '/gestion/publications', tAdmin, { titre: 'Test actu site', texte: 'Nouvelle commune desservie.', surSite: true, pourAbonnes: true, publiee: true });
  assert.equal(r.statut, 201);
  const pSite = r.corps.data.id as string;
  r = await appel('POST', '/gestion/publications', tAdmin, { titre: 'Test actu équipes', texte: 'Réunion lundi à 7 h.', surSite: false, pourAbonnes: false, pourEquipes: true, publiee: true });
  const pEq = r.corps.data.id as string;
  r = await appel('POST', '/gestion/publications', tAdmin, { titre: 'Test actu brouillon', texte: 'Pas encore en ligne.', publiee: false });
  const pBr = r.corps.data.id as string;
  assert.equal((await appel('POST', '/gestion/publications', tAdmin, { titre: 'Test actu sans public', texte: 'Personne.', surSite: false, pourAbonnes: false, pourEquipes: false })).statut, 400);
  const ids = (x: any) => x.corps.data.elements.map((e: any) => e.id);
  const site = await appel('GET', '/actualites');
  assert.ok(ids(site).includes(pSite) && !ids(site).includes(pEq) && !ids(site).includes(pBr));
  const ab = await appel('GET', '/moi/actualites', tAb);
  assert.ok(ids(ab).includes(pSite) && !ids(ab).includes(pEq));
  const eq = await appel('GET', '/terrain/actualites', tEbo);
  assert.ok(ids(eq).includes(pEq) && !ids(eq).includes(pSite));
  r = await appel('PATCH', `/gestion/publications/${pBr}`, tAdmin, { publiee: true });
  assert.ok(r.corps.data.publieLe);
  assert.equal((await appel('DELETE', `/gestion/publications/${pBr}`, tAdmin)).statut, 204);
  ok('publications : chacune à son public (site, abonnés, équipes) ; brouillons hors ligne');

  // --- filtres et détail sur le site ---------------------------------------------------
  r = await appel('POST', '/gestion/publications', tAdmin, { titre: 'Test actu panneaux solaires', texte: 'Le solaire crée des emplois.', rubrique: 'ENERGIE', surSite: true, publiee: true });
  const pEn = r.corps.data.id as string;
  assert.equal(r.corps.data.rubrique, 'ENERGIE');
  assert.equal((await appel('POST', '/gestion/publications', tAdmin, { titre: 'Test actu rubrique', texte: 'Inconnue.', rubrique: 'SPORT' })).statut, 400);
  let f = await appel('GET', '/actualites?rubrique=ENERGIE');
  assert.ok(ids(f).includes(pEn) && !ids(f).includes(pSite));
  assert.ok(f.corps.data.filtres.rubriques.ENERGIE >= 1 && f.corps.data.filtres.annees.length >= 1);
  f = await appel('GET', `/actualites?q=${encodeURIComponent('PANNEAUX sol')}`);
  assert.ok(ids(f).includes(pEn) && !ids(f).includes(pSite));
  f = await appel('GET', '/actualites?annee=2020');
  assert.equal(f.corps.data.total, 0);
  f = await appel('GET', '/actualites?rubrique=INCONNUE&ordre=anciennes');
  assert.equal(f.statut, 200);
  const d = await appel('GET', `/actualites/${pEn}`);
  assert.equal(d.statut, 200);
  assert.equal(d.corps.data.rubrique, 'ENERGIE');
  assert.ok(!d.corps.data.autres.some((x: any) => x.id === pEn));
  assert.ok('precedente' in d.corps.data && 'suivante' in d.corps.data);
  if (d.corps.data.precedente) assert.ok(new Date(d.corps.data.precedente.publieLe) <= new Date(d.corps.data.publieLe));
  assert.equal((await appel('GET', `/actualites/${pEq}`)).statut, 404);
  await appel('DELETE', `/gestion/publications/${pEn}`, tAdmin);
  ok('site : filtres par rubrique, recherche et année ; détail d’une actualité (pas celles réservées aux équipes)');

  // --- agent commercial dans l'équipe de terrain -----------------------------------------------
  const tCom = await session(TEL.com);
  r = await appel('GET', '/terrain/moi', tCom);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.data.commercial, true);
  assert.equal(r.corps.data.peutInscrire, true);
  assert.equal(r.corps.data.peutCollecter, false);
  assert.equal((await appel('GET', '/terrain/tournee', tCom)).statut, 403);
  r = await appel('GET', '/terrain/inscriptions', tCom);
  assert.equal(r.corps.data.communeEquipe, 'lingwala');
  r = await appel('POST', '/terrain/inscriptions', tCom, {
    nom: 'Test Inscrit Terrain',
    telephone: TEL.ins,
    communeSlug: 'lingwala',
    quartier: 'Testquartier-Sud',
    avenue: 'Av. Testmongala',
    parcelle: '7',
    position: { latitude: -4.325, longitude: 15.31 },
  });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const ins = await prisma.menage.findUniqueOrThrow({ where: { telephone: TEL.ins } });
  assert.equal(ins.statut, 'A_VALIDER');
  assert.equal(ins.inscritParId, commercial.id);
  assert.equal(ins.equipeId, nord.id);
  assert.equal(ins.positionSource, 'AGENT');
  assert.equal((await appel('POST', '/terrain/inscriptions', tCom, { nom: 'Doublon', telephone: TEL.ins, communeSlug: 'lingwala', avenue: 'Av. X', parcelle: '1' })).statut, 409);
  r = await appel('GET', '/terrain/inscriptions', tCom);
  assert.ok(r.corps.data.elements.some((e: any) => e.code === ins.code && e.statut === 'A_VALIDER'));
  r = await appel('GET', `/gestion/menages/${ins.id}`, tAdmin);
  assert.equal(r.corps.data.inscritPar.nom, 'Test Commercial Terrain');
  assert.equal((await appel('POST', '/terrain/inscriptions', tEbo, { nom: 'X', telephone: '+243819100099', communeSlug: 'lingwala', avenue: 'Av. X', parcelle: '1' })).statut, 403);
  ok('agent commercial : accès terrain, inscription à valider (équipe du secteur, position), pas de tournée');

  const demain = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);
  r = await appel('PUT', `/gestion/planning/${demain}`, tAdmin, {
    equipes: [{ equipeId: nord.id, vehiculeId: null, chauffeurId: null, superviseurId: null, eboueurIds: [eboueur.id], commercialIds: [commercial.id] }],
  });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  r = await appel('GET', `/gestion/planning?date=${demain}`, tAdmin);
  const ligne = r.corps.data.equipes.find((e: any) => e.id === nord.id);
  assert.ok(ligne.affectation.membres.some((m: any) => m.id === commercial.id && m.role === 'COMMERCIAL'));
  assert.ok(r.corps.data.personnel.some((p: any) => p.id === commercial.id && p.commercial === true));
  r = await appel('PUT', `/gestion/planning/${demain}`, tAdmin, {
    equipes: [{ equipeId: nord.id, vehiculeId: null, chauffeurId: null, superviseurId: null, eboueurIds: [], commercialIds: [eboueur.id] }],
  });
  assert.equal(r.statut, 400);
  ok('planning : un agent commercial dans l’équipe du jour ; un éboueur ne peut pas être commercial');

  console.log('\nNouveautés (carte, secteurs, actualités, commercial) : tout est bon.');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
