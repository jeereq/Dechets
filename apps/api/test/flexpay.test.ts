import assert from 'node:assert/strict';

/**
 * Client FlexPay, sans réseau : un faux FlexPay répond comme la documentation (Corporate v2.0,
 * Vérification v2.0, Payout v1.03). Rien de réel n'est payé ni versé.
 */
process.env.DATABASE_URL ??= 'postgresql://essai:essai@localhost:5432/essai';
process.env.JWT_SECRET ??= '0123456789012345678901234567890123456789';
Object.assign(process.env, {
  FLEXPAY_MERCHANT: 'BENIME',
  FLEXPAY_TOKEN: 'jeton-payin',
  API_PUBLIC_URL: 'https://api.benime.cd',
  FLEXPAY_CALLBACK_SECRET: 'secret-rappel',
  FLEXPAY_PAYOUT_BASE_URL: 'https://payout.flexpay.test:8443',
  FLEXPAY_PAYOUT_USERNAME: 'benime',
  FLEXPAY_PAYOUT_PASSWORD: 'mot-de-passe',
  FLEXPAY_PAYOUT_MERCHANT: 'BENIME_PAYOUT',
});
const f = await import('../src/services/flexpay.js');
const ok = (m: string) => console.log('  ok  ' + m);

type Appel = { url: string; methode: string; entetes: Record<string, string>; corps: any };
let appels: Appel[] = [];
let repondre: (a: Appel) => { status?: number; corps?: unknown; texte?: string; erreur?: Error } = () => ({ corps: {} });
globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
  const a: Appel = {
    url: String(url),
    methode: init?.method ?? 'GET',
    entetes: Object.fromEntries(Object.entries((init?.headers as Record<string, string>) ?? {}).map(([k, v]) => [k.toLowerCase(), v])),
    corps: init?.body ? JSON.parse(String(init.body)) : null,
  };
  appels.push(a);
  const r = repondre(a);
  if (r.erreur) throw r.erreur;
  return new Response(r.texte ?? JSON.stringify(r.corps ?? {}), { status: r.status ?? 200 });
}) as typeof fetch;
const remettre = () => {
  appels = [];
};

// --- formats ------------------------------------------------------------------------------------
assert.equal(f.telephoneFlexpay('+243 812 345 678'), '243812345678');
assert.equal(f.telephoneFlexpay('0812345678'), '243812345678');
assert.equal(f.montantFlexpay(15000.4, 'CDF'), '15000');
assert.equal(f.montantFlexpay(12.5, 'USD'), '12.50');
ok('numéro « 243… » et montant en chaîne (entier en CDF, 2 décimales en USD)');

// --- payin Mobile Money ---------------------------------------------------------------------------------
repondre = () => ({ corps: { code: '0', message: 'Transaction envoyée', orderNumber: 'ORD-1' } });
let r = await f.demanderPaiementMobile({ reference: 'PM-0001', montant: 15000, devise: 'CDF', telephone: '+243812345678' });
assert.deepEqual([r.issue, r.orderNumber], ['envoyee', 'ORD-1']);
const a = appels[0]!;
assert.equal(a.url, 'https://corporateapi.flexpay.cd/api/rest/v1/paymentService');
assert.equal(a.entetes.authorization, 'Bearer jeton-payin');
assert.deepEqual(
  { merchant: a.corps.merchant, type: a.corps.type, phone: a.corps.phone, reference: a.corps.reference, amount: a.corps.amount, currency: a.corps.currency },
  { merchant: 'BENIME', type: '1', phone: '243812345678', reference: 'PM-0001', amount: '15000', currency: 'CDF' },
);
assert.equal(a.corps.callback_url, 'https://api.benime.cd/webhooks/flexpay?cle=secret-rappel');
ok('payin Mobile Money : adresse, champs et rappel de la documentation');

remettre();
repondre = () => ({ corps: { code: '1', message: 'Numéro invalide' } });
r = await f.demanderPaiementMobile({ reference: 'PM-0002', montant: 1000, devise: 'CDF', telephone: '+243812345678' });
assert.equal(r.issue, 'refusee');
repondre = () => ({ erreur: Object.assign(new Error('délai'), { name: 'TimeoutError' }) });
r = await f.demanderPaiementMobile({ reference: 'PM-0003', montant: 1000, devise: 'CDF', telephone: '+243812345678' });
assert.equal(r.issue, 'incertaine', 'un délai dépassé n’est pas un échec');
repondre = () => ({ status: 502, texte: '<html>Bad gateway</html>' });
r = await f.demanderPaiementMobile({ reference: 'PM-0004', montant: 1000, devise: 'CDF', telephone: '+243812345678' });
assert.equal(r.issue, 'incertaine', 'une page d’erreur n’est pas un refus');
ok('payin : refus clair = échec ; délai ou réponse illisible = incertain');

