import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';

/** Entretien preventif, achats de carburant et rapport du parc. Les donnees de test sont supprimees a la fin. */
const app = await construireApp();
type M = 'GET' | 'POST' | 'PATCH' | 'DELETE';
const appel = async (method: M, url: string, payload?: unknown, jeton?: string) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const AUJ = new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 10);
const decale = (n: number) => new Date(Date.parse(`${AUJ}T00:00:00.000Z`) + n * 86400000).toISOString().slice(0, 10);
const jour = new Date(`${AUJ}T00:00:00.000Z`);
const TEL = { sup: '+243819000041', chauf: '+243819000042' };
const tels = Object.values(TEL);
const nettoyer = async () => {
  await prisma.incident.deleteMany({ where: { signalePar: { telephone: { in: tels } } } });
  await prisma.affectation.deleteMany({ where: { equipe: { nom: { startsWith: 'TEST ' } } } });
  await prisma.vehiculeParc.deleteMany({ where: { nom: { startsWith: 'TEST ' } } }); // les entretiens et achats suivent
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.equipe.deleteMany({ where: { nom: { startsWith: 'TEST ' } } });
};
await nettoyer();

const sup = await prisma.personnel.create({ data: { nom: 'Test Sup', telephone: TEL.sup, poste: 'SUPERVISEUR' } });
await prisma.personnel.create({ data: { nom: 'Test Chauffeur', telephone: TEL.chauf, poste: 'CHAUFFEUR' } });
const veh = await prisma.vehiculeParc.create({ data: { nom: 'TEST E-01', type: 'TRICYCLE', kilometrage: 5000 } });
const autre = await prisma.vehiculeParc.create({ data: { nom: 'TEST E-02', type: 'CAMION', kilometrage: 100 } });

