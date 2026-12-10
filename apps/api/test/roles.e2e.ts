import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { assurerRoles } from '../src/lib/roles.js';

/** Rôles modifiables : création, droits appliqués aux pages, règles de direction. Données de test supprimées à la fin. */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT', url: string, jeton: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: { authorization: `Bearer ${jeton}` } });
  return { statut: r.statusCode, corps: r.json() as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = { admin: '+243819000081', sup: '+243819000082', com: '+243819000083', nouveau: '+243819000084' };
const NOMS = ['TEST Commercial junior', 'TEST Caissier', 'TEST Renommé'];
const nettoyer = async () => {
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.role.deleteMany({ where: { nom: { in: NOMS } } });
};
await nettoyer();
await assurerRoles();
const roleCode = async (code: string) => prisma.role.findUniqueOrThrow({ where: { code } });
await prisma.personnel.create({ data: { nom: 'Test Admin', telephone: TEL.admin, poste: 'ADMIN', roleId: (await roleCode('ADMIN')).id } });
await prisma.personnel.create({ data: { nom: 'Test Sup', telephone: TEL.sup, poste: 'SUPERVISEUR', roleId: (await roleCode('SUPERVISEUR')).id } });
const commercial = await roleCode('COMMERCIAL');
await prisma.personnel.create({ data: { nom: 'Test Com', telephone: TEL.com, poste: 'BUREAU', roleId: commercial.id } });

async function session(telephone: string) {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, espace: 'PERSONNEL' } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}

