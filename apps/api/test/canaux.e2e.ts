import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { assurerRoles } from '../src/lib/roles.js';
import { alerterMenage, prevenirPersonnel } from '../src/services/alertes.js';

/** Canaux de communication : SMS, WhatsApp, push ; choix général et par type de message. */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, jeton?: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: (r.body ? r.json() : null) as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL = { admin: '+243819300001', ebo: '+243819300002', ab: '+243819300011' };
const CLES = ['canaux_messages', 'canal_sms', 'canal_whatsapp', 'canal_push', 'canal_repli_sms'];
const avant = await prisma.reglage.findMany({ where: { cle: { in: CLES } } });
const nettoyer = async () => {
  await new Promise((fin) => setTimeout(fin, 300));
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.notification.deleteMany({ where: { menage: { telephone: TEL.ab } } });
  await prisma.abonnementPush.deleteMany({ where: { OR: [{ menage: { telephone: TEL.ab } }, { personnel: { telephone: { in: Object.values(TEL) } } }] } });
  await prisma.menage.deleteMany({ where: { telephone: TEL.ab } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
};
await nettoyer();
await assurerRoles();
await prisma.reglage.deleteMany({ where: { cle: { in: CLES } } });

const role = async (code: string) => prisma.role.findUniqueOrThrow({ where: { code } });
const commune = await prisma.commune.findUniqueOrThrow({ where: { slug: 'lingwala' } });
await prisma.personnel.create({ data: { nom: 'Test Admin Canaux', telephone: TEL.admin, poste: 'ADMIN', roleId: (await role('ADMIN')).id } });
const ebo = await prisma.personnel.create({ data: { nom: 'Test Éboueur Canaux', telephone: TEL.ebo, poste: 'EBOUEUR', roleId: (await role('EBOUEUR')).id } });
const m = await prisma.menage.create({
  data: { code: 'TC-0001', nom: 'Test Canaux', telephone: TEL.ab, communeId: commune.id, avenue: 'Av. Test', parcelle: '1', statut: 'ACTIF', alerteSms: true, alerteWa: true },
});

async function session(telephone: string, espace?: 'PERSONNEL') {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, ...(espace ? { espace } : {}) } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}
const canauxEnvoyes = async (modele: string) => {
  await new Promise((fin) => setTimeout(fin, 50));
  const n = await prisma.notification.findMany({ where: { menageId: m.id, modele }, orderBy: { creeLe: 'asc' } });
  await prisma.notification.deleteMany({ where: { menageId: m.id } });
  return n.map((x) => x.canal).sort();
};
const appareil = (n: number) => ({ endpoint: `https://push.exemple.test/abonnement-${n}`, keys: { p256dh: 'BCdefghijklmnopqrstuvwxyz0123456789', auth: 'abcdefghijkl' } });

try {
  const tAdmin = await session(TEL.admin, 'PERSONNEL');
  const tEbo = await session(TEL.ebo, 'PERSONNEL');
  const tAb = await session(TEL.ab);

  // --- état de départ : ce qui se faisait avant ---------------------------------------
  let r = await appel('GET', '/gestion/reglages/canaux', tAdmin);
  assert.equal(r.statut, 200);
  assert.deepEqual(r.corps.data.globaux, { SMS: true, WHATSAPP: true, PUSH: true });
  assert.deepEqual(r.corps.data.choix.demandes, ['SMS', 'WHATSAPP']);
  assert.deepEqual(r.corps.data.choix.codes, ['SMS']);
  assert.ok((r.corps.data.types as any[]).find((t) => t.id === 'codes').permis.every((c: string) => c !== 'PUSH'));
  await alerterMenage(m, 'demande_recue', { reference: 'DM-TEST' });
  assert.deepEqual(await canauxEnvoyes('demande_recue'), ['SMS', 'WHATSAPP']);
  ok('par défaut : SMS et WhatsApp comme avant, codes par SMS ; push impossible pour un code');

  // --- règles de saisie ---------------------------------------------------------------
  assert.equal((await appel('PUT', '/gestion/reglages/canaux', tAdmin, { choix: { codes: [] } })).statut, 400);
  assert.equal((await appel('PUT', '/gestion/reglages/canaux', tAdmin, { choix: { codes: ['PUSH'] } })).statut, 400);
  assert.equal((await appel('PUT', '/gestion/reglages/canaux', tAdmin, { globaux: { SMS: false, WHATSAPP: false, PUSH: false } })).statut, 400);
  assert.equal((await appel('PUT', '/gestion/reglages/canaux', tAdmin, { choix: { inconnu: ['SMS'] } })).statut, 400);
  assert.equal((await appel('PUT', '/gestion/reglages/canaux', tEbo, { repliSms: false })).statut, 403);
  ok('refusés : code sans canal, code en push, aucun canal ouvert, type inconnu, personne sans droit');

  // --- un type en push seulement --------------------------------------------------------
  r = await appel('PUT', '/gestion/reglages/canaux', tAdmin, { choix: { demandes: ['PUSH'] }, repliSms: true });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  await alerterMenage(m, 'demande_recue', { reference: 'DM-TEST' });
  assert.deepEqual(await canauxEnvoyes('demande_recue'), ['SMS']);
  ok('push seulement, abonné sans notifications activées : repli par SMS');

  assert.equal((await appel('POST', '/push/essai', tAb)).statut, 409);
  r = await appel('POST', '/push/appareils', tAb, appareil(1));
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.equal((await appel('GET', '/push/appareils', tAb)).corps.data.nombre, 1);
  assert.equal((await appel('POST', '/push/essai', tAb)).statut, 200);
  await alerterMenage(m, 'demande_recue', { reference: 'DM-TEST' });
  assert.deepEqual(await canauxEnvoyes('demande_recue'), ['PUSH']);
  ok('téléphone inscrit : la demande part en notification push seulement');

  await appel('PUT', '/gestion/reglages/canaux', tAdmin, { choix: { demandes: ['SMS', 'WHATSAPP', 'PUSH'] } });
  await alerterMenage(m, 'demande_recue', { reference: 'DM-TEST' });
  assert.deepEqual(await canauxEnvoyes('demande_recue'), ['PUSH', 'SMS', 'WHATSAPP']);
  r = await appel('PUT', '/gestion/reglages/canaux', tAdmin, { globaux: { WHATSAPP: false } });
  assert.equal(r.corps.data.globaux.WHATSAPP, false);
  await alerterMenage(m, 'demande_recue', { reference: 'DM-TEST' });
  assert.deepEqual(await canauxEnvoyes('demande_recue'), ['PUSH', 'SMS']);
  ok('les trois canaux ensemble ; WhatsApp coupé pour tous : il ne part plus');

  await prisma.menage.update({ where: { id: m.id }, data: { alerteSms: false } });
  await appel('PUT', '/gestion/reglages/canaux', tAdmin, { choix: { paiements: ['SMS'] } });
  await alerterMenage({ ...m, alerteSms: false }, 'recu_paiement', { montant: '1000', reference: 'PM-T' });
  assert.deepEqual(await canauxEnvoyes('recu_paiement'), []);
  ok('l’abonné qui a refusé les SMS n’en reçoit pas, même en repli');

  // --- personnel -------------------------------------------------------------------------
  await appel('PUT', '/gestion/reglages/canaux', tAdmin, { choix: { planning: ['PUSH'] }, repliSms: false });
  let envoi = await prevenirPersonnel(ebo, 'planning', 'BENIME : test planning');
  assert.equal(envoi.envoye, false);
  await appel('POST', '/push/appareils', tEbo, appareil(2));
  envoi = await prevenirPersonnel(ebo, 'planning', 'BENIME : test planning');
  assert.deepEqual([envoi.envoye, envoi.fournisseur], [true, 'mock']);
  ok('planning en push pour l’éboueur : rien sans téléphone inscrit (repli coupé), envoyé une fois inscrit');

  // Un même téléphone passe d'un compte à l'autre : il n'appartient qu'au dernier.
  await appel('POST', '/push/appareils', tEbo, appareil(1));
  assert.equal((await appel('GET', '/push/appareils', tAb)).corps.data.nombre, 0);
  assert.equal((await appel('GET', '/push/appareils', tEbo)).corps.data.nombre, 2);
  await appel('DELETE', '/push/appareils', tEbo, { endpoint: appareil(1).endpoint });
  assert.equal((await appel('GET', '/push/appareils', tEbo)).corps.data.nombre, 1);
  ok('un téléphone n’appartient qu’au dernier compte connecté ; il se désinscrit');

  r = await appel('GET', '/push/cle');
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.active, true);
  await appel('PUT', '/gestion/reglages/canaux', tAdmin, { globaux: { PUSH: false, WHATSAPP: true } });
  assert.equal((await appel('GET', '/push/cle')).corps.data.active, false);
  ok('push coupé pour tous : les espaces le savent (la carte « Notifications » disparaît)');

  // --- les écrans n'affichent que les canaux ouverts ------------------------------------------------
  let canaux = (await appel('GET', '/canaux')).corps.data;
  assert.ok(!canaux.abonnes.includes('PUSH') && !canaux.equipes.includes('PUSH'), 'push coupé pour tous');
  await appel('PUT', '/gestion/reglages/canaux', tAdmin, { globaux: { PUSH: true, WHATSAPP: false } });
  canaux = (await appel('GET', '/canaux')).corps.data;
  assert.ok(!canaux.abonnes.includes('WHATSAPP'), 'WhatsApp coupé : la case disparaît');
  assert.ok(canaux.abonnes.includes('SMS'));
  // Le push ouvert mais choisi pour aucun message des abonnés : pas proposé aux abonnés.
  const sansPush = { compte: ['SMS'], commune: ['SMS'], demandes: ['SMS'], paiements: ['SMS'], passages_a_payer: ['SMS'], actualites_abonnes: ['SMS'] };
  await appel('PUT', '/gestion/reglages/canaux', tAdmin, { choix: { ...sansPush, planning: ['PUSH'] } });
  canaux = (await appel('GET', '/canaux')).corps.data;
  assert.ok(!canaux.abonnes.includes('PUSH') && canaux.equipes.includes('PUSH'));
  const cle = (await appel('GET', '/push/cle')).corps.data;
  assert.deepEqual([cle.active, cle.abonnes, cle.equipes], [true, false, true]);
  // Un téléphone ne s'inscrit pas à un canal coupé pour tous.
  await appel('PUT', '/gestion/reglages/canaux', tAdmin, { globaux: { PUSH: false } });
  assert.equal((await appel('POST', '/push/appareils', tAb, appareil(3))).statut, 409);
  await appel('PUT', '/gestion/reglages/canaux', tAdmin, { globaux: { PUSH: true, WHATSAPP: true } });
  ok('écrans : seuls les canaux ouverts par la direction (et utilisés pour ce public) sont proposés');
} finally {
  await nettoyer();
  await prisma.reglage.deleteMany({ where: { cle: { in: CLES } } });
  if (avant.length) await prisma.reglage.createMany({ data: avant.map(({ cle, valeur }) => ({ cle, valeur })) });
  await app.close();
  await prisma.$disconnect();
}
console.log('\nCanaux de communication : tout est bon.');
