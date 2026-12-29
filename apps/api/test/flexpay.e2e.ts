import assert from 'node:assert/strict';

/**
 * Paiements en ligne et versements FlexPay, de bout en bout, avec un faux FlexPay (aucun réseau,
 * aucun argent réel). Vérifie les dix règles de la documentation qui concernent le serveur.
 */
Object.assign(process.env, {
  FLEXPAY_MERCHANT: 'BENIME',
  FLEXPAY_TOKEN: 'jeton-payin',
  API_PUBLIC_URL: 'https://api.benime.cd',
  FLEXPAY_CALLBACK_SECRET: 'secret-rappel',
  FLEXPAY_PAYOUT_BASE_URL: 'https://payout.flexpay.test',
  FLEXPAY_PAYOUT_USERNAME: 'benime',
  FLEXPAY_PAYOUT_PASSWORD: 'mot-de-passe',
  FLEXPAY_PAYOUT_MERCHANT: 'BENIME_PAYOUT',
});
const { construireApp } = await import('../src/app.js');
const { prisma } = await import('../src/prisma.js');
const { rattraperPaiements, confirmerPaiement } = await import('../src/services/paiements.js');
const { moisKinshasa } = await import('../src/lib/abonnement.js');
const { rattraperVersements } = await import('../src/services/versements.js');

const ok = (m: string) => console.log('  ok  ' + m);

// --- faux FlexPay -------------------------------------------------------------------------------------
type Trans = { reference: string; amount: string; currency: string; status: string } | null;
const transactions = new Map<string, Trans>(); // orderNumber → ce que renvoie la vérification payin
const versementsFlex = new Map<string, { reference: string; status: string }>(); // payout
let prochainPayin: 'ok' | 'refus' | 'delai' = 'ok';
let prochainPayout: string | 'delai' = '0XX0';
let envoisPayout = 0;
let numero = 0;
const vraiFetch = globalThis.fetch;
globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
  const u = String(url);
  const corps = init?.body ? JSON.parse(String(init.body)) : {};
  const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });
  const delai = () => {
    throw Object.assign(new Error('délai'), { name: 'TimeoutError' });
  };
  if (u.endsWith('/paymentService')) {
    if (prochainPayin === 'delai') delai();
    if (prochainPayin === 'refus') return json({ code: '1', message: 'Numéro non pris en charge' });
    const o = `ORD-${++numero}`;
    transactions.set(o, null);
    return json({ code: '0', message: 'Transaction envoyée', orderNumber: o, ...(corps.type === '2' ? { url: `https://flexpay.test/carte/${o}` } : {}) });
  }
  if (u.includes('apicheck.flexpaie.com')) {
    const t = transactions.get(u.split('/').pop()!);
    return t ? json({ code: '0', transaction: t }) : json({ code: '1', message: 'Aucune transaction', transaction: null });
  }
  if (u.endsWith('/auth/authenticate')) return json({ code: '0', token: 'jeton-payout', expire_in: 3600 });
  if (u.endsWith('/api/rest/v1/pay')) {
    envoisPayout++;
    if (prochainPayout === 'delai') delai();
    if (prochainPayout !== '0XX0') return json({ code: '1', status: prochainPayout, message: 'Refusé' });
    const o = `PAY-${++numero}`;
    versementsFlex.set(o, { reference: corps.reference, status: '2' });
    return json({ code: '0', status: '0XX0', message: 'Success', orderNumber: o });
  }
  if (u.includes('/api/rest/v1/check/')) {
    const v = versementsFlex.get(u.split('/').pop()!);
    return v ? json({ code: '0', reference: v.reference, status: v.status }) : json({ code: '1', message: 'introuvable' });
  }
  if (u.includes('/balance/')) return json({ code: '0', balances: [{ currency: 'CDF', amount: '150000' }, { currency: 'USD', amount: '40.5' }] });
  return vraiFetch(url, init);
}) as typeof fetch;

const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PATCH', url: string, jeton: string | null, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: (r.body ? r.json() : null) as any };
};
const rappel = (chemin: string, corps: object, cle = 'secret-rappel') => appel('POST', `${chemin}?cle=${cle}`, null, corps);

