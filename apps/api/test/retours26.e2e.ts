import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { amorcerNatures } from '../src/lib/natures.js';

/**
 * Retours du 26 décembre : « Évacuer » (poids, triés/en vrac, photos), équipes (véhicule du parc,
 * suppression), personnel (suppression, droit), fournitures en dollars, vidéo des réalisations.
 */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, jeton: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: { authorization: `Bearer ${jeton}` } });
  return { statut: r.statusCode, corps: (r.body ? r.json() : null) as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = { admin: '+243819600001', sup: '+243819600002', ebo: '+243819600003', ebo2: '+243819600004', ebo3: '+243819600005', menage: '+243819600011' };
const tels = Object.values(TEL);
const PHOTO = 'https://res.cloudinary.com/demo/image/upload/v1/benime/passages/avant.jpg';
const VIDEO = 'https://res.cloudinary.com/demo/video/upload/v1/benime/realisations/chantier.mp4';

const nettoyer = async () => {
  const menages = { telephone: TEL.menage };
  await prisma.paiement.deleteMany({ where: { menage: menages } });
  await prisma.vente.deleteMany({ where: { menage: menages } });
  await prisma.passage.deleteMany({ where: { OR: [{ menage: menages }, { equipe: { nom: { startsWith: 'TEST R26' } } }] } });
  await prisma.menage.deleteMany({ where: menages });
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.activite.deleteMany({ where: { auteur: { telephone: { in: tels } } } });
  await prisma.personnel.deleteMany({ where: { OR: [{ telephone: { in: tels } }, { nom: { startsWith: 'Test R26' } }] } });
  await prisma.equipe.deleteMany({ where: { nom: { startsWith: 'TEST R26' } } });
  await prisma.vehiculeParc.deleteMany({ where: { nom: { startsWith: 'TEST R26' } } });
  await prisma.typeEquipement.deleteMany({ where: { nom: { startsWith: 'TEST R26' } } });
  await prisma.realisation.deleteMany({ where: { lieu: { startsWith: 'TEST R26' } } });
};
await nettoyer();
await amorcerNatures();
await prisma.devise.upsert({ where: { code: 'USD' }, update: { active: true }, create: { code: 'USD', nom: 'Dollar américain', symbole: '$', taux: 2800, decimales: 2, active: true } });
const usd = await prisma.devise.findUniqueOrThrow({ where: { code: 'USD' } });

const commune = await prisma.commune.findUniqueOrThrow({ where: { slug: 'lingwala' } });
await prisma.personnel.create({ data: { nom: 'Test R26 Admin', telephone: TEL.admin, poste: 'ADMIN' } });
await prisma.personnel.create({ data: { nom: 'Test R26 Sup', telephone: TEL.sup, poste: 'SUPERVISEUR' } });
const menage = await prisma.menage.create({
  data: { code: 'TRS-001', nom: 'Test R26 Abonné', telephone: TEL.menage, communeId: commune.id, avenue: 'Av. Test', parcelle: '1', formule: 'PAR_PASSAGE', statut: 'ACTIF', credit: 20_000 },
});
const jour = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);

async function session(telephone: string) {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, espace: 'PERSONNEL' } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}

