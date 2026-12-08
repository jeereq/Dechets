import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { assurerRoles } from '../src/lib/roles.js';

/** « Se connecter en tant que » : aperçu d'un rôle, une personne, un abonné ; réservé à l'administrateur. */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PUT', url: string, jeton: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: { authorization: `Bearer ${jeton}` } });
  return { statut: r.statusCode, corps: r.json() as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = { admin: '+243819000091', sup: '+243819000092', chauf: '+243819000093', abonne: '+243819000094' };
const nettoyer = async () => {
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.menage.deleteMany({ where: { telephone: TEL.abonne } });
};
await nettoyer();
await assurerRoles();
const roleCode = async (code: string) => prisma.role.findUniqueOrThrow({ where: { code } });
const admin = await prisma.personnel.create({ data: { nom: 'Test Admin Incarne', telephone: TEL.admin, poste: 'ADMIN', roleId: (await roleCode('ADMIN')).id } });
const sup = await prisma.personnel.create({ data: { nom: 'Test Sup Incarne', telephone: TEL.sup, poste: 'SUPERVISEUR', roleId: (await roleCode('SUPERVISEUR')).id } });
const chauffeur = await prisma.personnel.create({ data: { nom: 'Test Chauffeur Incarne', telephone: TEL.chauf, poste: 'CHAUFFEUR', roleId: (await roleCode('CHAUFFEUR')).id } });
const commune = await prisma.commune.findUniqueOrThrow({ where: { slug: 'lingwala' } });
const menage = await prisma.menage.create({
  data: { code: 'MN-T091', nom: 'Test Abonné Incarné', telephone: TEL.abonne, communeId: commune.id, avenue: 'Av. Test', parcelle: '1', statut: 'ACTIF' },
});

async function session(telephone: string) {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, espace: 'PERSONNEL' } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}

try {
  const tAdmin = await session(TEL.admin);
  const tSup = await session(TEL.sup);

  // --- la liste ----------------------------------------------------------------
  let r = await appel('GET', '/gestion/incarner', tAdmin);
  assert.equal(r.statut, 200);
  const roles = r.corps.data as Array<{ id: string; nom: string; base: string; espace: string; membres: Array<{ id: string }> }>;
  assert.ok(!roles.some((x) => x.base === 'ADMIN'));
  const rChauf = roles.find((x) => x.base === 'CHAUFFEUR')!;
  assert.equal(rChauf.espace, 'terrain');
  assert.ok(rChauf.membres.some((m) => m.id === chauffeur.id));
  assert.equal(roles.find((x) => x.base === 'SUPERVISEUR')!.espace, 'gestion');
  ok('la liste des rôles et de leurs membres, sans l’administrateur ; chaque rôle dit son espace');

  for (const corps of [{ roleId: rChauf.id }, { personnelId: chauffeur.id }, { menageId: menage.id }]) {
    assert.equal((await appel('POST', '/gestion/incarner', tSup, corps)).statut, 403);
  }
  assert.equal((await appel('GET', '/gestion/incarner', tSup)).statut, 403);
  ok('un superviseur ne peut pas se connecter en tant qu’un autre');

  // --- aperçu d'un rôle ---------------------------------------------------------
  const rCom = roles.find((x) => x.nom === 'Agent commercial')!;
  r = await appel('POST', '/gestion/incarner', tAdmin, { roleId: rCom.id });
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.espace, 'gestion');
  const tApercu = r.corps.data.jeton as string;
  r = await appel('GET', '/gestion/moi', tApercu);
  assert.equal(r.corps.data.id, admin.id);
  assert.equal(r.corps.data.poste, 'BUREAU');
  assert.deepEqual([...r.corps.data.droits].sort(), [...(await roleCode('COMMERCIAL')).droits].sort());
  assert.deepEqual(r.corps.data.incarnation, { par: 'Test Admin Incarne', apercuRole: 'Agent commercial' });
  assert.equal((await appel('GET', '/gestion/menages', tApercu)).statut, 200);
  assert.equal((await appel('GET', '/gestion/personnel', tApercu)).statut, 403);
  assert.equal((await appel('GET', '/gestion/incarner', tApercu)).statut, 403);
  ok('aperçu du rôle « Agent commercial » : ses droits et rien de plus, pas de nouvel « en tant que »');

  r = await appel('POST', '/gestion/incarner', tAdmin, { roleId: rChauf.id });
  const tApercuChauf = r.corps.data.jeton as string;
  assert.equal((await appel('GET', '/terrain/moi', tApercuChauf)).statut, 200);
  ok('aperçu du rôle chauffeur : l’application de terrain s’ouvre');

  // --- une personne ---------------------------------------------------------------
  r = await appel('POST', '/gestion/incarner', tAdmin, { personnelId: chauffeur.id });
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.espace, 'terrain');
  const tChauf = r.corps.data.jeton as string;
  r = await appel('GET', '/terrain/moi', tChauf);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.id, chauffeur.id);
  assert.equal(r.corps.data.incarnation.par, 'Test Admin Incarne');
  assert.equal((await appel('PUT', '/auth/mot-de-passe', tChauf, { motDePasse: 'Nouveau-mdp-2026' })).statut, 403);
  ok('en tant que chauffeur : son application de terrain ; son mot de passe ne peut pas être changé');

  r = await appel('POST', '/gestion/incarner', tAdmin, { personnelId: admin.id });
  assert.equal(r.statut, 400);
  ok('pas de connexion en tant qu’un administrateur');

  // --- un abonné ----------------------------------------------------------------
  r = await appel('POST', '/gestion/incarner', tAdmin, { menageId: menage.id });
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.espace, 'abonne');
  const tAbonne = r.corps.data.jeton as string;
  r = await appel('GET', '/moi', tAbonne);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.type, 'MENAGE');
  assert.equal(r.corps.data.menage.code, 'MN-T091');
  assert.equal(r.corps.data.incarnation.par, 'Test Admin Incarne');
  ok('en tant qu’abonné : son espace, avec le bandeau');

  // --- l'administrateur perd ses droits : les sessions « en tant que » s'arrêtent ------
  await prisma.personnel.update({ where: { id: admin.id }, data: { actif: false } });
  assert.equal((await appel('GET', '/moi', tAbonne)).statut, 401);
  assert.equal((await appel('GET', '/terrain/moi', tChauf)).statut, 401);
  assert.equal((await appel('GET', '/gestion/moi', tApercu)).statut, 401);
  ok('administrateur désactivé : toutes ses connexions « en tant que » s’arrêtent');
  void sup;

  console.log('\n« En tant que » : tout est bon.');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
