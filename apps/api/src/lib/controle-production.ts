/**
 * Ce qui manque avant d'ouvrir la plateforme au public : chaque point dit s'il bloque l'ouverture
 * (personne ne pourrait se connecter, ou une faille) ou s'il faut seulement y penser (service simulé).
 * Ne renvoie jamais la valeur d'un secret.
 */
export interface PointControle {
  niveau: 'bloquant' | 'attention' | 'ok';
  sujet: string;
  message: string;
}

type Env = Record<string, string | number | boolean | undefined>;

const vide = (v: unknown) => v === undefined || v === null || String(v).trim() === '';
const local = (v: unknown) => /localhost|127\.0\.0\.1/.test(String(v ?? ''));
const DEV_JWT = 'cle-de-developpement-benime-a-ne-pas-utiliser-en-production';

export function controlerConfiguration(e: Env): PointControle[] {
  const points: PointControle[] = [];
  const ajouter = (niveau: PointControle['niveau'], sujet: string, message: string) => points.push({ niveau, sujet, message });

  // Mode
  if (e.NODE_ENV !== 'production') {
    ajouter('bloquant', 'Mode', 'NODE_ENV doit valoir « production » : sinon l’API renvoie les codes SMS de test à quiconque les demande.');
  } else ajouter('ok', 'Mode', 'production');

  // Sessions
  const jwt = String(e.JWT_SECRET ?? '');
  if (vide(jwt) || jwt === DEV_JWT) ajouter('bloquant', 'Sessions', 'JWT_SECRET manque : générez 48 octets aléatoires.');
  else if (jwt.length < 32) ajouter('bloquant', 'Sessions', 'JWT_SECRET est trop court (32 caractères au moins).');
  else ajouter('ok', 'Sessions', `JWT_SECRET présent (${jwt.length} caractères)`);

  // Base
  if (local(e.DATABASE_URL)) ajouter('attention', 'Base de données', 'DATABASE_URL pointe vers cette machine : est-ce bien la base de production ?');
  else ajouter('ok', 'Base de données', 'DATABASE_URL renseignée');

  // Site et CORS
  const origines = String(e.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  const site = String(e.SITE_URL ?? '').replace(/\/$/, '');
  if (origines.length === 0 || origines.every(local)) {
    ajouter('bloquant', 'Site', 'CORS_ORIGINS ne contient que localhost : le site en ligne ne pourra pas appeler l’API.');
  } else if (site && !local(site) && !origines.includes(site)) {
    ajouter('attention', 'Site', `CORS_ORIGINS ne contient pas SITE_URL (${site}).`);
  } else ajouter('ok', 'Site', `origines autorisées : ${origines.join(', ')}`);
  if (vide(site) || local(site)) ajouter('attention', 'Site', 'SITE_URL est encore localhost : le retour après un paiement par carte échouera.');
  if (vide(String(e.REVALIDATION_SECRET ?? ''))) ajouter('attention', 'Site', 'REVALIDATION_SECRET est vide : une actualité ou un tarif publié met jusqu’à une minute à apparaître sur le site (mettre la même valeur sur Vercel).');
  for (const o of origines.filter((x) => !local(x) && !x.startsWith('https://'))) {
    ajouter('attention', 'Site', `${o} n’est pas en https.`);
  }

  // SMS : sans lui, personne ne reçoit de code de connexion.
  const sms = String(e.SMS_PROVIDER ?? 'mock');
  if (sms === 'mock') ajouter('bloquant', 'SMS', 'SMS_PROVIDER vaut « mock » : aucun SMS ne part, personne ne peut se connecter par code.');
  else {
    const manquants = ['SMS_API_URL', 'SMS_API_ID', 'SMS_API_KEY'].filter((k) => vide(e[k]));
    if (manquants.length) ajouter('bloquant', 'SMS', `${sms} : il manque ${manquants.join(', ')}.`);
    else ajouter('ok', 'SMS', `${sms}, expéditeur ${e.SMS_SENDER_ID ?? 'BENIMECONGO'} (à faire valider chez le fournisseur)`);
  }

  // FlexPay payin : sans lui, les recharges en ligne ne marchent pas (les espèces, si).
  const rappel = !vide(e.FLEXPAY_CALLBACK_URL) ? String(e.FLEXPAY_CALLBACK_URL) : !vide(e.API_PUBLIC_URL) ? `${String(e.API_PUBLIC_URL).replace(/\/$/, '')}/webhooks/flexpay` : '';
  const flexManquants = ['FLEXPAY_MERCHANT', 'FLEXPAY_TOKEN', 'FLEXPAY_CALLBACK_SECRET'].filter((k) => vide(e[k]));
  if (!rappel) flexManquants.push('API_PUBLIC_URL (ou FLEXPAY_CALLBACK_URL)');
  if (flexManquants.length) {
    ajouter('attention', 'Paiements en ligne', `FlexPay incomplet (${flexManquants.join(', ')}) : seuls les encaissements en espèces et les virements fonctionnent.`);
  } else if (local(rappel) || !rappel.startsWith('https://')) {
    ajouter('bloquant', 'Paiements en ligne', 'L’adresse de rappel FlexPay doit être l’adresse https publique de l’API (API_PUBLIC_URL).');
  } else ajouter('ok', 'Paiements en ligne', 'FlexPay configuré (faire un paiement réel de 500 FC avant d’ouvrir)');

  // FlexPay payout : versements (remboursements, paiements sur Mobile Money).
  const payout = ['FLEXPAY_PAYOUT_BASE_URL', 'FLEXPAY_PAYOUT_USERNAME', 'FLEXPAY_PAYOUT_PASSWORD', 'FLEXPAY_PAYOUT_MERCHANT'];
  const payoutManquants = payout.filter((k) => vide(e[k]));
  if (payoutManquants.length === payout.length) ajouter('attention', 'Versements', 'FlexPay payout absent : les versements du back-office sont simulés (aucun argent ne part).');
  else if (payoutManquants.length) ajouter('bloquant', 'Versements', `FlexPay payout incomplet : il manque ${payoutManquants.join(', ')}.`);
  else if (!String(e.FLEXPAY_PAYOUT_BASE_URL).startsWith('https://')) ajouter('bloquant', 'Versements', 'FLEXPAY_PAYOUT_BASE_URL doit commencer par https://');
  else ajouter('ok', 'Versements', 'FlexPay payout configuré (faire un petit versement réel vers un téléphone de l’équipe)');

  // Images
  const cloud = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].filter((k) => vide(e[k]));
  if (cloud.length === 3) ajouter('attention', 'Images', 'Cloudinary absent : l’envoi de photos depuis le back-office est désactivé.');
  else if (cloud.length) ajouter('attention', 'Images', `Cloudinary incomplet : il manque ${cloud.join(', ')}.`);
  else ajouter('ok', 'Images', 'Cloudinary configuré');

  // WhatsApp
  if (String(e.WHATSAPP_PROVIDER ?? 'mock') === 'mock') ajouter('attention', 'WhatsApp', 'simulé : les alertes partent seulement par SMS.');
  else ajouter('ok', 'WhatsApp', String(e.WHATSAPP_PROVIDER));

  // Premier administrateur
  if (vide(e.ADMIN_TELEPHONE)) ajouter('attention', 'Administrateur', 'ADMIN_TELEPHONE absent : sans compte existant, personne ne peut entrer dans le back-office.');
  else ajouter('ok', 'Administrateur', 'ADMIN_TELEPHONE renseigné');

  return points;
}
