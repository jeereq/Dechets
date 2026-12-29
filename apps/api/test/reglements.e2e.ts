import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { assurerRoles } from '../src/lib/roles.js';
import { confirmerPaiement } from '../src/services/paiements.js';
import { prochaineReference } from '../src/lib/references.js';
import { prevenirPassagesFaits, rappelerPassagesAPayer } from '../src/lib/rappels.js';

/**
 * Passages en plus : payés avec le crédit, après le passage ou à la fin du mois ;
 * règlement automatique par le crédit reçu ; journal des abonnés pour la direction.
 */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, jeton?: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: (r.body ? r.json() : null) as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = { admin: '+243819400001', sup: '+243819400002', mens: '+243819400011', pass: '+243819400012', neuf: '+243819400013' };
const CLES = ['demande_en_ligne', 'demande_apres_passage', 'demande_fin_de_mois', 'prix_par_passage', 'rappel_passages_jours', 'rappel_fin_de_mois_jour'];
const avant = await prisma.reglage.findMany({ where: { cle: { in: CLES } } });
const nettoyer = async () => {
  await new Promise((fin) => setTimeout(fin, 400));
  const menages = { telephone: { in: Object.values(TEL) } };
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.identifiant.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.paiement.deleteMany({ where: { menage: menages } });
  await prisma.demandeCollecte.deleteMany({ where: { menage: menages } });
  await prisma.notification.deleteMany({ where: { menage: menages } });
  await prisma.menage.deleteMany({ where: menages });
  await prisma.activite.deleteMany({ where: { OR: [{ auteur: { telephone: { in: Object.values(TEL) } } }, { detail: { contains: 'Test Règlement' } }] } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
};
await nettoyer();
await assurerRoles();
const ecrire = (cle: string, valeur: string) => prisma.reglage.upsert({ where: { cle }, update: { valeur }, create: { cle, valeur } });
await ecrire('prix_par_passage', '6000');
await prisma.reglage.deleteMany({ where: { cle: { in: ['demande_en_ligne', 'demande_apres_passage', 'demande_fin_de_mois'] } } });

const role = async (code: string) => prisma.role.findUniqueOrThrow({ where: { code } });
const commune = await prisma.commune.findUniqueOrThrow({ where: { slug: 'lingwala' } });
await prisma.personnel.create({ data: { nom: 'Test Admin Règlement', telephone: TEL.admin, poste: 'ADMIN', roleId: (await role('ADMIN')).id } });
await prisma.personnel.create({ data: { nom: 'Test Sup Règlement', telephone: TEL.sup, poste: 'SUPERVISEUR', roleId: (await role('SUPERVISEUR')).id } });
const base = { communeId: commune.id, avenue: 'Av. Test', statut: 'ACTIF' as const, credit: 0 };
const mens = await prisma.menage.create({ data: { ...base, code: 'TRG-001', nom: 'Test Règlement Mensuel', telephone: TEL.mens, parcelle: '1', formule: 'MENSUELLE' } });
const pass = await prisma.menage.create({ data: { ...base, code: 'TRG-002', nom: 'Test Règlement Passage', telephone: TEL.pass, parcelle: '2', formule: 'PAR_PASSAGE' } });

async function session(telephone: string, espace?: 'PERSONNEL') {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, ...(espace ? { espace } : {}) } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}
/** Le bureau planifie puis termine la demande (comme après le passage validé). */
async function servir(tSup: string, id: string) {
  const demain = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  assert.equal((await appel('POST', `/gestion/demandes/${id}/planifier`, tSup, { datePlanifiee: demain })).statut, 200);
  assert.equal((await appel('POST', `/gestion/demandes/${id}/terminer`, tSup)).statut, 200);
}
/** Un paiement reçu au bureau (espèces), comme un encaissement. */
async function payer(menageId: string, montant: number) {
  const p = await prisma.$transaction(async (tx) =>
    tx.paiement.create({ data: { reference: await prochaineReference(tx, 'PM'), menageId, montant, mode: 'CASH', objet: 'RECHARGE_CREDIT', statut: 'EN_ATTENTE' } }),
  );
  await confirmerPaiement(p.id);
}
const credit = async (id: string) => (await prisma.menage.findUniqueOrThrow({ where: { id } })).credit;

try {
  const tAdmin = await session(TEL.admin, 'PERSONNEL');
  const tSup = await session(TEL.sup, 'PERSONNEL');
  const tMens = await session(TEL.mens);
  const tPass = await session(TEL.pass);

  // --- modes proposés ----------------------------------------------------------------
  let r = await appel('GET', '/demandes/apercu', tMens);
  assert.deepEqual(r.corps.data.reglements, ['CREDIT', 'EN_LIGNE', 'APRES_PASSAGE', 'FIN_DE_MOIS']);
  assert.equal(r.corps.data.suffisant, false);
  r = await appel('GET', '/demandes/apercu', tPass);
  assert.deepEqual(r.corps.data.reglements, ['CREDIT', 'EN_LIGNE', 'APRES_PASSAGE']);
  assert.equal((await appel('POST', '/demandes', tPass, { type: 'DES_QUE_POSSIBLE' })).statut, 402);
  assert.equal((await appel('POST', '/demandes', tPass, { type: 'DES_QUE_POSSIBLE', reglement: 'FIN_DE_MOIS' })).statut, 409);
  ok('crédit insuffisant : « après le passage » proposé à tous, « fin du mois » aux mensuels seulement');

  // --- après le passage : dû une fois fait, réglé par le crédit reçu ------------------------
  r = await appel('POST', '/demandes', tPass, { type: 'DES_QUE_POSSIBLE', reglement: 'APRES_PASSAGE' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const d1 = r.corps.data;
  assert.deepEqual([d1.reglement, d1.regleeLe, d1.credit], ['APRES_PASSAGE', null, 0]);
  r = await appel('GET', '/demandes/a-payer', tPass);
  assert.deepEqual([r.corps.data.aPayer, r.corps.data.aVenir], [0, 6000]);
  await servir(tSup, d1.id);
  r = await appel('GET', '/demandes/a-payer', tPass);
  assert.deepEqual([r.corps.data.aPayer, r.corps.data.aVenir], [6000, 0]);
  const fiche = (await appel('GET', `/gestion/menages/${pass.id}`, tAdmin)).corps.data;
  assert.equal(fiche.dus.aPayer, 6000);
  await payer(pass.id, 4000);
  assert.equal(await credit(pass.id), 4000);
  assert.equal((await appel('GET', '/demandes/a-payer', tPass)).corps.data.aPayer, 6000);
  await payer(pass.id, 3000);
  assert.equal(await credit(pass.id), 1000);
  assert.equal((await appel('GET', '/demandes/a-payer', tPass)).corps.data.aPayer, 0);
  assert.ok((await prisma.demandeCollecte.findUniqueOrThrow({ where: { id: d1.id } })).regleeLe);
  ok('après le passage : rien pris à la demande, dû une fois fait, payé automatiquement quand le crédit suffit');

  // --- annulation : rien à rendre s'il n'a pas été payé --------------------------------------
  r = await appel('POST', '/demandes', tPass, { type: 'DES_QUE_POSSIBLE', reglement: 'APRES_PASSAGE' });
  const d2 = r.corps.data;
  r = await appel('POST', `/demandes/${d2.id}/annuler`, tPass, {});
  assert.equal(r.statut, 200);
  assert.equal(await credit(pass.id), 1000);
  ok('annuler un passage « payé après » ne rend rien au crédit (il n’avait rien coûté)');

  // --- limite : deux passages faits non payés au plus ---------------------------------------
  for (let i = 0; i < 2; i++) {
    const d = (await appel('POST', '/demandes', tPass, { type: 'DES_QUE_POSSIBLE', reglement: 'APRES_PASSAGE' })).corps.data;
    await servir(tSup, d.id);
  }
  assert.equal((await appel('GET', '/demandes/a-payer', tPass)).corps.data.aPayer, 12000);
  assert.equal((await appel('POST', '/demandes', tPass, { type: 'DES_QUE_POSSIBLE', reglement: 'APRES_PASSAGE' })).statut, 409);
  ok('deux passages faits non payés : pas de troisième « payé après »');

  // --- messages et rappels des passages à payer ---------------------------------------------------
  const messages = async (modele: string) => prisma.notification.count({ where: { menageId: pass.id, modele } });
  assert.equal(await messages('passage_a_payer'), 3, 'un message pour chaque passage fait non payé (le premier, payé depuis, compris)');
  assert.equal(await prevenirPassagesFaits([pass.id]), 0, 'pas de second premier message');
  await ecrire('rappel_passages_jours', '3');
  // Midi à Kinshasa : 11 h UTC.
  const midi = (jours: number) => { const d = new Date(Date.now() + jours * 86_400_000); d.setUTCHours(11, 0, 0, 0); return d; };
  assert.deepEqual(await rappelerPassagesAPayer(midi(1)), { apresPassage: 0, finDeMois: 0 }, 'trop tôt pour un rappel');
  assert.equal((await rappelerPassagesAPayer(midi(4))).apresPassage, 1, 'un seul message pour l’abonné, avec ses deux passages');
  assert.equal(await messages('rappel_a_payer'), 1);
  const dernier = await prisma.notification.findFirstOrThrow({ where: { menageId: pass.id, modele: 'rappel_a_payer' } });
  assert.match(dernier.contenu, /2 passages en plus restent a payer : 12000 FC/);
  assert.equal((await rappelerPassagesAPayer(midi(5))).apresPassage, 0, 'pas deux rappels de suite');
  const nuit = midi(8); nuit.setUTCHours(22);
  assert.equal((await rappelerPassagesAPayer(nuit)).apresPassage, 0, 'pas de message la nuit');
  assert.equal((await rappelerPassagesAPayer(midi(8))).apresPassage, 1);
  assert.equal((await rappelerPassagesAPayer(midi(12))).apresPassage, 1);
  assert.equal((await rappelerPassagesAPayer(midi(16))).apresPassage, 0, 'trois rappels au plus');
  await ecrire('rappel_passages_jours', '0');
  await prisma.demandeCollecte.updateMany({ where: { menageId: pass.id }, data: { rappels: 0 } });
  assert.equal((await rappelerPassagesAPayer(midi(30))).apresPassage, 0, '0 jour : aucun rappel');
  ok('passage fait non payé : un message, puis un rappel groupé tous les 3 jours (de jour, trois au plus, réglable)');

  // --- fin du mois (mensuel) ------------------------------------------------------------------
  r = await appel('POST', '/demandes', tMens, { type: 'DES_QUE_POSSIBLE', reglement: 'FIN_DE_MOIS' });
  assert.equal(r.statut, 201);
  await servir(tSup, r.corps.data.id);
  r = await appel('GET', '/demandes/a-payer', tMens);
  assert.deepEqual([r.corps.data.aPayer, r.corps.data.finDeMois], [6000, 6000]);
  await payer(mens.id, 20000);
  assert.equal(await credit(mens.id), 14000);
  assert.equal((await appel('GET', '/demandes/a-payer', tMens)).corps.data.aPayer, 0);
  ok('fin du mois : le passage s’ajoute au paiement du mois, soldé à son arrivée');
  assert.equal(await prisma.notification.count({ where: { menageId: mens.id, modele: 'passage_fin_de_mois' } }), 1);

  // Rappel de fin de mois : à partir du jour choisi, une fois par mois.
  await prisma.menage.update({ where: { id: mens.id }, data: { credit: 0 } });
  r = await appel('POST', '/demandes', tMens, { type: 'DES_QUE_POSSIBLE', reglement: 'FIN_DE_MOIS' });
  await servir(tSup, r.corps.data.id);
  await ecrire('rappel_fin_de_mois_jour', '25');
  const jourDuMois = (j: number) => { const d = new Date(); d.setUTCDate(j); d.setUTCHours(11, 0, 0, 0); return d; };
  assert.equal((await rappelerPassagesAPayer(jourDuMois(10))).finDeMois, 0, 'avant le 25 : rien');
  assert.equal((await rappelerPassagesAPayer(jourDuMois(26))).finDeMois, 1);
  assert.equal((await rappelerPassagesAPayer(jourDuMois(27))).finDeMois, 0, 'une fois par mois');
  const rappel = await prisma.notification.findFirstOrThrow({ where: { menageId: mens.id, modele: 'rappel_fin_de_mois' } });
  assert.match(rappel.contenu, /6000 FC de passages en plus/);
  await payer(mens.id, 6000);
  await prisma.menage.update({ where: { id: mens.id }, data: { credit: 14000 } });
  ok('fin du mois : rappel à partir du jour choisi, une fois par mois');

  // --- rapport du mois -------------------------------------------------------------------------------
  const mois = new Date(Date.now() + 3_600_000).toISOString().slice(0, 7);
  r = await appel('GET', `/gestion/rapport?mois=${mois}`, tAdmin);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const rap = r.corps.data;
  assert.ok(rap.encaissements.total >= 33000);
  assert.ok(rap.encaissements.parMode.some((m: any) => m.cle === 'CASH'));
  assert.equal(rap.encaissements.parJour.length >= 28, true);
  const apres = rap.passagesEnPlus.parReglement.find((l: any) => l.reglement === 'APRES_PASSAGE');
  assert.ok(apres.nombre >= 3 && apres.aPayer >= 12000);
  const dette = rap.passagesEnPlus.restant.abonnes.find((a: any) => a.code === 'TRG-002');
  assert.equal(dette.montant, 12000);
  assert.equal(dette.nombre, 2);
  assert.ok(rap.abonnes.nouveaux >= 2);
  assert.equal((await appel('GET', `/gestion/rapport?mois=${mois}`, tSup)).statut, 403, 'superviseur sans « finances.voir »');
  assert.equal((await appel('GET', '/gestion/rapport?mois=2026-13', tAdmin)).statut, 400);
  ok('rapport du mois : encaissements, passages en plus, qui doit payer, nouveaux abonnés ; direction seulement');

  // --- avec le crédit, comme avant --------------------------------------------------------------
  r = await appel('POST', '/demandes', tMens, { type: 'DES_QUE_POSSIBLE' });
  assert.equal(r.statut, 201);
  assert.deepEqual([r.corps.data.reglement, r.corps.data.credit, Boolean(r.corps.data.regleeLe)], ['CREDIT', 8000, true]);
  ok('avec le crédit : pris tout de suite, comme avant');

  // --- la direction coupe les modes ---------------------------------------------------------------
  assert.equal((await appel('PUT', '/gestion/reglages', tAdmin, { demande_en_ligne: 'false', demande_apres_passage: 'false', demande_fin_de_mois: 'false' })).statut, 200);
  assert.deepEqual((await appel('GET', '/demandes/apercu', tMens)).corps.data.reglements, ['CREDIT']);
  assert.equal((await appel('POST', '/demandes', tMens, { type: 'DES_QUE_POSSIBLE', reglement: 'FIN_DE_MOIS' })).statut, 409);
  ok('modes coupés dans Réglages : seul le crédit reste');

  // --- journal des abonnés pour la direction ------------------------------------------------------
  await appel('POST', '/gestion/activites/vues', tAdmin, {});
  r = await appel('PATCH', `/gestion/menages/${pass.id}`, tSup, { avenue: 'Av. Nouvelle', quartier: 'Centre' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  await new Promise((fin) => setTimeout(fin, 150));
  r = await appel('GET', '/gestion/activites', tAdmin);
  const ligne = (r.corps.data.elements as any[]).find((a) => a.domaine === 'abonnes' && a.auteurNom === 'Test Sup Règlement');
  assert.ok(ligne, JSON.stringify(r.corps.data.elements.slice(0, 3)));
  assert.equal(ligne.action, 'Abonné modifié');
  assert.match(ligne.detail, /Test Règlement Passage \(TRG-002\) : quartier, avenue|Test Règlement Passage \(TRG-002\) : avenue, quartier/);
  assert.ok((await appel('GET', '/gestion/activites/nonlues', tAdmin)).corps.data.nombre >= 1);

  // Inscription en ligne : notée aussi (l'auteur est l'abonné).
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone: TEL.neuf } });
  const v = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone: TEL.neuf, code: c.json().data.codeDeTest } });
  r = await appel('POST', '/menages', v.json().data.jeton, { nom: 'Test Règlement Nouveau', communeSlug: 'lingwala', avenue: 'Av. Test', parcelle: '9', formule: 'PAR_PASSAGE', langue: 'FR' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  await new Promise((fin) => setTimeout(fin, 150));
  r = await appel('GET', '/gestion/activites', tAdmin);
  assert.ok((r.corps.data.elements as any[]).some((a) => a.action === 'Inscription en ligne (à valider)' && a.auteurNom === 'Test Règlement Nouveau'));
  ok('notifications : modification d’un abonné (champs changés) et inscription en ligne');

  // --- photo de profil de l'abonné --------------------------------------------------------------
  const adresse = 'https://res.cloudinary.com/demo/image/upload/v1/benime/abonnes/photo.jpg';
  r = await appel('PATCH', '/moi', tPass, { photo: adresse });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.data.photo, adresse);
  assert.equal((await appel('PATCH', '/moi', tPass, { photo: 'https://exemple.com/x.jpg' })).statut, 400);
  assert.equal((await appel('GET', `/gestion/menages/${pass.id}`, tAdmin)).corps.data.photo, adresse);
  const sig = await appel('POST', '/moi/photo/signature', tPass, {});
  assert.ok([200, 503].includes(sig.statut));
  assert.equal((await appel('POST', '/moi/photo/signature', tAdmin, {})).statut, 403);
  r = await appel('PATCH', '/moi', tPass, { photo: '' });
  assert.equal(r.corps.data.photo, null);
  ok('photo de profil : adresse Cloudinary acceptée, autre adresse refusée, retrait possible');

  // --- e-mail professionnel du personnel ------------------------------------------------------------
  r = await appel('PUT', '/gestion/moi/email', tSup, { email: ' Grace.Mbango@Benime.cd ' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.data.email, 'grace.mbango@benime.cd');
  assert.equal((await appel('GET', '/gestion/moi', tSup)).corps.data.email, 'grace.mbango@benime.cd');
  assert.equal((await appel('PUT', '/gestion/moi/email', tSup, { email: 'pas-une-adresse' })).statut, 400);
  assert.equal((await appel('GET', '/terrain/moi', tSup)).corps.data.email, 'grace.mbango@benime.cd');
  assert.equal((await appel('PUT', '/terrain/moi/email', tSup, { email: '' })).corps.data.email, null);
  const sup = await prisma.personnel.findUniqueOrThrow({ where: { telephone: TEL.sup } });
  assert.equal((await appel('PATCH', `/gestion/personnel/${sup.id}`, tAdmin, { email: 'sup@benime.cd' })).statut, 200);
  const membre = ((await appel('GET', '/gestion/personnel', tAdmin)).corps.data as any[]).find((p) => p.id === sup.id);
  assert.equal(membre.email, 'sup@benime.cd');
  ok('e-mail professionnel : chacun le sien (back-office et terrain), et dans la fiche du personnel');
} finally {
  await nettoyer();
  await prisma.reglage.deleteMany({ where: { cle: { in: CLES } } });
  if (avant.length) await prisma.reglage.createMany({ data: avant.map(({ cle, valeur }) => ({ cle, valeur })) });
  await app.close();
  await prisma.$disconnect();
}
console.log('\nRèglement des passages en plus : tout est bon.');