try {
  const tAdmin = await session(TEL.admin);
  const tSup = await session(TEL.sup);

  // --- équipes : véhicule précis du parc -------------------------------------------------------------
  const camion = await prisma.vehiculeParc.create({ data: { nom: 'TEST R26 Camion C-07', plaque: 'TEST-R26-1', type: 'CAMION' } });
  let r = await appel('GET', '/gestion/equipes/vehicules', tSup);
  assert.ok(r.corps.data.some((v: any) => v.id === camion.id));
  r = await appel('POST', '/gestion/equipes', tSup, { nom: 'TEST R26 Équipe A', vehicule: 'TRICYCLE', vehiculeParcId: camion.id, jours: [1, 2, 3, 4, 5, 6, 7], communeSlug: 'lingwala' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const equipeA = r.corps.data.id as string;
  let eq = (await appel('GET', '/gestion/equipes', tSup)).corps.data.find((e: any) => e.id === equipeA);
  assert.equal(eq.vehicule, 'CAMION', 'l’équipe prend le type du véhicule choisi');
  assert.equal(eq.vehiculeParc.nom, 'TEST R26 Camion C-07');
  assert.equal((await appel('PATCH', `/gestion/equipes/${equipeA}`, tSup, { vehiculeParcId: 'inconnu' })).statut, 404);
  ok('équipe : véhicule précis du parc (tricycle ou camion)');

  // --- évacuer : poids, triés / en vrac, photos ---------------------------------------------------------
  await prisma.personnel.create({ data: { nom: 'Test R26 Éboueur', telephone: TEL.ebo, poste: 'EBOUEUR', equipeId: equipeA } });
  const tEbo = await session(TEL.ebo);
  const natures = (await appel('GET', '/gestion/natures', tSup)).corps.data as Array<{ id: string; nomFr: string }>;
  const plastiques = natures.find((n) => n.nomFr === 'Plastiques')!;
  const p1 = await prisma.passage.create({ data: { menageId: menage.id, equipeId: equipeA, date: new Date(`${jour}T00:00:00.000Z`) } });
  const p2 = await prisma.passage.create({ data: { menageId: menage.id, equipeId: equipeA, date: new Date(`${jour}T00:00:00.000Z`) } });
  r = await appel('POST', `/terrain/passages/${p1.id}/marquer`, tEbo, { resultat: 'COLLECTE', nbSacs: 4, natures: [plastiques.id], poidsKg: 32.46, tri: 'TRIES', photoAvant: PHOTO, photoApres: PHOTO });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  let p = await prisma.passage.findUniqueOrThrow({ where: { id: p1.id } });
  assert.deepEqual([p.poidsKg, p.tri, p.photoAvant, p.photoApres], [32.5, 'TRIES', PHOTO, PHOTO]);
  assert.equal((await appel('POST', `/terrain/passages/${p1.id}/marquer`, tEbo, { resultat: 'COLLECTE', nbSacs: 1, photoAvant: 'https://exemple.com/x.jpg' })).statut, 400, 'photos Cloudinary seulement');
  // Pas de collecte : ni poids, ni tri ; la photo (porte fermée) reste possible.
  r = await appel('POST', `/terrain/passages/${p1.id}/marquer`, tEbo, { resultat: 'PERSONNE_SUR_PLACE', poidsKg: 10, tri: 'EN_VRAC', photoAvant: PHOTO });
  p = await prisma.passage.findUniqueOrThrow({ where: { id: p1.id } });
  assert.deepEqual([p.poidsKg, p.tri, p.nbSacs, p.photoAvant], [null, null, null, PHOTO]);
  const sig = await appel('POST', '/terrain/photos/signature', tEbo, {});
  assert.ok([200, 503].includes(sig.statut));
  // Au bureau : « Évacuer » avec les mêmes informations, sans sacs obligatoires.
  r = await appel('POST', `/gestion/passages/${p2.id}/marquer`, tSup, { resultat: 'COLLECTE', poidsKg: 12, tri: 'EN_VRAC', natures: [plastiques.id], photoApres: PHOTO });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  r = await appel('GET', `/gestion/tournees/${jour}/${equipeA}`, tSup);
  const ligne = r.corps.data.passages.find((x: any) => x.id === p2.id);
  assert.deepEqual([ligne.poidsKg, ligne.tri, ligne.photoApres], [12, 'EN_VRAC', PHOTO]);
  const rap = (await appel('GET', `/gestion/rapport?mois=${jour.slice(0, 7)}`, tAdmin)).corps.data;
  assert.ok(rap.dechets.poidsKg >= 12 && rap.dechets.enVrac >= 1);
  ok('évacuer (terrain et bureau) : poids, triés ou en vrac, natures, photos avant / après ; dans le rapport');

  // --- supprimer une équipe --------------------------------------------------------------------------------
  // Avec un historique : archivée, abonnés et membres détachés, passages à venir retirés.
  await prisma.menage.update({ where: { id: menage.id }, data: { equipeId: equipeA } });
  const avenir = await prisma.passage.create({ data: { menageId: menage.id, equipeId: equipeA, date: new Date(Date.now() + 5 * 86_400_000) } });
  r = await appel('DELETE', `/gestion/equipes/${equipeA}`, tSup);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual([r.corps.data.archivee, r.corps.data.abonnes, r.corps.data.membres], [true, 1, 1]);
  assert.equal((await prisma.menage.findUniqueOrThrow({ where: { id: menage.id } })).equipeId, null);
  assert.equal(await prisma.passage.count({ where: { id: avenir.id } }), 0);
  assert.equal(await prisma.passage.count({ where: { id: { in: [p1.id, p2.id] } } }), 2, 'l’historique reste');
  assert.ok(!(await appel('GET', '/gestion/equipes', tSup)).corps.data.some((e: any) => e.id === equipeA), 'cachée des listes');
  // Sans historique : effacée.
  r = await appel('POST', '/gestion/equipes', tSup, { nom: 'TEST R26 Équipe B', vehicule: 'TRICYCLE', jours: [1] });
  r = await appel('DELETE', `/gestion/equipes/${r.corps.data.id}`, tSup);
  assert.equal(r.corps.data.archivee, false);
  ok('supprimer une équipe : effacée sans historique, archivée sinon (abonnés et membres à réattribuer)');

  // --- supprimer une personne ------------------------------------------------------------------------------
  assert.equal((await appel('DELETE', `/gestion/personnel/${(await prisma.personnel.findUniqueOrThrow({ where: { telephone: TEL.ebo } })).id}`, tSup)).statut, 403, 'superviseur sans le droit');
  // Une personne sans historique : effacée.
  const neuf = await prisma.personnel.create({ data: { nom: 'Test R26 Neuf', telephone: TEL.ebo2, poste: 'EBOUEUR' } });
  r = await appel('DELETE', `/gestion/personnel/${neuf.id}`, tAdmin);
  assert.deepEqual([r.statut, r.corps.data.archive], [200, false]);
  assert.equal(await prisma.personnel.count({ where: { id: neuf.id } }), 0);
  // L'éboueur a noté des passages : retiré de partout, numéro libéré, nom gardé sur l'historique.
  const ebo = await prisma.personnel.findUniqueOrThrow({ where: { telephone: TEL.ebo } });
  r = await appel('DELETE', `/gestion/personnel/${ebo.id}`, tAdmin);
  assert.deepEqual([r.statut, r.corps.data.archive], [200, true]);
  const archive = await prisma.personnel.findUniqueOrThrow({ where: { id: ebo.id } });
  assert.ok(archive.supprimeLe && !archive.actif && archive.telephone.startsWith('supprime-'));
  assert.ok(!(await appel('GET', '/gestion/personnel', tAdmin)).corps.data.some((x: any) => x.id === ebo.id));
  {
    const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone: TEL.ebo } });
    const v = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone: TEL.ebo, code: c.json().data?.codeDeTest ?? '000000', espace: 'PERSONNEL' } });
    assert.notEqual(v.statusCode, 200, 'plus de connexion possible');
  }
  assert.equal((await appel('DELETE', `/gestion/personnel/${(await prisma.personnel.findUniqueOrThrow({ where: { telephone: TEL.admin } })).id}`, tAdmin)).statut, 409, 'pas soi-même');
  // Le droit se donne à un rôle.
  const role = await prisma.role.create({ data: { nom: 'TEST R26 RH', base: 'BUREAU', droits: ['personnel.voir', 'personnel.supprimer'] } });
  await prisma.personnel.create({ data: { nom: 'Test R26 RH', telephone: TEL.ebo3, poste: 'BUREAU', roleId: role.id } });
  const tRh = await session(TEL.ebo3);
  const cible = await prisma.personnel.create({ data: { nom: 'Test R26 Cible', telephone: '+243819600006', poste: 'EBOUEUR' } });
  assert.equal((await appel('DELETE', `/gestion/personnel/${cible.id}`, tRh)).statut, 200);
  await prisma.personnel.deleteMany({ where: { roleId: role.id } });
  await prisma.role.delete({ where: { id: role.id } });
  ok('supprimer une personne : droit « personnel.supprimer », effacée ou retirée avec son historique');

  // --- fournitures en dollars ----------------------------------------------------------------------------
  r = await appel('POST', '/gestion/equipements/types', tAdmin, { nom: 'TEST R26 Bac poubelle', categorie: 'FOURNITURE', quantiteTotale: 10, prix: 12.5, prixDevise: 'USD' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const bac = r.corps.data.types.find((t: any) => t.nom === 'TEST R26 Bac poubelle');
  assert.deepEqual([bac.prix, bac.prixDevise], [12.5, 'USD']);
  assert.equal((await appel('POST', '/gestion/equipements/types', tAdmin, { nom: 'TEST R26 Autre', categorie: 'FOURNITURE', quantiteTotale: 1, prix: 1, prixDevise: 'XYZ' })).statut, 400);
  // Payé sur place en dollars : 2 × 12,50 = 25 USD, compté en francs au taux du jour.
  r = await appel('POST', '/gestion/equipements/ventes', tAdmin, { typeId: bac.id, menageCode: 'TRS-001', quantite: 2, reglement: 'ESPECES', devise: 'USD' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const vente = r.corps.data.ventes.find((v: any) => v.menage.code === 'TRS-001');
  assert.deepEqual([vente.prixUnitaire, vente.prixDevise, vente.montant], [12.5, 'USD', Math.round(25 * usd.taux)]);
  assert.deepEqual([vente.paiement.montantDevise, vente.paiement.deviseCode], [25, 'USD']);
  // Sur le crédit (en francs).
  const avant = (await prisma.menage.findUniqueOrThrow({ where: { id: menage.id } })).credit;
  await prisma.menage.update({ where: { id: menage.id }, data: { credit: 100_000 } });
  r = await appel('POST', '/gestion/equipements/ventes', tAdmin, { typeId: bac.id, menageCode: 'TRS-001', quantite: 1, reglement: 'CREDIT' });
  assert.equal(r.statut, 201);
  assert.equal((await prisma.menage.findUniqueOrThrow({ where: { id: menage.id } })).credit, 100_000 - Math.round(12.5 * usd.taux));
  void avant;
  ok('fournitures : prix en CDF ou USD, vente comptée en francs au taux du jour');

  // --- vidéo des réalisations ------------------------------------------------------------------------------
  r = await appel('POST', '/gestion/realisations', tAdmin, { lieu: 'TEST R26 Avenue', date: `${jour}T12:00:00.000Z`, photoAvant: PHOTO, photoApres: PHOTO, video: VIDEO, publiee: true });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const publiques = (await app.inject({ method: 'GET', url: '/realisations' })).json().data;
  assert.equal(publiques.find((x: any) => x.lieu === 'TEST R26 Avenue').video, VIDEO);
  assert.equal((await appel('POST', '/gestion/realisations', tAdmin, { lieu: 'TEST R26 Mauvaise', date: `${jour}T12:00:00.000Z`, video: PHOTO })).statut, 400, 'une image n’est pas une vidéo');
  ok('réalisations : courte vidéo facultative, montrée sur le site');

  // --- résilier depuis la modale Abonnement (même route) ----------------------------------------------
  r = await appel('PATCH', `/gestion/menages/${menage.id}`, tAdmin, { statut: 'RESILIE' });
  assert.equal(r.statut, 200);
  assert.equal((await prisma.menage.findUniqueOrThrow({ where: { id: menage.id } })).statut, 'RESILIE');
  ok('résilier l’abonnement');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
console.log('\nRetours du 26 décembre : tout est bon.');
