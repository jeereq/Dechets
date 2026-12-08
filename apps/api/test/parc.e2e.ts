import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';

/** Parc de vehicules, planning du jour, publication et « Ma journee ». Les donnees de test sont supprimees a la fin. */
const app = await construireApp();
type M = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
const appel = async (method: M, url: string, payload?: unknown, jeton?: string) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const ajouter = (jours: number) => new Date(Date.now() + 3600 * 1000 + jours * 86400000).toISOString().slice(0, 10);
const AUJ = ajouter(0), J1 = ajouter(1), J2 = ajouter(2), HIER = ajouter(-1);
const J3 = ajouter(3), J4 = ajouter(4), J5 = ajouter(5);

const TEL = { sup: '+243819000021', chauf: '+243819000022', chauf2: '+243819000023', ebou: '+243819000024', ebou2: '+243819000025' };
const tels = Object.values(TEL);
const nettoyer = async () => {
  await prisma.affectation.deleteMany({ where: { equipe: { nom: { startsWith: 'TEST ' } } } });
  await prisma.vehiculeParc.deleteMany({ where: { nom: { startsWith: 'TEST ' } } });
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.equipe.deleteMany({ where: { nom: { startsWith: 'TEST ' } } });
};
await nettoyer();

const eqA = await prisma.equipe.create({ data: { nom: 'TEST A', vehicule: 'TRICYCLE', jours: [1, 2, 3, 4, 5, 6, 7] } });
const eqB = await prisma.equipe.create({ data: { nom: 'TEST B', vehicule: 'CAMION', jours: [1, 2, 3, 4, 5, 6, 7] } });
const mk = (nom: string, telephone: string, poste: any) => prisma.personnel.create({ data: { nom, telephone, poste } });
const sup = await mk('Test Sup', TEL.sup, 'SUPERVISEUR');
const chauf = await mk('Test Chauffeur', TEL.chauf, 'CHAUFFEUR');
const chauf2 = await mk('Test Chauffeur 2', TEL.chauf2, 'CHAUFFEUR');
const ebou = await mk('Test Eboueur', TEL.ebou, 'EBOUEUR');
const ebou2 = await mk('Test Eboueur 2', TEL.ebou2, 'EBOUEUR');