const TEL = { admin: '+243819700001', sup: '+243819700002', ebo: '+243819700003', menage: '+243819700011' };
const tels = Object.values(TEL);
const nettoyer = async () => {
  await prisma.versement.deleteMany({ where: { OR: [{ telephone: { in: tels } }, { motif: { startsWith: 'TEST FX' } }, { demandeFonds: { personnel: { telephone: { in: tels } } } }] } });
  await prisma.demandeFonds.deleteMany({ where: { personnel: { telephone: { in: tels } } } });
  await prisma.paiement.deleteMany({ where: { menage: { telephone: TEL.menage } } });
  await prisma.demandeCollecte.deleteMany({ where: { menage: { telephone: TEL.menage } } });
  await prisma.notification.deleteMany({ where: { menage: { telephone: TEL.menage } } });
  await prisma.menage.deleteMany({ where: { telephone: TEL.menage } });
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.activite.deleteMany({ where: { OR: [{ auteur: { telephone: { in: tels } } }, { domaine: 'paiements', detail: { contains: 'TEST FX' } }] } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: tels } } });
};
await nettoyer();
await prisma.devise.upsert({ where: { code: 'USD' }, update: { active: true, taux: 2800 }, create: { code: 'USD', nom: 'Dollar américain', symbole: '$', taux: 2800, decimales: 2, active: true } });
const commune = await prisma.commune.findUniqueOrThrow({ where: { slug: 'lingwala' } });
await prisma.personnel.create({ data: { nom: 'Test FX Admin', telephone: TEL.admin, poste: 'ADMIN' } });
await prisma.personnel.create({ data: { nom: 'Test FX Sup', telephone: TEL.sup, poste: 'SUPERVISEUR' } });
const ebo = await prisma.personnel.create({ data: { nom: 'Test FX Éboueur', telephone: TEL.ebo, poste: 'EBOUEUR' } });
const menage = await prisma.menage.create({
  data: { code: 'TFX-001', nom: 'Test FX Abonné', telephone: TEL.menage, communeId: commune.id, avenue: 'Av. Test', parcelle: '1', formule: 'PAR_PASSAGE', statut: 'ACTIF', credit: 0 },
});
const credit = async () => (await prisma.menage.findUniqueOrThrow({ where: { id: menage.id } })).credit;

async function session(telephone: string, espace: 'PERSONNEL' | 'MENAGE') {
  const c = await app.inject({ method: 'POST', url: '/auth/code', payload: { telephone } });
  const r = await app.inject({ method: 'POST', url: '/auth/verifier', payload: { telephone, code: c.json().data.codeDeTest, espace } });
  assert.equal(r.statusCode, 200, r.body);
  return r.json().data.jeton as string;
}