try {
  const tAdmin = await session(TEL.admin);
  const tSup = await session(TEL.sup);
  const tCom = await session(TEL.com);

  // --- l'agent commercial de départ ---------------------------------------------
  let r = await appel('GET', '/gestion/moi', tCom);
  assert.equal(r.corps.data.role.nom, 'Agent commercial');
  assert.deepEqual([...r.corps.data.droits].sort(), [...commercial.droits].sort());
  for (const [url, attendu] of [
    ['/gestion/tableau', 200],
    ['/gestion/menages', 200],
    ['/gestion/demandes', 200],
    ['/gestion/communes', 200],
    ['/gestion/contacts', 200],
    ['/gestion/paiements', 200],
    ['/gestion/tournees', 404],
    ['/gestion/planning', 403],
    ['/gestion/vehicules', 403],
    ['/gestion/personnel', 403],
    ['/gestion/roles', 403],
  ] as const) {
    if (attendu === 404) continue;
    assert.equal((await appel('GET', url, tCom)).statut, attendu, url);
  }
  ok('agent commercial : tableau, abonnés, demandes, zones et paiements ; ni planning, ni parc, ni personnel');
  assert.equal((await appel('POST', '/gestion/demandes/x/planifier', tCom, { date: '2026-12-20' })).statut, 403);
  assert.equal((await appel('POST', '/gestion/communes/makala/prevenir', tCom, {})).statut, 403);
  ok('il voit les demandes et les zones sans pouvoir les traiter');
  r = await app.inject({ method: 'GET', url: '/terrain/moi', headers: { authorization: `Bearer ${tCom}` } }).then((x) => ({ statut: x.statusCode }));
  // Un agent commercial peut accompagner une équipe : il a l'application terrain, sans tournée.
  assert.equal(r.statut, 200);
  assert.equal((await app.inject({ method: 'GET', url: '/terrain/tournee', headers: { authorization: `Bearer ${tCom}` } })).statusCode, 403);
  ok('agent commercial : application terrain pour inscrire, sans tournée');

  // --- créer et modifier un rôle ---------------------------------------------
  assert.equal((await appel('POST', '/gestion/roles', tSup, { nom: NOMS[0], base: 'BUREAU', droits: ['abonnes.voir'] })).statut, 403);
  ok('le superviseur ne crée pas de rôle');
  r = await appel('POST', '/gestion/roles', tAdmin, { nom: NOMS[0], base: 'BUREAU', droits: ['abonnes.voir', 'abonnes.inscrire', 'abonnes.voir'] });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const junior = r.corps.data;
  assert.deepEqual(junior.droits, ['abonnes.voir', 'abonnes.inscrire']);
  assert.equal((await appel('POST', '/gestion/roles', tAdmin, { nom: NOMS[1], base: 'BUREAU', droits: ['n.importe.quoi'] })).statut, 400);
  assert.equal((await appel('POST', '/gestion/roles', tAdmin, { nom: NOMS[1], base: 'ADMIN', droits: [] })).statut, 400);
  assert.equal((await appel('POST', '/gestion/roles', tAdmin, { nom: NOMS[0], base: 'BUREAU', droits: [] })).statut, 409);
  ok('rôle créé (droits dédoublonnés) ; droit inconnu, second administrateur et nom en double refusés');

  r = await appel('POST', '/gestion/personnel', tSup, { nom: 'Nouveau Com', telephone: TEL.nouveau, roleId: junior.id });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const nouveau = r.corps.data.id as string;
  const tNouveau = await session(TEL.nouveau);
  assert.equal((await appel('GET', '/gestion/menages', tNouveau)).statut, 200);
  assert.equal((await appel('GET', '/gestion/paiements', tNouveau)).statut, 403);
  ok('une personne reçoit le nouveau rôle : elle voit les abonnés, pas les paiements');

  r = await appel('PATCH', `/gestion/roles/${junior.id}`, tAdmin, { nom: NOMS[2], droits: ['abonnes.voir', 'paiements.voir'] });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal((await appel('GET', '/gestion/paiements', tNouveau)).statut, 200);
  ok('modifier un rôle change l’accès tout de suite, sans reconnexion');

  r = await appel('PATCH', `/gestion/roles/${junior.id}`, tAdmin, { base: 'RECOUVREMENT' });
  assert.equal((await prisma.personnel.findUniqueOrThrow({ where: { id: nouveau } })).poste, 'RECOUVREMENT');
  ok('changer la fonction de base d’un rôle change le poste de ceux qui l’ont');

  // --- règles de direction -------------------------------------------------------
  const sup = await roleCode('SUPERVISEUR');
  assert.equal((await appel('PATCH', `/gestion/personnel/${nouveau}`, tSup, { roleId: sup.id })).statut, 403);
  const admin = await roleCode('ADMIN');
  assert.equal((await appel('PATCH', `/gestion/roles/${admin.id}`, tAdmin, { droits: [] })).statut, 409);
  assert.equal((await appel('DELETE', `/gestion/roles/${admin.id}`, tAdmin)).statut, 409);
  ok('un superviseur ne donne pas un rôle de direction ; le rôle Administrateur ne se modifie ni ne se supprime');

  // Un rôle « caissier » aux droits que le superviseur n'a pas : il ne peut pas le donner.
  r = await appel('POST', '/gestion/roles', tAdmin, { nom: NOMS[1], base: 'BUREAU', droits: ['reglages.gerer'] });
  assert.equal(r.statut, 201);
  assert.equal((await appel('PATCH', `/gestion/personnel/${nouveau}`, tSup, { roleId: r.corps.data.id })).statut, 403);
  ok('on ne donne pas un rôle qui a plus de droits que le sien');
  assert.equal((await appel('DELETE', `/gestion/roles/${r.corps.data.id}`, tAdmin)).statut, 200);
  assert.equal((await appel('DELETE', `/gestion/roles/${junior.id}`, tAdmin)).statut, 409);
  ok('un rôle sans personne se supprime ; un rôle encore attribué non');

  // --- photo de profil --------------------------------------------------------
  const photo = 'https://res.cloudinary.com/demo/image/upload/v1/benime/personnel/a.jpg';
  assert.equal((await appel('PUT', '/gestion/moi/photo', tCom, { photo })).statut, 200);
  assert.equal((await appel('GET', '/gestion/moi', tCom)).corps.data.photo, photo);
  assert.equal((await appel('PUT', '/gestion/moi/photo', tCom, { photo: 'https://exemple.com/x.jpg' })).statut, 400);
  assert.equal((await appel('PATCH', `/gestion/personnel/${nouveau}`, tSup, { photo })).statut, 200);
  const liste = (await appel('GET', '/gestion/personnel', tSup)).corps.data as any[];
  assert.equal(liste.find((p) => p.id === nouveau).photo, photo);
  ok('photo de profil : chacun la sienne, le responsable pour son équipe ; seules les images Cloudinary sont acceptées');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
console.log('\nRôles : tout est bon.');