async function session(telephone: string) {
  await prisma.codeConnexion.deleteMany({ where: { telephone } });
  const c = await appel('POST', '/auth/code', { telephone });
  const r = await appel('POST', '/auth/verifier', { telephone, code: c.corps.data.codeDeTest, espace: 'PERSONNEL' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps.data.jeton as string;
}

try {
  const tSup = await session(TEL.sup);
  const tChauf = await session(TEL.chauf);

  // --- parc ----------------------------------------------------------------
  const v = (nom: string, extra: object = {}) => ({ nom, type: 'TRICYCLE', statut: 'DISPONIBLE', ...extra });
  let r = await appel('POST', '/gestion/vehicules', v('TEST T-01', { plaque: 'abc 123' }), tChauf);
  assert.equal(r.statut, 403);
  ok('un chauffeur ne gère pas le parc');
  r = await appel('POST', '/gestion/vehicules', v('TEST T-01', { plaque: 'abc 123', capaciteTonnes: 0.5 }), tSup);
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const t1 = r.corps.data.id as string;
  r = await appel('GET', `/gestion/vehicules/${t1}`, undefined, tSup);
  assert.equal(r.statut, 200);
  assert.deepEqual(Object.keys(r.corps.data).sort(), ['entretiens', 'incidents', 'pleins', 'sorties']);
  assert.equal((await appel('GET', '/gestion/vehicules/inconnu', undefined, tSup)).statut, 404);
  r = await appel('POST', '/gestion/vehicules', v('TEST T-02'), tSup);
  const t2 = r.corps.data.id as string;
  r = await appel('POST', '/gestion/vehicules', v('TEST PANNE', { statut: 'EN_PANNE' }), tSup);
  const tPanne = r.corps.data.id as string;
  r = await appel('POST', '/gestion/vehicules', v('TEST T-01'), tSup);
  assert.equal(r.statut, 409);
  r = await appel('GET', '/gestion/vehicules', undefined, tSup);
  assert.equal(r.corps.data.find((x: any) => x.id === t1).plaque, 'ABC 123');
  ok('véhicules créés (plaque en majuscules), doublon refusé');

  // --- planning ------------------------------------------------------------
  const corps = (o: object) => ({ vehiculeId: null, chauffeurId: null, superviseurId: null, eboueurIds: [], ...o });
  r = await appel('PUT', `/gestion/planning/${HIER}/${eqA.id}`, corps({ vehiculeId: t1 }), tSup);
  assert.equal(r.statut, 409);
  ok('un jour passé ne se modifie plus');

  r = await appel('PUT', `/gestion/planning/${J1}/${eqA.id}`, corps({ vehiculeId: t1, chauffeurId: chauf.id, superviseurId: sup.id }), tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  r = await appel('GET', `/gestion/planning?date=${J1}`, undefined, tSup);
  const a = r.corps.data.equipes.find((e: any) => e.id === eqA.id).affectation;
  assert.equal(a.vehicule.nom, 'TEST T-01');
  assert.deepEqual(a.alertes, ['Pas d’éboueur']);
  ok('équipe A planifiée ; alerte « pas d’éboueur »');

  r = await appel('PUT', `/gestion/planning/${J1}/${eqB.id}`, corps({ vehiculeId: t1 }), tSup);
  assert.equal(r.statut, 409);
  r = await appel('PUT', `/gestion/planning/${J1}/${eqB.id}`, corps({ chauffeurId: chauf.id }), tSup);
  assert.equal(r.statut, 409);
  r = await appel('PUT', `/gestion/planning/${J1}/${eqB.id}`, corps({ chauffeurId: ebou.id }), tSup);
  assert.equal(r.statut, 400);
  r = await appel('PUT', `/gestion/planning/${J1}/${eqB.id}`, corps({ vehiculeId: tPanne }), tSup);
  assert.equal(r.statut, 409);
  ok('refusés : véhicule déjà pris, personne déjà ailleurs, mauvais poste, véhicule en panne');

  r = await appel('PUT', `/gestion/planning/${J1}/${eqB.id}`, corps({ vehiculeId: t2, chauffeurId: chauf2.id, eboueurIds: [ebou.id, ebou2.id] }), tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  r = await appel('PUT', `/gestion/planning/${J1}/${eqA.id}`, corps({ vehiculeId: t1, chauffeurId: chauf.id, superviseurId: sup.id, eboueurIds: [ebou.id] }), tSup);
  assert.equal(r.statut, 409);
  ok('équipe B planifiée ; un éboueur ne peut pas être dans deux équipes le même jour');

  // --- copier --------------------------------------------------------------
  r = await appel('POST', `/gestion/planning/${J2}/copier`, { depuis: J1 }, tSup);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.copiees, 2);
  r = await appel('POST', `/gestion/planning/${J2}/copier`, { depuis: J1 }, tSup);
  assert.equal(r.corps.data.copiees, 0);
  assert.equal(r.corps.data.ignores.length, 2);
  ok('copie du planning ; recopier ne crée pas de doublon');

  // --- publication + ma journee ---------------------------------------------
  r = await appel('GET', '/terrain/ma-journee', undefined, tChauf);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.jours.find((j: any) => j.etiquette === 'demain').affectation, null);
  ok('avant publication, le chauffeur ne voit rien');

  r = await appel('POST', `/gestion/planning/${J1}/publier`, undefined, tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.data.envoyes, 5);
  r = await appel('POST', `/gestion/planning/${J1}/publier`, undefined, tSup);
  assert.equal(r.corps.data.envoyes, 0);
  ok('publication : 5 SMS, aucun renvoyé la deuxième fois');

  r = await appel('GET', '/terrain/ma-journee', undefined, tChauf);
  const demain = r.corps.data.jours.find((j: any) => j.etiquette === 'demain').affectation;
  assert.equal(demain.equipe.nom, 'TEST A');
  assert.equal(demain.role, 'CHAUFFEUR');
  assert.equal(demain.vehicule.nom, 'TEST T-01');
  assert.deepEqual(demain.collegues.map((c: any) => c.nom), ['Test Sup']);
  ok('le chauffeur voit son équipe, son véhicule et ses collègues');

  // la tournee suit l'affectation, pas l'equipe habituelle
  r = await appel('GET', `/terrain/tournee?date=${J1}`, undefined, tChauf);
  assert.equal(r.corps.data.equipe.id, eqA.id);
  ok('la tournée du chauffeur est celle de l’équipe où il est affecté');

  // modification apres publication : seules les personnes touchees sont a reprevenir
  r = await appel('PUT', `/gestion/planning/${J1}/${eqB.id}`, corps({ vehiculeId: null, chauffeurId: chauf2.id, eboueurIds: [ebou.id, ebou2.id] }), tSup);
  assert.equal(r.statut, 200);
  r = await appel('GET', `/gestion/planning?date=${J1}`, undefined, tSup);
  assert.equal(r.corps.data.equipes.find((e: any) => e.id === eqB.id).affectation.aPrevenir, 3);
  assert.equal(r.corps.data.equipes.find((e: any) => e.id === eqA.id).affectation.aPrevenir, 0);
  ok('changement après publication : l’équipe B est à reprévenir, pas l’équipe A');

  // --- tournées du jour et détail -------------------------------------------
  r = await appel('GET', `/gestion/tournees?date=${J1}`, undefined, tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const tA = r.corps.data.find((x: any) => x.equipe.id === eqA.id);
  assert.ok(tA && tA.planifiee && tA.publiee);
  assert.equal(tA.chauffeur, 'Test Chauffeur');
  assert.equal(tA.sortie, 'PAS_PARTIE');
  r = await appel('GET', `/gestion/tournees/${J1}/${eqA.id}`, undefined, tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.data.affectation.vehicule.id, t1);
  assert.deepEqual(r.corps.data.affectation.membres.map((m: any) => m.role), ['SUPERVISEUR', 'CHAUFFEUR']);
  assert.equal(typeof r.corps.data.bilan.total, 'number');
  assert.equal((await appel('GET', `/gestion/tournees/${J1}/inconnue`, undefined, tSup)).statut, 404);
  assert.equal((await appel('GET', `/gestion/tournees?date=${J1}`, undefined, tChauf)).statut, 403);
  ok('tournées du jour et détail d’une tournée : équipe, véhicule, équipe du jour dans l’ordre des rôles');

  // --- tableau du jour : toutes les équipes d'un coup -------------------------
  const ligne = (equipeId: string, x: object) => ({ equipeId, ...corps(x) });
  r = await appel('PUT', `/gestion/planning/${J3}`, { equipes: [ligne(eqA.id, { vehiculeId: t1, chauffeurId: chauf.id, eboueurIds: [ebou.id] }), ligne(eqB.id, { vehiculeId: t2, chauffeurId: chauf2.id, eboueurIds: [ebou2.id] })] }, tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.data.enregistrees, 2);
  r = await appel('PUT', `/gestion/planning/${J3}`, { equipes: [ligne(eqA.id, { vehiculeId: t2, chauffeurId: chauf2.id, eboueurIds: [ebou.id] }), ligne(eqB.id, { vehiculeId: t1, chauffeurId: chauf.id, eboueurIds: [ebou2.id] })] }, tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  r = await appel('GET', `/gestion/planning?date=${J3}`, undefined, tSup);
  assert.equal(r.corps.data.equipes.find((e: any) => e.id === eqA.id).affectation.vehicule.id, t2);
  ok('tableau du jour : deux équipes enregistrées d’un coup, et un échange de chauffeurs et de véhicules accepté');
  r = await appel('PUT', `/gestion/planning/${J3}`, { equipes: [ligne(eqA.id, { chauffeurId: chauf.id }), ligne(eqB.id, { chauffeurId: chauf.id })] }, tSup);
  assert.equal(r.statut, 409);
  r = await appel('PUT', `/gestion/planning/${J3}`, { equipes: [ligne(eqA.id, { vehiculeId: t1 }), ligne(eqB.id, { vehiculeId: t1 })] }, tSup);
  assert.equal(r.statut, 409);
  r = await appel('PUT', `/gestion/planning/${HIER}`, { equipes: [ligne(eqA.id, { vehiculeId: t1 })] }, tSup);
  assert.equal(r.statut, 409);
  ok('même personne ou même véhicule dans deux équipes refusé ; jour passé refusé');

  // --- appliquer à plusieurs jours ----------------------------------------
  r = await appel('POST', `/gestion/planning/${J3}/dupliquer`, { vers: [J4, J5] }, tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual(r.corps.data.jours.map((j: any) => [j.date, j.copiees]), [[J4, 2], [J5, 2]]);
  r = await appel('POST', `/gestion/planning/${J3}/dupliquer`, { vers: [J4] }, tSup);
  assert.equal(r.corps.data.jours[0].copiees, 0);
  assert.equal(r.corps.data.jours[0].ignores.length, 2);
  await appel('PUT', `/gestion/planning/${J3}`, { equipes: [ligne(eqA.id, { vehiculeId: t1, chauffeurId: chauf.id, eboueurIds: [] }), ligne(eqB.id, { vehiculeId: null, chauffeurId: null, eboueurIds: [] })] }, tSup);
  r = await appel('POST', `/gestion/planning/${J3}/dupliquer`, { vers: [J4], remplacer: true }, tSup);
  assert.equal(r.corps.data.jours[0].copiees, 1);
  r = await appel('GET', `/gestion/planning?date=${J4}`, undefined, tSup);
  assert.equal(r.corps.data.equipes.find((e: any) => e.id === eqA.id).affectation.vehicule.id, t1);
  assert.equal(r.corps.data.equipes.find((e: any) => e.id === eqB.id).affectation, null);
  ok('planning appliqué à deux autres jours ; sans « remplacer » les équipes déjà planifiées sont gardées, avec, le jour devient une copie exacte');
  r = await appel('POST', `/gestion/planning/${J3}/dupliquer`, { vers: [HIER] }, tSup);
  assert.equal(r.statut, 409);
  ok('on n’applique pas un planning à un jour passé');

  // --- suppression ---------------------------------------------------------
  r = await appel('DELETE', `/gestion/vehicules/${t1}`, undefined, tSup);
  assert.equal(r.statut, 409);
  r = await appel('DELETE', `/gestion/vehicules/${tPanne}`, undefined, tSup);
  assert.equal(r.statut, 200);
  ok('véhicule avec historique non supprimable ; véhicule jamais utilisé supprimé');

  r = await appel('GET', '/gestion/tableau', undefined, tSup);
  assert.equal(typeof r.corps.data.equipesIncompletes, 'number');
  assert.equal(typeof r.corps.data.vehiculesEnPanne, 'number');
  ok('le tableau de bord compte équipes incomplètes et véhicules indisponibles');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
console.log('\nParc et planning : tout est bon.');
