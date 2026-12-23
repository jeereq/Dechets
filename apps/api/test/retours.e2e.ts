import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { assurerRoles } from '../src/lib/roles.js';

/**
 * Retours de décembre : montants masqués, informations et suppression d'un abonné, abonnés ajoutés à
 * une évacuation, vente de fournitures, remise d'équipement à tout le personnel, journal pour la
 * direction, vidéo des actualités, jours d'évacuation dans le profil.
 */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, jeton?: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: (r.body ? r.json() : null) as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = {
  admin: '+243819200001',
  sup: '+243819200002',
  com: '+243819200003',
  ab1: '+243819200011',
  ab2: '+243819200012',
  ab3: '+243819200013',
  ab3b: '+243819200014',
};
const NOM_EQ = 'Test Retours Équipe';
const TYPES = ['Test Sachets', 'Test Polo'];
const VEHICULE = 'Test Retours Tricycle';
const nettoyer = async () => {
  await new Promise((fin) => setTimeout(fin, 400));
  const menages = { telephone: { in: Object.values(TEL) } };
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.identifiant.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.vente.deleteMany({ where: { menage: menages } });
  await prisma.paiement.deleteMany({ where: { menage: menages } });
  await prisma.passage.deleteMany({ where: { menage: menages } });
  await prisma.notification.deleteMany({ where: { menage: menages } });
  await prisma.menage.deleteMany({ where: menages });
  await prisma.dotation.deleteMany({ where: { type: { nom: { in: TYPES } } } });
  await prisma.typeEquipement.deleteMany({ where: { nom: { in: TYPES } } });
  await prisma.vehiculeParc.deleteMany({ where: { nom: { startsWith: VEHICULE } } });
  await prisma.activite.deleteMany({ where: { auteur: { telephone: { in: Object.values(TEL) } } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.equipe.deleteMany({ where: { nom: NOM_EQ } });
  await prisma.publication.deleteMany({ where: { titre: { startsWith: 'Test retours' } } });
};
await nettoyer();
await assurerRoles();

const role = async (code: string) => prisma.role.findUniqueOrThrow({ where: { code } });
const commune = await prisma.commune.findUniqueOrThrow({ where: { slug: 'lingwala' } });
await prisma.personnel.create({ data: { nom: 'Test Admin Retours', telephone: TEL.admin, poste: 'ADMIN', roleId: (await role('ADMIN')).id } });
await prisma.personnel.create({ data: { nom: 'Test Sup Retours', telephone: TEL.sup, poste: 'SUPERVISEUR', roleId: (await role('SUPERVISEUR')).id } });
const com = await prisma.personnel.create({ data: { nom: 'Test Com Retours', telephone: TEL.com, poste: 'BUREAU', roleId: (await role('COMMERCIAL')).id } });
const equipe = await prisma.equipe.create({ data: { nom: NOM_EQ, jours: [2, 5], communeId: commune.id } });
const base = { communeId: commune.id, avenue: 'Av. Test', statut: 'ACTIF' as const, formule: 'PAR_PASSAGE' as const };
const m1 = await prisma.menage.create({ data: { ...base, code: 'TR-0001', nom: 'Test Ménage Un', telephone: TEL.ab1, parcelle: '1', equipeId: equipe.id, prix: 2500, prixDevise: 'CDF', credit: 10000 } });
const m2 = await prisma.menage.create({ data: { ...base, code: 'TR-0002', nom: 'Test Ménage Deux', telephone: TEL.ab2, parcelle: '2', credit: 0 } });
const m3 = await prisma.menage.create({ data: { ...base, code: 'TR-0003', nom: 'Test Ménage Trois', telephone: TEL.ab3, parcelle: '3', formule: 'MENSUELLE', joursPassage: [] , equipeId: equipe.id } });

async function session(telephone: string, espace?: 'PERSONNEL') {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, ...(espace ? { espace } : {}) } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}

try {
  const tAdmin = await session(TEL.admin, 'PERSONNEL');
  const tSup = await session(TEL.sup, 'PERSONNEL');
  const tCom = await session(TEL.com, 'PERSONNEL');

  // --- montants des abonnés ------------------------------------------------------
  let r = await appel('GET', `/gestion/menages?q=${encodeURIComponent('Test Ménage Un')}`, tCom);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.elements[0].prix, null);
  assert.equal(r.corps.data.elements[0].credit, null);
  assert.equal((await appel('GET', `/gestion/menages/${m1.id}`, tCom)).corps.data.prix, null);
  r = await appel('GET', `/gestion/menages?q=${encodeURIComponent('Test Ménage Un')}`, tAdmin);
  assert.equal(r.corps.data.elements[0].prix, 2500);
  ok('montants : l’agent commercial ne voit ni prix ni crédit ; l’administrateur si');

  // --- informations et suppression d'un abonné ---------------------------------------
  r = await appel('PATCH', `/gestion/menages/${m3.id}`, tCom, { nom: 'Non' });
  assert.equal(r.statut, 403);
  await prisma.identifiant.create({ data: { telephone: TEL.ab3, motDePasse: 'empreinte-test' } });
  r = await appel('PATCH', `/gestion/menages/${m3.id}`, tSup, {
    nom: 'Test Ménage Trois Bis',
    telephone: '0819200014',
    communeSlug: 'gombe',
    avenue: 'Av. Nouvelle',
    parcelle: '33B',
    quartier: 'Centre',
    langue: 'EN',
    alerteWa: false,
  });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const m3b = await prisma.menage.findUniqueOrThrow({ where: { id: m3.id }, include: { commune: true } });
  assert.deepEqual([m3b.nom, m3b.telephone, m3b.commune.slug, m3b.avenue, m3b.parcelle, m3b.langue, m3b.alerteWa], ['Test Ménage Trois Bis', TEL.ab3b, 'gombe', 'Av. Nouvelle', '33B', 'EN', false]);
  assert.ok(await prisma.identifiant.findUnique({ where: { telephone: TEL.ab3b } }));
  assert.equal(await prisma.identifiant.findUnique({ where: { telephone: TEL.ab3 } }), null);
  assert.equal((await appel('PATCH', `/gestion/menages/${m3.id}`, tSup, { telephone: TEL.ab1 })).statut, 409);
  ok('informations d’un abonné modifiées (téléphone, commune, adresse, langue) ; le mot de passe suit le numéro');

  // --- profil de l'abonné : jours d'évacuation -----------------------------------------
  const tAb3 = await session(TEL.ab3b);
  r = await appel('GET', '/moi', tAb3);
  assert.deepEqual(r.corps.data.menage?.joursPassage ?? r.corps.data.joursPassage, [2, 5]);
  ok('profil abonné : sans jours propres, ceux de son équipe');

  // --- abonnés ajoutés à une évacuation ------------------------------------------------
  const jour = '2026-12-29';
  r = await appel('GET', `/gestion/tournees/${jour}/${equipe.id}/candidats`, tSup);
  assert.equal(r.statut, 200);
  const ids = (r.corps.data as any[]).map((c) => c.id);
  assert.ok(ids.includes(m1.id) && ids.includes(m2.id));
  r = await appel('GET', `/gestion/tournees/${jour}/${equipe.id}/candidats?q=TR-0002`, tSup);
  assert.ok((r.corps.data as any[]).some((c) => c.id === m2.id) && !(r.corps.data as any[]).some((c) => c.id === m1.id));
  r = await appel('POST', `/gestion/tournees/${jour}/${equipe.id}/passages`, tSup, { menageIds: [m1.id, m2.id, m2.id] });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.equal(r.corps.data.ajoutes, 2);
  r = await appel('POST', `/gestion/tournees/${jour}/${equipe.id}/passages`, tSup, { menageIds: [m1.id] });
  assert.equal(r.corps.data.ajoutes, 0);
  r = await appel('GET', `/gestion/tournees/${jour}/${equipe.id}/candidats`, tSup);
  assert.ok(!(r.corps.data as any[]).some((c) => c.id === m1.id));
  const detail = (await appel('GET', `/gestion/tournees/${jour}/${equipe.id}`, tSup)).corps.data;
  assert.equal(detail.passages.length, 2);
  const p2 = detail.passages.find((p: any) => p.menage.id === m2.id);
  assert.equal((await appel('DELETE', `/gestion/passages/${p2.id}`, tSup)).statut, 200);
  const p1 = detail.passages.find((p: any) => p.menage.id === m1.id);
  await appel('POST', `/gestion/passages/${p1.id}/marquer`, tSup, { resultat: 'COLLECTE', nbSacs: 2 });
  assert.equal((await appel('DELETE', `/gestion/passages/${p1.id}`, tSup)).statut, 409);
  assert.equal((await appel('POST', `/gestion/tournees/${jour}/${equipe.id}/passages`, tCom, { menageIds: [m2.id] })).statut, 403);
  ok('évacuation : abonnés proposés, ajoutés une seule fois ; un passage à faire se retire, un passage noté non');

  // --- suppression -------------------------------------------------------------------
  assert.equal((await appel('DELETE', `/gestion/menages/${m1.id}`, tSup)).statut, 409);
  assert.equal((await appel('DELETE', `/gestion/menages/${m3.id}`, tSup)).statut, 200);
  assert.equal(await prisma.menage.findUnique({ where: { id: m3.id } }), null);
  assert.equal(await prisma.identifiant.findUnique({ where: { telephone: TEL.ab3b } }), null);
  ok('un abonné sans historique se supprime ; avec un passage, il faut le résilier');

  // --- équipements : catégories, remise à tout le personnel, vente aux abonnés ------------
  r = await appel('POST', '/gestion/equipements/types', tSup, { nom: TYPES[0], categorie: 'FOURNITURE', quantiteTotale: 50, prix: 500 });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  r = await appel('POST', '/gestion/equipements/types', tSup, { nom: TYPES[1], categorie: 'TENUE', quantiteTotale: 5 });
  assert.equal(r.statut, 201);
  const sachets = (r.corps.data.types as any[]).find((t) => t.nom === TYPES[0]);
  const polo = (r.corps.data.types as any[]).find((t) => t.nom === TYPES[1]);
  assert.equal(sachets.prix, 500);
  r = await appel('POST', '/gestion/equipements/dotations', tSup, { typeId: polo.id, personnelId: com.id, quantite: 1 });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  ok('tenue (polo) remise à un agent commercial : toute personne active peut recevoir un équipement');

  r = await appel('POST', '/gestion/equipements/ventes', tSup, { typeId: sachets.id, menageCode: 'tr-0001', quantite: 4, reglement: 'ESPECES' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const vente = (r.corps.data.ventes as any[]).find((v) => v.menage.id === m1.id);
  assert.equal(vente.montant, 2000);
  const paiement = await prisma.paiement.findUniqueOrThrow({ where: { reference: vente.paiement.reference } });
  assert.deepEqual([paiement.objet, paiement.statut, paiement.montant], ['FOURNITURE', 'RECU', 2000]);
  assert.equal((await prisma.menage.findUniqueOrThrow({ where: { id: m1.id } })).credit, 10000);
  r = await appel('POST', '/gestion/equipements/ventes', tSup, { typeId: sachets.id, menageCode: 'TR-0001', quantite: 10, reglement: 'CREDIT' });
  assert.equal(r.statut, 201);
  assert.equal((await prisma.menage.findUniqueOrThrow({ where: { id: m1.id } })).credit, 5000);
  assert.equal((await appel('POST', '/gestion/equipements/ventes', tSup, { typeId: sachets.id, menageCode: 'TR-0002', quantite: 1, reglement: 'CREDIT' })).statut, 409);
  assert.equal((await appel('POST', '/gestion/equipements/ventes', tSup, { typeId: polo.id, menageCode: 'TR-0001', quantite: 1, reglement: 'ESPECES' })).statut, 409);
  assert.equal((await appel('POST', '/gestion/equipements/ventes', tSup, { typeId: sachets.id, menageCode: 'TR-0001', quantite: 100, reglement: 'ESPECES' })).statut, 409);
  assert.equal((await prisma.typeEquipement.findUniqueOrThrow({ where: { id: sachets.id } })).quantiteTotale, 36);
  ok('sachets vendus : payés sur place (paiement « fournitures », crédit intact) ou sur le crédit ; stock diminué ; refus si crédit ou stock insuffisant');

  // --- journal des modifications pour la direction ----------------------------------------
  await appel('POST', '/gestion/activites/vues', tAdmin, {});
  r = await appel('POST', '/gestion/vehicules', tSup, { nom: VEHICULE, type: 'TRICYCLE', statut: 'DISPONIBLE' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  await appel('PATCH', `/gestion/vehicules/${r.corps.data.id}`, tSup, { statut: 'EN_PANNE' });
  await appel('POST', '/gestion/vehicules', tAdmin, { nom: `${VEHICULE} admin`, type: 'TRICYCLE', statut: 'DISPONIBLE' });
  await new Promise((fin) => setTimeout(fin, 100));
  r = await appel('GET', '/gestion/activites/nonlues', tAdmin);
  assert.equal(r.corps.data.nombre, 2);
  r = await appel('GET', '/gestion/activites', tAdmin);
  const lignes = (r.corps.data.elements as any[]).filter((a) => a.auteurNom === 'Test Sup Retours');
  assert.ok(lignes.some((a) => a.action === 'Véhicule ajouté' && a.detail === VEHICULE));
  assert.ok(lignes.some((a) => a.action === 'Véhicule modifié' && a.detail === VEHICULE));
  assert.ok(lignes.some((a) => a.action === 'Fournitures vendues'));
  assert.ok(!(r.corps.data.elements as any[]).some((a) => a.detail === `${VEHICULE} admin`));
  assert.equal((await appel('GET', '/gestion/activites', tSup)).statut, 403);
  assert.equal((await appel('GET', '/gestion/activites/nonlues', tSup)).corps.data.nombre, 0);
  await appel('POST', '/gestion/activites/vues', tAdmin, {});
  assert.equal((await appel('GET', '/gestion/activites/nonlues', tAdmin)).corps.data.nombre, 0);
  ok('direction prévenue des modifications du parc et des équipements faites par d’autres (pas des siennes)');

  // --- vidéo courte dans une publication ---------------------------------------------
  const video = 'https://res.cloudinary.com/demo/video/upload/v1/benime/actualites/clip.mp4';
  r = await appel('POST', '/gestion/publications', tAdmin, { titre: 'Test retours vidéo', texte: 'Une vidéo courte.', video, publiee: true, surSite: true });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.equal((await appel('POST', '/gestion/publications', tAdmin, { titre: 'Test retours mauvaise', texte: 'Non.', video: 'https://exemple.com/v.mp4' })).statut, 400);
  r = await appel('GET', '/actualites');
  assert.ok((r.corps.data.elements as any[]).some((a) => a.video === video));
  ok('publication avec une vidéo courte (Cloudinary seulement), visible sur le site');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
console.log('\nRetours de décembre : tout est bon.');