// --- payin carte -----------------------------------------------------------------------------------------
remettre();
repondre = () => ({ corps: { code: '0', orderNumber: 'ORD-C', url: 'https://flexpay.test/gwvisa/ORD-C' } });
r = await f.demanderPaiementCarte({ reference: 'PM-0005', montant: 12.5, devise: 'USD', retour: 'https://benime.cd/fr/espace#credit' });
assert.deepEqual([r.issue, r.url], ['envoyee', 'https://flexpay.test/gwvisa/ORD-C']);
const c = appels[0]!.corps;
assert.deepEqual([c.type, c.amount, c.currency, c.phone], ['2', '12.50', 'USD', undefined]);
assert.equal(c.approve_url, 'https://benime.cd/fr/espace?paiement=PM-0005&statut=ok#credit');
assert.ok(c.cancel_url.includes('statut=annule') && c.decline_url.includes('statut=refuse'));
ok('payin carte : type 2, sans numéro, pages de retour vers l’espace de l’abonné');

// --- vérification -----------------------------------------------------------------------------------------
const statut = (s: string) => ({ corps: { code: '0', transaction: { status: s, reference: 'PM-0001', amount: '15000.0', currency: 'CDF', channel: 'mpesa' } } });
remettre();
repondre = () => statut('0');
let v = await f.verifierTransaction('ORD-1');
assert.deepEqual([v.etat, v.reference, v.montant, v.devise], ['RECU', 'PM-0001', 15000, 'CDF']);
assert.equal(appels[0]!.url, 'https://apicheck.flexpaie.com/api/rest/v1/check/ORD-1');
for (const [s, e] of [['1', 'ECHEC'], ['2', 'EN_ATTENTE'], ['3', 'ECHEC'], ['4', 'ECHEC'], ['5', 'ECHEC']] as const) {
  repondre = () => statut(s);
  assert.equal((await f.verifierTransaction('ORD-1')).etat, e, `statut ${s}`);
}
repondre = () => ({ corps: { code: '1', message: 'Aucune transaction', transaction: null } });
assert.equal((await f.verifierTransaction('ORD-1')).etat, 'EN_ATTENTE', '« code 1 » et transaction vide : inconnue pour l’instant');
repondre = () => ({ erreur: new Error('réseau') });
assert.equal((await f.verifierTransaction('ORD-1')).etat, 'EN_ATTENTE');
ok('vérification : 0 payé ; 1, 3, 4, 5 échec ; 2, inconnue ou injoignable = en attente');

// --- payout -------------------------------------------------------------------------------------------------
f.oublierJetonPayout();
remettre();
let authentifications = 0;
repondre = (x) => {
  if (x.url.endsWith('/api/v1/auth/authenticate')) {
    authentifications++;
    return { corps: { code: '0', token: 'Bearer jeton-payout', expire_in: 3600 } };
  }
  if (x.url.endsWith('/api/rest/v1/pay')) return { corps: { code: '0', status: '0XX0', message: 'Success', orderNumber: 'PAY-1' } };
  return { corps: {} };
};
let p = await f.envoyerVersement({ reference: 'VS-0001', telephone: '+243812345678', montant: 28500, devise: 'CDF', description: 'Remboursement' });
assert.deepEqual([p.issue, p.orderNumber], ['envoyee', 'PAY-1']);
const pay = appels.find((x) => x.url.endsWith('/pay'))!;
assert.equal(pay.url, 'https://payout.flexpay.test:8443/api/rest/v1/pay');
assert.equal(pay.entetes.authorization, 'Bearer jeton-payout', '« Bearer » pas ajouté deux fois');
assert.deepEqual([pay.corps.merchant, pay.corps.type, pay.corps.customer, pay.corps.amount, pay.corps.currency], ['BENIME_PAYOUT', '1', '243812345678', '28500', 'CDF']);
assert.equal(pay.corps.callback_url, 'https://api.benime.cd/webhooks/flexpay/payout?cle=secret-rappel');
assert.equal(appels[0]!.corps.password, 'mot-de-passe');
await f.envoyerVersement({ reference: 'VS-0002', telephone: '+243812345678', montant: 10, devise: 'USD', description: 'x' });
assert.equal(authentifications, 1, 'le jeton est gardé en mémoire');
ok('payout : jeton (gardé, sans double « Bearer »), adresse et champs (customer, type 1)');

