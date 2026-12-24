import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';

/** Le tableau de bord ne donne a chaque poste que ce qui le concerne. Les donnees de test sont supprimees a la fin. */
const app = await construireApp();
const appel = async (url: string, jeton: string) => {
  const r = await app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${jeton}` } });
  return { statut: r.statusCode, corps: r.json() as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = { sup: '+243819000051', rec: '+243819000052', chauf: '+243819000053', admin: '+243819000054', coord: '+243819000055' };
const tels = Object.values(TEL);
const nettoyer = async () => {
  await prisma.incident.deleteMany({ where: { signalePar: { telephone: { in: tels } } } });
  await prisma.vehiculeParc.deleteMany({ where: { nom: { startsWith: 'TEST ' } } });
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.role.deleteMany({ where: { nom: 'TEST Coordonnateur' } });
};
await nettoyer();

const sup = await prisma.personnel.create({ data: { nom: 'Test Sup', telephone: TEL.sup, poste: 'SUPERVISEUR' } });
await prisma.personnel.create({ data: { nom: 'Test Recouvrement', telephone: TEL.rec, poste: 'RECOUVREMENT' } });
await prisma.personnel.create({ data: { nom: 'Test Chauffeur', telephone: TEL.chauf, poste: 'CHAUFFEUR' } });
await prisma.personnel.create({ data: { nom: 'Test Admin', telephone: TEL.admin, poste: 'ADMIN' } });
// Un rôle à qui la direction a ouvert les montants globaux.
const coord = await prisma.role.create({ data: { nom: 'TEST Coordonnateur', base: 'BUREAU', droits: ['paiements.voir', 'finances.voir'] } });
await prisma.personnel.create({ data: { nom: 'Test Coordonnateur', telephone: TEL.coord, poste: 'BUREAU', roleId: coord.id } });
// De quoi remplir les compteurs reserves aux chefs : un vehicule en panne, un incident ouvert, une assurance expiree.
const veh = await prisma.vehiculeParc.create({
  data: { nom: 'TEST T-01', type: 'TRICYCLE', statut: 'EN_PANNE', assuranceLe: new Date(Date.now() - 5 * 86400000) },
});
await prisma.incident.create({ data: { type: 'PANNE', description: 'test', vehiculeId: veh.id, signaleParId: sup.id } });

async function session(telephone: string) {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, espace: 'PERSONNEL' } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}

try {
  const chef = (await appel('/gestion/tableau', await session(TEL.sup))).corps.data;
  assert.ok(chef.vehiculesEnPanne >= 1 && chef.incidentsOuverts >= 1 && chef.entretiensAPrevoir >= 1);
  ok('le superviseur voit les pannes, les incidents et les échéances');

  const tRec = await session(TEL.rec);
  const r = await appel('/gestion/tableau', tRec);
  assert.equal(r.statut, 200);
  const rec = r.corps.data;
  const reserves = ['demandesARecevoir', 'demandesPlanifiees', 'passagesAValider', 'leadsEnAttente', 'contactsATraiter', 'comptesAValider', 'vehiculesEnPanne', 'incidentsOuverts', 'entretiensAPrevoir', 'equipesIncompletes'];
  for (const cle of reserves) assert.equal(rec[cle], 0, `${cle} doit rester à 0 pour le recouvrement`);
  assert.deepEqual(rec.dernieresDemandes, []);
  ok('l’agent de recouvrement ne reçoit aucune donnée de planning, de parc ni de demandes');

  assert.equal(typeof rec.menagesActifs, 'number');
  assert.equal(typeof rec.paiementsARapprocher, 'number');
  assert.ok(rec.devise.code);
  ok('…mais garde ses chiffres : abonnés, virements à rapprocher');

  // Montants globaux : la direction, et les rôles à qui elle les ouvre ; ni le terrain ni le superviseur par défaut.
  for (const d of [rec, chef]) assert.deepEqual([d.encaisseMois, d.creditTotal, d.serie], [null, null, null]);
  const admin = (await appel('/gestion/tableau', await session(TEL.admin))).corps.data;
  const tCoord = await session(TEL.coord);
  const co = (await appel('/gestion/tableau', tCoord)).corps.data;
  for (const d of [admin, co]) {
    assert.equal(typeof d.encaisseMois, 'number');
    assert.equal(typeof d.creditTotal, 'number');
    assert.equal(d.serie.length, 7);
  }
  assert.equal(co.encaisseMois, admin.encaisseMois);
  assert.equal((await appel('/gestion/paiements', tRec)).corps.data.somme, null);
  assert.equal(typeof (await appel('/gestion/paiements', tCoord)).corps.data.somme, 'number');
  ok('montants globaux (encaissé du mois, crédit total, 7 jours, totaux des paiements) : direction et rôle coché seulement');

  // Les listes de planning, de tournees et de demandes ne sont pas pour lui non plus ; ses abonnes et ses paiements, si.
  for (const url of ['/gestion/demandes', '/gestion/passages', '/gestion/equipes', '/gestion/vehicules', '/gestion/incidents']) {
    assert.equal((await appel(url, tRec)).statut, 403, `${url} doit être refusé au recouvrement`);
  }
  for (const url of ['/gestion/menages', '/gestion/paiements']) {
    assert.equal((await appel(url, tRec)).statut, 200, `${url} doit rester ouvert au recouvrement`);
  }
  ok('le recouvrement n’accède ni aux demandes, ni aux tournées, ni au parc ; il garde ses abonnés et ses paiements');

  assert.equal((await appel('/gestion/tableau', await session(TEL.chauf))).statut, 403);
  ok('un chauffeur n’a pas accès au tableau de bord');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
console.log('\nTableau de bord : tout est bon.');