try {
  const tAbo = await session(TEL.menage, 'MENAGE');
  const tAdmin = await session(TEL.admin, 'PERSONNEL');
  const tSup = await session(TEL.sup, 'PERSONNEL');

  // --- payin Mobile Money : « envoyé » n'est pas « payé » -----------------------------------------------
  let r = await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', montant: 5000, devise: 'CDF' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const ref1 = r.corps.data.reference as string;
  let p = await prisma.paiement.findUniqueOrThrow({ where: { reference: ref1 } });
  assert.equal(p.statut, 'EN_ATTENTE');
  assert.equal(await credit(), 0);
  r = await appel('GET', `/paiements/${ref1}`, tAbo);
  assert.equal(r.corps.data.statut, 'EN_ATTENTE', 'transaction pas encore connue : en attente');
  transactions.set(p.flexpayOrderNumber!, { reference: ref1, amount: '5000.00', currency: 'CDF', status: '2' });
  r = await appel('GET', `/paiements/${ref1}`, tAbo);
  assert.equal(r.corps.data.statut, 'EN_ATTENTE', 'statut 2 : en attente');
  ok('code 0 = demande envoyée ; rien n’est crédité avant la vérification');

  // Rappel sans secret refusé ; avec secret, mais FlexPay dit « payé » seulement à la vérification.
  assert.equal((await rappel('/webhooks/flexpay', { reference: ref1, code: '0' }, 'faux')).statut, 401);
  r = await rappel('/webhooks/flexpay', { reference: ref1, code: '0', amount: '999999' });
  assert.equal(r.statut, 200);
  assert.equal(await credit(), 0, 'un rappel ne crédite rien tant que la vérification ne dit pas payé');
  transactions.set(p.flexpayOrderNumber!, { reference: ref1, amount: '5000.00', currency: 'CDF', status: '0' });
  await rappel('/webhooks/flexpay', { reference: ref1, code: '0' });
  assert.equal(await credit(), 5000);
  await rappel('/webhooks/flexpay', { reference: ref1, code: '0' });
  r = await appel('GET', `/paiements/${ref1}`, tAbo);
  assert.equal(r.corps.data.statut, 'RECU');
  assert.equal(await credit(), 5000, 'le statut ne change qu’une fois : pas de double crédit');
  ok('rappel : secret exigé, état lu chez FlexPay, crédité une seule fois');

  // --- statuts 1, 3, 4, 5 = échec ---------------------------------------------------------------------------
  for (const s of ['1', '3', '4', '5']) {
    r = await appel('POST', '/paiements', tAbo, { mode: 'ORANGE_MONEY', montant: 1000, devise: 'CDF' });
    const ref = r.corps.data.reference as string;
    p = await prisma.paiement.findUniqueOrThrow({ where: { reference: ref } });
    transactions.set(p.flexpayOrderNumber!, { reference: ref, amount: '1000', currency: 'CDF', status: s });
    r = await appel('GET', `/paiements/${ref}`, tAbo);
    assert.equal(r.corps.data.statut, 'ECHEC', `statut ${s}`);
  }
  assert.equal(await credit(), 5000);
  ok('statuts FlexPay 1, 3, 4 et 5 : paiement échoué, rien de crédité');

  // --- montant, devise ou référence différents : à vérifier par une personne -------------------------------
  r = await appel('POST', '/paiements', tAbo, { mode: 'AIRTEL_MONEY', montant: 10, devise: 'USD' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const refUsd = r.corps.data.reference as string;
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: refUsd } });
  assert.deepEqual([p.montant, p.montantDevise, p.deviseCode], [28000, 10, 'USD']);
  transactions.set(p.flexpayOrderNumber!, { reference: refUsd, amount: '1.00', currency: 'USD', status: '0' });
  r = await appel('GET', `/paiements/${refUsd}`, tAbo);
  assert.equal(r.corps.data.statut, 'A_VERIFIER');
  assert.equal(await credit(), 5000, 'un écart ne crédite rien');
  const alerte = await prisma.activite.findFirst({ where: { domaine: 'paiements', detail: { contains: refUsd } } });
  assert.ok(alerte, 'l’équipe est prévenue (journal)');
  r = await appel('GET', '/gestion/paiements?statut=A_VERIFIER', tAdmin);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  r = await appel('POST', `/gestion/paiements/${p.id}/rejeter`, tAdmin, {});
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal((await prisma.paiement.findUniqueOrThrow({ where: { id: p.id } })).statut, 'ECHEC');
  ok('montant différent (1 $ au lieu de 10 $) : « à vérifier », équipe prévenue, tranché à la main');

  // Même devise et montant justes en dollars : crédité en francs au taux enregistré.
  r = await appel('POST', '/paiements', tAbo, { mode: 'AIRTEL_MONEY', montant: 10, devise: 'USD' });
  const refUsd2 = r.corps.data.reference as string;
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: refUsd2 } });
  transactions.set(p.flexpayOrderNumber!, { reference: refUsd2, amount: '10.00', currency: 'USD', status: '0' });
  r = await appel('GET', `/paiements/${refUsd2}`, tAbo);
  assert.equal(r.corps.data.statut, 'RECU');
  assert.equal(await credit(), 33_000);
  r = await appel('GET', `/paiements/${refUsd2}/recu`, tAbo);
  assert.equal(r.statut, 200);
  ok('recharge en dollars : 10 $ crédités 28 000 FC au taux du jour');

  // --- délai dépassé : pas un échec ; le rattrapage tranche ---------------------------------------------------
  prochainPayin = 'delai';
  r = await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', montant: 2000, devise: 'CDF' });
  assert.equal(r.statut, 201, 'un délai dépassé ne fait pas échouer la demande');
  const refDelai = r.corps.data.reference as string;
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: refDelai } });
  assert.deepEqual([p.statut, p.flexpayOrderNumber], ['EN_ATTENTE', null]);
  // Le numéro FlexPay arrive par le rappel : on l'adopte après vérification de la référence.
  transactions.set('ORD-PERDU', { reference: refDelai, amount: '2000', currency: 'CDF', status: '0' });
  await rappel('/webhooks/flexpay', { reference: refDelai, orderNumber: 'ORD-PERDU', code: '0' });
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: refDelai } });
  assert.deepEqual([p.statut, p.flexpayOrderNumber], ['RECU', 'ORD-PERDU']);
  assert.equal(await credit(), 35_000);
  // Un rappel qui pointe le numéro d'un autre paiement ne crédite rien.
  r = await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', montant: 3000, devise: 'CDF' });
  const refPiege = r.corps.data.reference as string;
  await rappel('/webhooks/flexpay', { reference: refPiege, orderNumber: 'ORD-PERDU' });
  assert.equal(await credit(), 35_000);
  prochainPayin = 'ok';
  ok('délai dépassé : en attente, puis réglé par le rappel ; numéro d’un autre paiement ignoré');

  // Refus clair de FlexPay : échec, message simple au client.
  prochainPayin = 'refus';
  r = await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', montant: 2000, devise: 'CDF' });
  assert.equal(r.statut, 502);
  assert.ok(!JSON.stringify(r.corps).includes('Numéro non pris en charge'), 'pas de message technique au client');
  prochainPayin = 'ok';
  ok('refus de FlexPay : échec, sans détail technique pour le client');

  // --- carte : page FlexPay, retour dans l'espace ------------------------------------------------------------
  r = await appel('POST', '/paiements', tAbo, { mode: 'CARTE', montant: 20, devise: 'USD' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.equal(r.corps.data.etape, 'REDIRIGER');
  assert.match(r.corps.data.url, /^https:\/\/flexpay\.test\/carte\//);
  ok('carte : page de paiement FlexPay');

  // --- rattrapage (toutes les 15 minutes) ---------------------------------------------------------------------
  const refCarte = r.corps.data.reference as string;
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: refCarte } });
  transactions.set(p.flexpayOrderNumber!, { reference: refCarte, amount: '20.00', currency: 'USD', status: '0' });
  await prisma.paiement.update({ where: { id: p.id }, data: { creeLe: new Date(Date.now() - 10 * 60_000) } });
  // Sans numéro FlexPay après 24 h : abandonné.
  const vieux = await prisma.paiement.findUniqueOrThrow({ where: { reference: refPiege } });
  await prisma.paiement.update({ where: { id: vieux.id }, data: { creeLe: new Date(Date.now() - 25 * 3600_000), flexpayOrderNumber: null } });
  await rattraperPaiements();
  assert.equal((await prisma.paiement.findUniqueOrThrow({ where: { id: p.id } })).statut, 'RECU');
  assert.equal((await prisma.paiement.findUniqueOrThrow({ where: { id: vieux.id } })).statut, 'ECHEC');
  assert.equal(await credit(), 35_000 + 56_000);
  ok('rattrapage : un rappel perdu est retrouvé ; sans numéro après 24 h, abandonné');

  // --- abonnement mensuel payé en ligne, au lieu du crédit -----------------------------------------------
  const ce = moisKinshasa(0);
  const precedent = moisKinshasa(-1);
  r = await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', objet: 'ABONNEMENT', moisCouvert: ce });
  assert.equal(r.statut, 400, 'réservé aux abonnés mensuels');
  await prisma.menage.update({ where: { id: menage.id }, data: { formule: 'MENSUELLE', prix: 15, prixDevise: 'USD' } });
  r = await appel('GET', '/paiements/abonnement', tAbo);
  assert.deepEqual(r.corps.data.prix, { montant: 15, devise: 'USD' });
  assert.deepEqual(r.corps.data.mois.map((m: any) => m.etat), ['A_PAYER', 'A_PAYER', 'A_PAYER', 'A_PAYER']);
  assert.equal((await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', objet: 'ABONNEMENT', moisCouvert: '2020-01' })).statut, 400);
  const creditAvantMois = await credit();
  // Le montant envoyé est ignoré : c'est le prix convenu qui est demandé.
  r = await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', objet: 'ABONNEMENT', moisCouvert: ce, montant: 1, devise: 'CDF' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const refMois = r.corps.data.reference as string;
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: refMois } });
  assert.deepEqual([p.objet, p.moisCouvert, p.montantDevise, p.deviseCode, p.montant], ['ABONNEMENT', ce, 15, 'USD', 42_000]);
  assert.equal((await appel('POST', '/paiements', tAbo, { mode: 'ORANGE_MONEY', objet: 'ABONNEMENT', moisCouvert: ce })).statut, 409, 'paiement du mois déjà en cours');
  transactions.set(p.flexpayOrderNumber!, { reference: refMois, amount: '15.00', currency: 'USD', status: '0' });
  r = await appel('GET', `/paiements/${refMois}`, tAbo);
  assert.equal(r.corps.data.statut, 'RECU');
  assert.equal(await credit(), creditAvantMois, 'un abonnement ne recharge pas le crédit');
  r = await appel('GET', '/paiements/abonnement', tAbo);
  assert.equal(r.corps.data.mois.find((m: any) => m.mois === ce).etat, 'PAYE');
  assert.equal((await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', objet: 'ABONNEMENT', moisCouvert: ce })).statut, 409, 'mois déjà payé');
  r = await appel('POST', '/encaissements', tAdmin, { menageCode: 'TFX-001', montant: 15, devise: 'USD', mode: 'CASH', objet: 'ABONNEMENT', moisCouvert: ce });
  assert.equal(r.statut, 409, 'pas deux fois en espèces non plus');
  r = await appel('GET', `/gestion/menages/${menage.id}`, tAdmin);
  assert.equal(r.corps.data.moisAbonnement.find((m: any) => m.mois === ce).etat, 'PAYE');
  ok('abonnement mensuel : prix convenu (15 $), mois payé sans toucher au crédit, pas deux fois, visible par l’équipe');

  // Deux paiements du même mois confirmés quand même (deux téléphones) : le second va au crédit, rien n'est perdu.
  const doubles = await Promise.all(
    [0, 1].map(async () =>
      prisma.paiement.create({
        data: { reference: `PM-TFX-${Math.random().toString(36).slice(2, 8)}`, menageId: menage.id, montant: 42_000, montantDevise: 15, deviseCode: 'USD', mode: 'M_PESA', objet: 'ABONNEMENT', moisCouvert: precedent },
      }),
    ),
  );
  await confirmerPaiement(doubles[0]!.id);
  await confirmerPaiement(doubles[1]!.id);
  assert.equal(await credit(), creditAvantMois + 42_000);
  ok('mois payé deux fois : le second paiement va au crédit');
  await prisma.menage.update({ where: { id: menage.id }, data: { formule: 'PAR_PASSAGE', prix: null, prixDevise: null } });

  // --- passage payé à l'avance (Mobile Money ou carte) ou après, par l'abonné ou par l'équipe -----------
  await prisma.demandeCollecte.deleteMany({ where: { menageId: menage.id } });
  r = await appel('GET', '/demandes/apercu', tAbo);
  assert.ok(r.corps.data.reglements.includes('EN_LIGNE'), JSON.stringify(r.corps.data.reglements));
  const cout = r.corps.data.cout as number;
  const creditAvantPassage = await credit();
  assert.equal((await appel('POST', '/demandes', tAbo, { type: 'DES_QUE_POSSIBLE', reglement: 'EN_LIGNE' })).statut, 400, 'payer maintenant : dire comment');
  r = await appel('POST', '/demandes', tAbo, { type: 'DES_QUE_POSSIBLE', reglement: 'EN_LIGNE', paiement: { mode: 'M_PESA' } });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const dmAvance = r.corps.data.id as string;
  assert.equal(r.corps.data.paiement.etape, 'CONFIRMER_SUR_TELEPHONE');
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: r.corps.data.paiement.reference } });
  assert.deepEqual([p.objet, p.demandeId, p.montant], ['PASSAGE', dmAvance, cout]);
  assert.equal((await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', objet: 'PASSAGE', demandeId: dmAvance })).statut, 409, 'paiement déjà en cours');
  transactions.set(p.flexpayOrderNumber!, { reference: p.reference, amount: String(cout), currency: 'CDF', status: '0' });
  r = await appel('GET', `/paiements/${p.reference}`, tAbo);
  assert.equal(r.corps.data.statut, 'RECU');
  assert.ok((await prisma.demandeCollecte.findUniqueOrThrow({ where: { id: dmAvance } })).regleeLe, 'le passage est payé');
  assert.equal(await credit(), creditAvantPassage, 'le crédit n’est pas touché');
  assert.equal((await appel('POST', '/paiements', tAbo, { mode: 'M_PESA', objet: 'PASSAGE', demandeId: dmAvance })).statut, 409, 'déjà payé');
  ok('demande payée à l’avance par Mobile Money : ce passage est réglé, crédit inchangé');

  r = await appel('POST', '/demandes', tAbo, { type: 'DES_QUE_POSSIBLE', reglement: 'EN_LIGNE', paiement: { mode: 'CARTE' } });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.equal(r.corps.data.paiement.etape, 'REDIRIGER');
  assert.match(r.corps.data.paiement.url, /flexpay\.test\/carte/);
  const dmCarte = r.corps.data.id as string;
  ok('demande payée à l’avance par carte : page de paiement FlexPay');

  // Annuler un passage payé à l'avance : l'argent revient sur le crédit.
  r = await appel('POST', `/demandes/${dmAvance}/annuler`, tAbo, {});
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(await credit(), creditAvantPassage + cout);
  ok('passage payé à l’avance puis annulé : rendu sur le crédit');

  // Payer après : le passage fait, l'abonné le paie depuis la liste.
  await appel('POST', `/demandes/${dmCarte}/annuler`, tAbo, {});
  r = await appel('POST', '/demandes', tAbo, { type: 'DES_QUE_POSSIBLE', reglement: 'APRES_PASSAGE' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const dmApres = r.corps.data.id as string;
  await prisma.demandeCollecte.update({ where: { id: dmApres }, data: { statut: 'TERMINEE' } });
  const creditAvantApres = await credit();
  r = await appel('POST', '/paiements', tAbo, { mode: 'AIRTEL_MONEY', objet: 'PASSAGE', demandeId: dmApres });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: r.corps.data.reference } });
  transactions.set(p.flexpayOrderNumber!, { reference: p.reference, amount: String(cout), currency: 'CDF', status: '0' });
  await appel('GET', `/paiements/${p.reference}`, tAbo);
  assert.ok((await prisma.demandeCollecte.findUniqueOrThrow({ where: { id: dmApres } })).regleeLe);
  assert.equal(await credit(), creditAvantApres);
  ok('payé après le passage, depuis la liste : ce passage est réglé');

  // L'équipe fait payer sur place : une demande Mobile Money sur le téléphone de l'abonné.
  const tEboPaie = await session(TEL.ebo, 'PERSONNEL');
  r = await appel('POST', '/demandes', tAbo, { type: 'DES_QUE_POSSIBLE', reglement: 'APRES_PASSAGE' });
  const dmTerrain = r.corps.data.id as string;
  await prisma.demandeCollecte.update({ where: { id: dmTerrain }, data: { statut: 'TERMINEE' } });
  r = await appel('POST', '/terrain/paiements-mobile', tEboPaie, { menageCode: 'TFX-001', mode: 'ORANGE_MONEY', demandeId: dmTerrain });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.equal(r.corps.data.montant, cout);
  const refTerrain = r.corps.data.reference as string;
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: refTerrain } });
  assert.ok(p.agentId, 'l’agent qui a lancé la demande est noté');
  assert.equal((await appel('POST', '/terrain/paiements-mobile', tEboPaie, { menageCode: 'TFX-001', mode: 'ORANGE_MONEY', montant: 2000 })).statut, 409, 'une demande à la fois');
  assert.equal((await appel('POST', '/terrain/paiements-mobile', tEboPaie, { menageCode: 'TFX-001', mode: 'CARTE', montant: 2000 })).statut, 400, 'pas de carte depuis le terrain');
  r = await appel('GET', `/terrain/paiements-mobile/${refTerrain}`, tEboPaie);
  assert.equal(r.corps.data.statut, 'EN_ATTENTE');
  transactions.set(p.flexpayOrderNumber!, { reference: refTerrain, amount: String(cout), currency: 'CDF', status: '0' });
  r = await appel('GET', `/terrain/paiements-mobile/${refTerrain}`, tEboPaie);
  assert.equal(r.corps.data.statut, 'RECU');
  assert.ok((await prisma.demandeCollecte.findUniqueOrThrow({ where: { id: dmTerrain } })).regleeLe);
  assert.equal((await appel('GET', `/terrain/paiements-mobile/${refTerrain}`, tSup)).statut, 404, 'chacun suit ses propres demandes');
  ok('l’équipe fait payer un passage sur place (Mobile Money) : réglé à la confirmation de l’abonné');

  // Un montant libre depuis le terrain : il règle d'abord les passages faits à payer.
  r = await appel('POST', '/demandes', tAbo, { type: 'DES_QUE_POSSIBLE', reglement: 'APRES_PASSAGE' });
  const dmDu = r.corps.data.id as string;
  await prisma.demandeCollecte.update({ where: { id: dmDu }, data: { statut: 'TERMINEE' } });
  await prisma.paiement.updateMany({ where: { reference: refTerrain }, data: { creeLe: new Date(Date.now() - 10 * 60_000) } });
  r = await appel('POST', '/terrain/paiements-mobile', tSup, { menageCode: 'TFX-001', mode: 'M_PESA', montant: cout + 1000 });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  p = await prisma.paiement.findUniqueOrThrow({ where: { reference: r.corps.data.reference } });
  const creditAvantDu = await credit();
  transactions.set(p.flexpayOrderNumber!, { reference: p.reference, amount: String(cout + 1000), currency: 'CDF', status: '0' });
  await appel('GET', `/terrain/paiements-mobile/${p.reference}`, tSup);
  assert.ok((await prisma.demandeCollecte.findUniqueOrThrow({ where: { id: dmDu } })).regleeLe);
  assert.equal(await credit(), creditAvantDu + 1000, 'le reste va au crédit');
  ok('montant libre depuis le terrain : passages faits réglés, le reste sur le crédit');
  await prisma.demandeCollecte.updateMany({ where: { menageId: menage.id, statut: { in: ['RECUE', 'PLANIFIEE'] } }, data: { statut: 'ANNULEE' } });

  // --- versements (payout) --------------------------------------------------------------------------------------
  assert.equal((await appel('GET', '/gestion/versements', tSup)).statut, 403, 'droit « paiements.verser » exigé');
  r = await appel('GET', '/gestion/versements', tAdmin);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.data.reel, true);
  assert.deepEqual(r.corps.data.solde, [
    { devise: 'CDF', montant: 150000 },
    { devise: 'USD', montant: 40.5 },
  ]);
  ok('versements : réservés au droit « paiements.verser » ; solde FlexPay par devise');

  // Remboursement du crédit d'un abonné : le crédit baisse tout de suite.
  const avant = await credit();
  const source1 = 'essai-' + Date.now();
  const dem = { source: source1, beneficiaire: 'ABONNE', menageId: menage.id, montant: 10_000, devise: 'CDF', motif: 'TEST FX remboursement', rembourseCredit: true };
  r = await appel('POST', '/gestion/versements', tAdmin, dem);
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const v1 = r.corps.data.id as string;
  assert.equal(await credit(), avant - 10_000);
  let v = await prisma.versement.findUniqueOrThrow({ where: { id: v1 } });
  assert.deepEqual([v.statut, v.telephone], ['EN_ATTENTE', TEL.menage]);
  // Double clic : même clé, refusé, pas d'envoi.
  const envois = envoisPayout;
  r = await appel('POST', '/gestion/versements', tAdmin, dem);
  assert.equal(r.statut, 409);
  assert.equal(envoisPayout, envois, 'rien n’est renvoyé à FlexPay');
  // FlexPay confirme : versé.
  versementsFlex.get(v.flexpayOrderNumber!)!.status = '0';
  await rappel('/webhooks/flexpay/payout', { reference: v.reference, orderNumber: v.flexpayOrderNumber });
  v = await prisma.versement.findUniqueOrThrow({ where: { id: v1 } });
  assert.equal(v.statut, 'VERSE');
  ok('remboursement : crédit débité, une seule fois même sur double clic, versé après vérification');

  // Échec FlexPay : le crédit est rendu.
  r = await appel('POST', '/gestion/versements', tAdmin, { ...dem, source: source1 + '-b', montant: 5000 });
  const v2 = await prisma.versement.findUniqueOrThrow({ where: { id: r.corps.data.id } });
  versementsFlex.get(v2.flexpayOrderNumber!)!.status = '1';
  r = await appel('POST', `/gestion/versements/${v2.id}/verifier`, tAdmin, {});
  assert.equal(r.corps.data.statut, 'ECHEC');
  assert.equal(await credit(), avant - 10_000, 'crédit rendu après un échec');
  // Solde insuffisant (0XX2) ou lettre O : refusé tout de suite, crédit rendu.
  prochainPayout = 'OXX2';
  r = await appel('POST', '/gestion/versements', tAdmin, { ...dem, source: source1 + '-c', montant: 1000 });
  assert.equal(r.corps.data.statut, 'ECHEC');
  assert.match(r.corps.data.message, /Solde marchand insuffisant/);
  assert.equal(await credit(), avant - 10_000);
  ok('échec (vérification ou code 0XX2/OXX2) : crédit rendu, motif lisible');

  // Délai dépassé : incertain, jamais renvoyé ; une personne tranche.
  prochainPayout = 'delai';
  r = await appel('POST', '/gestion/versements', tAdmin, { source: source1 + '-d', beneficiaire: 'PERSONNEL', personnelId: ebo.id, montant: 15, devise: 'USD', motif: 'TEST FX prime' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const v4 = r.corps.data.id as string;
  assert.equal(r.corps.data.statut, 'INCERTAIN');
  prochainPayout = '0XX0';
  const envois2 = envoisPayout;
  await rattraperVersements();
  await appel('POST', `/gestion/versements/${v4}/verifier`, tAdmin, {});
  assert.equal(envoisPayout, envois2, 'un versement incertain n’est jamais renvoyé');
  assert.equal((await prisma.versement.findUniqueOrThrow({ where: { id: v4 } })).statut, 'INCERTAIN');
  // Nouvelle demande pour la même source : refusée tant qu'il est incertain.
  r = await appel('POST', '/gestion/versements', tAdmin, { source: source1 + '-d', beneficiaire: 'PERSONNEL', personnelId: ebo.id, montant: 15, devise: 'USD', motif: 'TEST FX prime' });
  assert.equal(r.statut, 409);
  r = await appel('POST', `/gestion/versements/${v4}/cloturer`, tAdmin, { statut: 'VERSE' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal((await prisma.versement.findUniqueOrThrow({ where: { id: v4 } })).statut, 'VERSE');
  r = await appel('POST', `/gestion/versements/${v1}/cloturer`, tAdmin, { statut: 'ECHEC' });
  assert.equal(r.statut, 409, 'seul un versement incertain se clôt à la main');
  ok('délai dépassé : « incertain », jamais renvoyé, clôturé à la main après vérification chez FlexPay');

  // Numéro changé il y a moins de 48 h : refusé.
  await prisma.personnel.update({ where: { id: ebo.id }, data: { telephoneModifieLe: new Date() } });
  r = await appel('POST', '/gestion/versements', tAdmin, { source: source1 + '-e', beneficiaire: 'PERSONNEL', personnelId: ebo.id, montant: 5000, devise: 'CDF', motif: 'TEST FX prime' });
  assert.equal(r.statut, 409, JSON.stringify(r.corps));
  // Tiers : numéro au format +243 exigé.
  r = await appel('POST', '/gestion/versements', tAdmin, { source: source1 + '-f', beneficiaire: 'AUTRE', nom: 'Fournisseur', telephone: '0812345678', montant: 5000, devise: 'CDF', motif: 'TEST FX tiers' });
  assert.equal(r.statut, 400);
  ok('numéro changé depuis moins de 48 h : versement refusé ; numéro d’un tiers au format +243');

  // --- fonds de l'équipe : demandes du terrain, décisions, paiements ---------------------------------------
  await prisma.personnel.update({ where: { id: ebo.id }, data: { telephoneModifieLe: null } });
  const tEbo = tEboPaie; // une seule session : l'envoi de codes est limité par numéro
  r = await appel('GET', '/terrain/fonds', tEbo);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.data.elements.length, 0);
  const demande = (corps: object) => appel('POST', '/terrain/fonds', tEbo, corps);
  r = await demande({ categorie: 'CARBURANT', montant: 20_000, devise: 'CDF', motif: 'Plein du tricycle TEST FX' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const df1 = r.corps.data.id as string;
  assert.match(r.corps.data.reference, /^DF-\d{4}$/);
  const df2 = (await demande({ categorie: 'REPARATION', montant: 15, devise: 'USD', motif: 'Chambre à air TEST FX' })).corps.data.id as string;
  const df3 = (await demande({ categorie: 'MATERIEL', montant: 10_000, devise: 'CDF', motif: 'Gants TEST FX' })).corps.data.id as string;
  assert.equal((await demande({ categorie: 'AUTRE', montant: 1000, devise: 'CDF', motif: 'Encore TEST FX' })).statut, 409, 'trois demandes en attente au plus');
  assert.equal((await appel('POST', `/terrain/fonds/${df3}/annuler`, tEbo, {})).statut, 200);
  assert.equal((await appel('POST', `/terrain/fonds/${df3}/annuler`, tEbo, {})).statut, 409);
  ok('terrain : demande de fonds (catégorie, montant, motif), trois en attente au plus, annulable avant décision');

  assert.equal((await appel('GET', '/gestion/fonds', tSup)).statut, 403, 'décider exige « paiements.verser »');
  r = await appel('GET', '/gestion/fonds?statut=DEMANDEE', tAdmin);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.ok(r.corps.data.aTraiter >= 2);
  assert.ok(await prisma.activite.findFirst({ where: { domaine: 'paiements', action: 'Demande de fonds' } }), 'notification au back-office');

  // Espèces, montant corrigé.
  r = await appel('POST', `/gestion/fonds/${df1}/accorder`, tAdmin, { mode: 'ESPECES', montant: 15_000, reponse: 'Demi-plein suffit' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  let df = await prisma.demandeFonds.findUniqueOrThrow({ where: { id: df1 } });
  assert.deepEqual([df.statut, df.montant, df.modePaiement], ['PAYEE', 15_000, 'ESPECES']);
  assert.equal((await appel('POST', `/gestion/fonds/${df1}/accorder`, tAdmin, { mode: 'ESPECES' })).statut, 409, 'pas payé deux fois');
  ok('accordée en espèces avec un montant corrigé : payée une seule fois');

  // Mobile Money : un versement FlexPay sur le numéro de l'agent ; payée quand FlexPay confirme.
  r = await appel('POST', `/gestion/fonds/${df2}/accorder`, tAdmin, { mode: 'MOBILE_MONEY' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  let vf = await prisma.versement.findFirstOrThrow({ where: { demandeFondsId: df2 } });
  assert.deepEqual([vf.telephone, vf.montant, vf.devise, vf.statut], [TEL.ebo, 15, 'USD', 'EN_ATTENTE']);
  assert.equal((await prisma.demandeFonds.findUniqueOrThrow({ where: { id: df2 } })).statut, 'ACCORDEE');
  assert.equal((await appel('POST', `/gestion/fonds/${df2}/accorder`, tAdmin, { mode: 'ESPECES' })).statut, 409, 'versement en cours : rien d’autre');
  versementsFlex.get(vf.flexpayOrderNumber!)!.status = '0';
  await appel('POST', `/gestion/versements/${vf.id}/verifier`, tAdmin, {});
  df = await prisma.demandeFonds.findUniqueOrThrow({ where: { id: df2 } });
  assert.equal(df.statut, 'PAYEE');
  r = await appel('GET', '/terrain/fonds', tEbo);
  assert.equal(r.corps.data.elements.find((x: any) => x.id === df2).statut, 'PAYEE');
  ok('accordée par Mobile Money : versement FlexPay au numéro de l’agent, payée à la confirmation');

  // Échec Mobile Money : reste accordée, payée ensuite en espèces.
  const df4 = (await demande({ categorie: 'TRANSPORT', montant: 5000, devise: 'CDF', motif: 'Taxi-moto TEST FX' })).corps.data.id as string;
  await appel('POST', `/gestion/fonds/${df4}/accorder`, tAdmin, { mode: 'MOBILE_MONEY' });
  vf = await prisma.versement.findFirstOrThrow({ where: { demandeFondsId: df4 } });
  versementsFlex.get(vf.flexpayOrderNumber!)!.status = '1';
  await appel('POST', `/gestion/versements/${vf.id}/verifier`, tAdmin, {});
  assert.equal((await prisma.demandeFonds.findUniqueOrThrow({ where: { id: df4 } })).statut, 'ACCORDEE');
  assert.equal((await appel('POST', `/gestion/fonds/${df4}/accorder`, tAdmin, { mode: 'ESPECES' })).statut, 200);
  assert.equal((await prisma.demandeFonds.findUniqueOrThrow({ where: { id: df4 } })).statut, 'PAYEE');
  ok('versement échoué : la demande reste accordée, puis payée en espèces');

  // Refus : motif obligatoire, visible par l'agent.
  const df5 = (await demande({ categorie: 'AVANCE_SALAIRE', montant: 100_000, devise: 'CDF', motif: 'Avance TEST FX' })).corps.data.id as string;
  assert.equal((await appel('POST', `/gestion/fonds/${df5}/refuser`, tAdmin, { reponse: '' })).statut, 400);
  assert.equal((await appel('POST', `/gestion/fonds/${df5}/refuser`, tAdmin, { reponse: 'Déjà une avance ce mois-ci' })).statut, 200);
  r = await appel('GET', '/terrain/fonds', tEbo);
  assert.equal(r.corps.data.elements.find((x: any) => x.id === df5).reponse, 'Déjà une avance ce mois-ci');
  ok('refus avec motif, que l’agent voit');

  // Numéro changé il y a moins de 48 h : rien ne part, la demande reste à décider.
  const df6 = (await demande({ categorie: 'CARBURANT', montant: 8000, devise: 'CDF', motif: 'Plein TEST FX' })).corps.data.id as string;
  await prisma.personnel.update({ where: { id: ebo.id }, data: { telephoneModifieLe: new Date() } });
  assert.equal((await appel('POST', `/gestion/fonds/${df6}/accorder`, tAdmin, { mode: 'MOBILE_MONEY' })).statut, 409);
  assert.equal((await prisma.demandeFonds.findUniqueOrThrow({ where: { id: df6 } })).statut, 'DEMANDEE');
  await prisma.personnel.update({ where: { id: ebo.id }, data: { telephoneModifieLe: null } });
  ok('numéro changé depuis moins de 48 h : refusé, la demande reste à décider');

  // Paiement décidé par la direction, sans demande.
  r = await appel('POST', '/gestion/fonds', tAdmin, { personnelId: ebo.id, categorie: 'PRIME', montant: 25, devise: 'USD', motif: 'Prime de fin d’année TEST FX', mode: 'MOBILE_MONEY' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  df = await prisma.demandeFonds.findUniqueOrThrow({ where: { id: r.corps.data.id } });
  assert.deepEqual([df.origine, df.statut], ['GESTION', 'ACCORDEE']);
  const admin = await prisma.personnel.findUniqueOrThrow({ where: { telephone: TEL.admin } });
  r = await appel('POST', '/gestion/fonds', tAdmin, { personnelId: admin.id, categorie: 'PRIME', montant: 25, devise: 'USD', motif: 'TEST FX soi-même', mode: 'ESPECES' });
  assert.equal(r.statut, 403, 'on ne se paie pas soi-même');
  ok('paiement décidé par la direction (prime) ; jamais à soi-même');

  // Rappel payout sans secret : refusé.
  assert.equal((await rappel('/webhooks/flexpay/payout', { reference: 'VS-0001' }, 'faux')).statut, 401);
  ok('rappel payout : secret exigé');

  console.log('\nFlexPay (paiements et versements) : tout est bon.');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