async function session(telephone: string) {
  await prisma.codeConnexion.deleteMany({ where: { telephone } });
  const c = await appel('POST', '/auth/code', { telephone });
  const r = await appel('POST', '/auth/verifier', { telephone, code: c.corps.data.codeDeTest, espace: 'PERSONNEL' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps.data.jeton as string;
}
const echeancesDe = async (t: string, nom: string) => {
  const r = await appel('GET', '/gestion/entretiens', undefined, t);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return (r.corps.data.echeances as any[]).filter((e) => e.vehicule === nom);
};

try {
  const tSup = await session(TEL.sup);
  const tChauf = await session(TEL.chauf);

  let r = await appel('GET', '/gestion/entretiens', undefined, tChauf);
  assert.equal(r.statut, 403);
  r = await appel('GET', '/gestion/rapport-parc', undefined, tChauf);
  assert.equal(r.statut, 403);
  ok('le terrain n’a pas accès aux entretiens ni aux coûts');

  // --- echeances au kilometrage --------------------------------------------
  const base = { vehiculeId: veh.id, type: 'VIDANGE', faitLe: AUJ, kilometrage: 5000, cout: 50_000 };
  r = await appel('POST', '/gestion/entretiens', { ...base, prochainKm: 5200 }, tSup);
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  let e = await echeancesDe(tSup, 'TEST E-01');
  assert.deepEqual(e.map((x) => [x.type, x.niveau]), [['VIDANGE', 'bientot']]);
  assert.match(e[0].detail, /encore 200 km/);
  ok('vidange à 5 200 km : « bientôt » à 200 km du but');

  r = await appel('POST', '/gestion/carburant', { vehiculeId: veh.id, faitLe: AUJ, litres: 20, cout: 56_000, kilometrage: 5300 }, tSup);
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  e = await echeancesDe(tSup, 'TEST E-01');
  assert.equal(e[0].niveau, 'echu');
  assert.match(e[0].detail, /dépassée de 100 km/);
  ok('le plein relève le compteur à 5 300 km : la vidange est en retard de 100 km');

  r = await appel('POST', '/gestion/entretiens', { vehiculeId: veh.id, type: 'PNEUS', faitLe: AUJ, kilometrage: 4000, cout: 0 }, tSup);
  assert.equal(r.statut, 201);
  assert.equal((await prisma.vehiculeParc.findUnique({ where: { id: veh.id } }))!.kilometrage, 5300);
  ok('un relevé plus ancien ne fait jamais reculer le compteur');

  // Une nouvelle vidange remplace l'ancienne echeance.
  r = await appel('POST', '/gestion/entretiens', { ...base, kilometrage: 5300, prochainKm: 8000, cout: 60_000 }, tSup);
  assert.equal(r.statut, 201);
  assert.equal((await echeancesDe(tSup, 'TEST E-01')).length, 0);
  ok('une nouvelle vidange remplace l’échéance précédente');

  // --- echeances a la date -------------------------------------------------
  r = await appel('POST', '/gestion/entretiens', { vehiculeId: autre.id, type: 'FREINS', faitLe: decale(-30), cout: 10_000, prochaineDate: decale(-10) }, tSup);
  assert.equal(r.statut, 201);
  r = await appel('POST', '/gestion/entretiens', { vehiculeId: autre.id, type: 'REVISION', faitLe: AUJ, prochaineDate: decale(5) }, tSup);
  assert.equal(r.statut, 201);
  await prisma.vehiculeParc.update({ where: { id: autre.id }, data: { assuranceLe: new Date(`${decale(-1)}T00:00:00.000Z`) } });
  e = await echeancesDe(tSup, 'TEST E-02');
  const cle = (x: any) => `${x.source}/${x.type ?? '-'}/${x.niveau}`;
  assert.deepEqual(e.map(cle).sort(), ['ASSURANCE/-/echu', 'ENTRETIEN/FREINS/echu', 'ENTRETIEN/REVISION/bientot']);
  assert.equal(e[0].niveau, 'echu'); // les retards passent en premier
  ok('échéances à la date : freins en retard, révision dans 5 jours, assurance expirée');

  await prisma.vehiculeParc.update({ where: { id: autre.id }, data: { statut: 'HORS_SERVICE' } });
  assert.equal((await echeancesDe(tSup, 'TEST E-02')).length, 0);
  await prisma.vehiculeParc.update({ where: { id: autre.id }, data: { statut: 'DISPONIBLE' } });
  ok('un véhicule hors service n’a plus d’échéances');

  const tab = await appel('GET', '/gestion/tableau', undefined, tSup);
  assert.ok(tab.corps.data.entretiensAPrevoir >= 3, 'le tableau de bord compte les échéances');
  ok('le tableau de bord compte les échéances');

  // --- validations -----------------------------------------------------------
  const invalides: Array<[string, any]> = [
    ['date future', { ...base, faitLe: decale(1) }],
    ['prochain km <= compteur', { ...base, prochainKm: 5000 }],
    ['prochaine date <= date', { ...base, prochaineDate: AUJ }],
    ['coût négatif', { ...base, cout: -5 }],
    ['sorte inconnue', { ...base, type: 'LAVAGE' }],
    ['véhicule inconnu', { ...base, vehiculeId: 'nexistepas' }],
  ];
  for (const [nom, corps] of invalides) {
    r = await appel('POST', '/gestion/entretiens', corps, tSup);
    assert.ok([400, 404].includes(r.statut), `${nom} : ${r.statut}`);
  }
  r = await appel('POST', '/gestion/carburant', { vehiculeId: veh.id, faitLe: AUJ, litres: 0, cout: 100 }, tSup);
  assert.equal(r.statut, 400);
  ok('entrées invalides refusées (date future, échéance avant l’entretien, coût négatif, 0 litre…)');

  // --- rapport du mois -----------------------------------------------------
  const equipe = await prisma.equipe.create({ data: { nom: 'TEST R', vehicule: 'TRICYCLE', jours: [1, 2, 3, 4, 5, 6, 7] } });
  const aff = await prisma.affectation.create({ data: { date: jour, equipeId: equipe.id, vehiculeId: veh.id } });
  await prisma.sortie.create({ data: { affectationId: aff.id, kmDepart: 5240, kmRetour: 5300, departLe: new Date(), retourLe: new Date() } });
  await prisma.incident.create({ data: { type: 'PANNE', description: 'test', vehiculeId: veh.id, signaleParId: sup.id } });

  r = await appel('GET', '/gestion/rapport-parc', undefined, tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.data.mois, AUJ.slice(0, 7));
  const ligne = r.corps.data.vehicules.find((v: any) => v.nom === 'TEST E-01');
  // entretiens du mois : 50 000 (vidange) + 0 (pneus) + 60 000 (vidange) ; carburant : 56 000
  assert.deepEqual(
    [ligne.jours, ligne.km, ligne.litres, ligne.coutCarburant, ligne.coutEntretien, ligne.total, ligne.incidents, ligne.interventions],
    [1, 60, 20, 56_000, 110_000, 166_000, 1, 3],
  );
  assert.equal(ligne.coutParKm, Math.round(166_000 / 60));
  assert.ok(r.corps.data.total.total >= 166_000);
  assert.ok(r.corps.data.devise.code);
  ok('rapport du mois : 60 km, 20 L, 56 000 de carburant, 110 000 d’entretien, coût au km');

  r = await appel('GET', `/gestion/rapport-parc?mois=${decale(-62).slice(0, 7)}`, undefined, tSup);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.vehicules.find((v: any) => v.nom === 'TEST E-01')?.total ?? 0, 0);
  r = await appel('GET', '/gestion/rapport-parc?mois=2026-13', undefined, tSup);
  assert.equal(r.statut, 400);
  ok('un mois sans activité reste à zéro ; un mois invalide est refusé');

  // --- modification --------------------------------------------------------
  {
    const l = await appel('GET', '/gestion/entretiens?taille=100', undefined, tSup);
    const e = l.corps.data.entretiens.find((x: any) => x.vehicule === 'TEST E-02' && x.type === 'FREINS');
    r = await appel('PATCH', `/gestion/entretiens/${e.id}`, { cout: 12_500, note: 'Plaquettes avant' }, tSup);
    assert.equal(r.statut, 200, JSON.stringify(r.corps));
    const apres = await prisma.entretien.findUniqueOrThrow({ where: { id: e.id } });
    assert.deepEqual([apres.cout, apres.note], [12_500, 'Plaquettes avant']);
    r = await appel('PATCH', `/gestion/entretiens/${e.id}`, { prochaineDate: decale(-40) }, tSup);
    assert.equal(r.statut, 400);
    const achats = await appel('GET', '/gestion/carburant?taille=100', undefined, tSup);
    const a = achats.corps.data.achats.find((x: any) => x.vehicule === 'TEST E-01');
    r = await appel('PATCH', `/gestion/carburant/${a.id}`, { litres: 22.5, cout: 63_000 }, tSup);
    assert.equal(r.statut, 200);
    const achat = await prisma.achatCarburant.findUniqueOrThrow({ where: { id: a.id } });
    assert.deepEqual([achat.litres, achat.cout], [22.5, 63_000]);
    r = await appel('PATCH', `/gestion/carburant/${a.id}`, { litres: 22.5, cout: 56_000 }, tSup);
    assert.equal(r.statut, 200);
    await prisma.achatCarburant.update({ where: { id: a.id }, data: { litres: 20 } });
    await prisma.entretien.update({ where: { id: e.id }, data: { cout: 10_000 } });
    ok('un entretien et un plein se modifient ; une échéance avant l’entretien est refusée');
  }

  // --- suppression -----------------------------------------------------------
  const liste = await appel('GET', '/gestion/entretiens?taille=100', undefined, tSup);
  const premier = liste.corps.data.entretiens.find((x: any) => x.vehicule === 'TEST E-01');
  r = await appel('DELETE', `/gestion/entretiens/${premier.id}`, undefined, tSup);
  assert.equal(r.statut, 200);
  r = await appel('DELETE', `/gestion/entretiens/${premier.id}`, undefined, tSup);
  assert.equal(r.statut, 404);
  const achats = await appel('GET', '/gestion/carburant?taille=100', undefined, tSup);
  assert.equal(achats.corps.data.achats.filter((a: any) => a.vehicule === 'TEST E-01').length, 1);
  r = await appel('DELETE', `/gestion/carburant/${achats.corps.data.achats.find((a: any) => a.vehicule === 'TEST E-01').id}`, undefined, tSup);
  assert.equal(r.statut, 200);
  ok('suppression d’un entretien et d’un achat ; une seconde suppression est refusée');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
console.log('\nEntretien et coûts : tout est bon.');