for (const [code, issue] of [['0XX1', 'refusee'], ['OXX2', 'refusee'], ['0XX3', 'refusee'], ['0XX5', 'refusee'], ['????', 'incertaine']] as const) {
  repondre = (x) => (x.url.endsWith('/pay') ? { corps: { code: '1', status: code, message: 'x' } } : { corps: { code: '0', token: 't', expire_in: 3600 } });
  p = await f.envoyerVersement({ reference: 'VS-0003', telephone: '+243812345678', montant: 1, devise: 'USD', description: 'x' });
  assert.equal(p.issue, issue, code);
}
assert.match(p.message, /x/);
repondre = (x) => (x.url.endsWith('/pay') ? { corps: { code: '1', status: 'OXX2' } } : { corps: { code: '0', token: 't', expire_in: 3600 } });
assert.match((await f.envoyerVersement({ reference: 'VS-0004', telephone: '+243812345678', montant: 1, devise: 'USD', description: 'x' })).message, /Solde marchand insuffisant/);
ok('payout : codes 0XX1 à 0XX5 (avec un zéro ou la lettre O) ; inconnu = incertain');

// Jeton refusé : renouvelé, un seul nouvel essai.
f.oublierJetonPayout();
authentifications = 0;
let essais = 0;
repondre = (x) => {
  if (x.url.endsWith('/authenticate')) {
    authentifications++;
    return { corps: { code: '0', token: `jeton-${authentifications}`, expire_in: 3600 } };
  }
  essais++;
  return essais === 1 ? { corps: { code: '1', status: '0XX4' } } : { corps: { code: '0', status: '0XX0', orderNumber: 'PAY-2' } };
};
p = await f.envoyerVersement({ reference: 'VS-0005', telephone: '+243812345678', montant: 1, devise: 'USD', description: 'x' });
assert.deepEqual([p.issue, essais, authentifications], ['envoyee', 2, 2]);
repondre = (x) => (x.url.endsWith('/authenticate') ? { corps: { code: '0', token: 't', expire_in: 3600 } } : { erreur: Object.assign(new Error('délai'), { name: 'TimeoutError' }) });
assert.equal((await f.envoyerVersement({ reference: 'VS-0006', telephone: '+243812345678', montant: 1, devise: 'USD', description: 'x' })).issue, 'incertaine');
ok('payout : jeton refusé renouvelé une seule fois ; délai dépassé = incertain (jamais un échec)');

// Vérification et solde : champs à la racine.
repondre = (x) => (x.url.includes('/check/') ? { corps: { code: '0', reference: 'VS-0001', status: '0', message: 'Success' } } : { corps: { code: '0', token: 't', expire_in: 3600 } });
assert.deepEqual(await f.verifierVersement('PAY-1'), { etat: 'VERSE', reference: 'VS-0001', message: 'Success' });
repondre = (x) => (x.url.includes('/check/') ? { corps: { code: '0', status: '1' } } : { corps: {} });
assert.equal((await f.verifierVersement('PAY-1')).etat, 'ECHEC');
repondre = (x) => (x.url.includes('/check/') ? { corps: { code: '1', message: 'introuvable' } } : { corps: {} });
assert.equal((await f.verifierVersement('PAY-1')).etat, 'EN_ATTENTE');
remettre();
repondre = () => ({ corps: { code: '0', balances: [{ currency: 'USD', amount: '10' }, { currency: 'CDF', amount: '5000' }] } });
assert.deepEqual(await f.lireSoldePayout(), [
  { devise: 'USD', montant: 10 },
  { devise: 'CDF', montant: 5000 },
]);
assert.equal(appels[0]!.url, 'https://payout.flexpay.test:8443/api/rest/v1/balance/BENIME_PAYOUT');
ok('payout : vérification (0 versé, 1 échoué, sinon en attente) et solde par devise');

console.log('\nClient FlexPay : tout est bon.');
