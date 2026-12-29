import assert from 'node:assert/strict';
import { controlerConfiguration } from '../src/lib/controle-production.js';

/** Le contrôle avant ouverture repère ce qui bloque, sans jamais afficher un secret. */
const ok = (m: string) => console.log('  ok  ' + m);
// Pour chaque sujet, le niveau le plus grave.
const niveaux = (e: Record<string, string>) => {
  const r: Record<string, string> = {};
  for (const p of controlerConfiguration(e)) {
    if (p.niveau !== 'ok' && r[p.sujet] !== 'bloquant') r[p.sujet] = p.niveau;
  }
  return r;
};

const dev = niveaux({ NODE_ENV: 'development', CORS_ORIGINS: 'http://localhost:3000', DATABASE_URL: 'postgresql://x@localhost/b' });
assert.equal(dev.Mode, 'bloquant');
assert.equal(dev.Sessions, 'bloquant');
assert.equal(dev.SMS, 'bloquant');
assert.equal(dev.Site, 'bloquant');
ok('une configuration de développement a quatre points bloquants');

const secret = 'x'.repeat(48);
const prod = {
  NODE_ENV: 'production',
  JWT_SECRET: secret,
  DATABASE_URL: 'postgresql://u:p@db.render.com/benime',
  CORS_ORIGINS: 'https://benime.cd,https://www.benime.cd',
  SITE_URL: 'https://benime.cd',
  REVALIDATION_SECRET: 'f3a9c0d4e5b6a7980123456789abcdef',
  SMS_PROVIDER: 'dream-digital',
  SMS_API_URL: 'https://papi.dream-digital.info/api/SendSms',
  SMS_API_ID: 'id',
  SMS_API_KEY: 'cle',
  FLEXPAY_MERCHANT: 'BENIME',
  FLEXPAY_TOKEN: 't',
  FLEXPAY_CALLBACK_URL: 'https://api.benime.cd/webhooks/flexpay',
  FLEXPAY_CALLBACK_SECRET: 's',
  FLEXPAY_PAYOUT_BASE_URL: 'https://payout.flexpay.cd:8443',
  FLEXPAY_PAYOUT_USERNAME: 'u',
  FLEXPAY_PAYOUT_PASSWORD: 'mot-de-passe-payout',
  FLEXPAY_PAYOUT_MERCHANT: 'BENIME',
  CLOUDINARY_CLOUD_NAME: 'c',
  CLOUDINARY_API_KEY: 'k',
  CLOUDINARY_API_SECRET: 's',
  ADMIN_TELEPHONE: '+243812345678',
};
assert.deepEqual(niveaux(prod), { WhatsApp: 'attention' });
ok('une configuration complète ne garde que WhatsApp à voir');

assert.equal(niveaux({ ...prod, SMS_API_KEY: '' }).SMS, 'bloquant');
assert.equal(niveaux({ ...prod, FLEXPAY_TOKEN: '' })['Paiements en ligne'], 'attention');
assert.equal(niveaux({ ...prod, FLEXPAY_CALLBACK_URL: 'http://localhost:4000/webhooks/flexpay' })['Paiements en ligne'], 'bloquant');
assert.equal(niveaux({ ...prod, FLEXPAY_PAYOUT_BASE_URL: '', FLEXPAY_PAYOUT_USERNAME: '', FLEXPAY_PAYOUT_PASSWORD: '', FLEXPAY_PAYOUT_MERCHANT: '' }).Versements, 'attention');
assert.equal(niveaux({ ...prod, FLEXPAY_PAYOUT_PASSWORD: '' }).Versements, 'bloquant');
assert.equal(niveaux({ ...prod, FLEXPAY_CALLBACK_URL: '', API_PUBLIC_URL: 'https://api.benime.cd' })['Paiements en ligne'], undefined);
assert.equal(niveaux({ ...prod, CORS_ORIGINS: 'https://autre.cd' }).Site, 'attention');
assert.equal(niveaux({ ...prod, JWT_SECRET: 'court' }).Sessions, 'bloquant');
ok('SMS incomplet, FlexPay manquant ou rappel local, CORS sans le site, secret court : repérés');

const texte = JSON.stringify(controlerConfiguration(prod));
for (const s of [secret, 'cle', prod.FLEXPAY_TOKEN + 'x', 'mot-de-passe-payout']) assert.ok(!texte.includes(s === 'cle' ? '"cle"' : s));
ok('aucun secret n’apparaît dans le compte rendu');
console.log('\nContrôle avant ouverture : tout est bon.');
