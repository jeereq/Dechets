import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';
import { amorcer } from '../src/services/amorcage.js';

/**
 * Roles (administrateur au-dessus du superviseur), mots de passe et reinitialisation,
 * de bout en bout contre une vraie base. Les comptes de test sont crees puis supprimes.
 */
const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, payload?: unknown, jeton?: string) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() as any };
};
const ok = (m: string) => console.log('  ok  ' + m);

const TEL_ADMIN = '+243819000001';
const TEL_SUP = '+243819000002';
const TEL_EBOUEUR = '+243819000003';
const TEL_INCONNU = '+243819000099';
const TEL_AMORCE = '+243819000004';
const tels = [TEL_ADMIN, TEL_SUP, TEL_EBOUEUR, TEL_INCONNU, TEL_AMORCE];
const nettoyer = async () => {
  await prisma.identifiant.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: tels } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: tels } } });
};
await nettoyer();

const admin = await prisma.personnel.create({ data: { nom: 'Test Admin', telephone: TEL_ADMIN, poste: 'ADMIN' } });
const sup = await prisma.personnel.create({ data: { nom: 'Test Superviseur', telephone: TEL_SUP, poste: 'SUPERVISEUR' } });
const ebou = await prisma.personnel.create({ data: { nom: 'Test Eboueur', telephone: TEL_EBOUEUR, poste: 'EBOUEUR' } });

async function parCode(telephone: string, objet: 'connexion' | 'reinit' = 'connexion') {
  const url = objet === 'connexion' ? '/auth/code' : '/auth/mot-de-passe/oublie';
  const r = await appel('POST', url, { telephone });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps.data.codeDeTest as string | undefined;
}
async function sessionParCode(telephone: string) {
  await prisma.codeConnexion.deleteMany({ where: { telephone } }); // evite l'attente entre deux codes
  const code = await parCode(telephone);
  const r = await appel('POST', '/auth/verifier', { telephone, code, espace: 'PERSONNEL' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps.data.jeton as string;
}

try {
  // --- 1. roles ---------------------------------------------------------------
  const tAdmin = await sessionParCode(TEL_ADMIN);
  const tSup = await sessionParCode(TEL_SUP);
  let r = await appel('GET', '/gestion/tableau', undefined, tAdmin);
  assert.equal(r.statut, 200); ok('administrateur : accede au back-office (passe partout)');

  r = await appel('PUT', '/gestion/reglages', { passages_par_semaine: '1' }, tSup);
  assert.equal(r.statut, 403); ok('superviseur : ne modifie pas les reglages');
  r = await appel('PUT', '/gestion/reglages', { passages_par_semaine: '1' }, tAdmin);
  assert.equal(r.statut, 200); ok('administrateur : modifie les reglages');
  r = await appel('GET', '/gestion/reglages', undefined, tSup);
  assert.equal(r.statut, 200); ok('superviseur : lit les reglages');

  r = await appel('POST', '/gestion/personnel', { nom: 'Autre Superviseur', telephone: '+243819000050', poste: 'SUPERVISEUR' }, tSup);
  assert.equal(r.statut, 403); ok('superviseur : ne cree pas de compte de direction');
  r = await appel('POST', '/gestion/personnel', { nom: 'Nouveau Chauffeur', telephone: '+243819000051', poste: 'CHAUFFEUR' }, tSup);
  assert.equal(r.statut, 403); ok('superviseur : voit le personnel mais ne cree personne (reserve a la direction)');
  r = await appel('POST', '/gestion/personnel', { nom: 'Nouveau Chauffeur', telephone: '+243819000051', poste: 'CHAUFFEUR' }, tAdmin);
  assert.equal(r.statut, 201); ok('administrateur : cree un chauffeur');
  await prisma.personnel.deleteMany({ where: { telephone: '+243819000051' } });
  r = await appel('PATCH', `/gestion/personnel/${admin.id}`, { actif: false }, tSup);
  assert.equal(r.statut, 403); ok('superviseur : ne touche pas a un administrateur');
  r = await appel('PATCH', `/gestion/personnel/${ebou.id}`, { poste: 'ADMIN' }, tSup);
  assert.equal(r.statut, 403); ok('superviseur : ne promeut personne administrateur');
  r = await appel('PATCH', `/gestion/personnel/${sup.id}`, { poste: 'RECOUVREMENT' }, tAdmin);
  assert.equal(r.statut, 200); ok('administrateur : change le poste d\'un superviseur');
  await prisma.personnel.update({ where: { id: sup.id }, data: { poste: 'SUPERVISEUR' } });
  r = await appel('PATCH', `/gestion/personnel/${admin.id}`, { actif: false }, tAdmin);
  assert.equal(r.statut, 409); ok('administrateur : ne se desactive pas lui-meme');

  r = await appel('GET', '/terrain/moi', undefined, tAdmin);
  assert.equal(r.statut, 200); assert.equal(r.corps.data.peutEncaisser, true); ok('administrateur : application de terrain ouverte, peut encaisser');

  // --- 2. mot de passe : definition et connexion --------------------------------
  r = await appel('POST', '/auth/connexion', { telephone: TEL_EBOUEUR, motDePasse: 'Secret123' });
  assert.equal(r.statut, 401); ok('sans mot de passe defini : connexion refusee');
  const tEbou = await sessionParCode(TEL_EBOUEUR);
  r = await appel('GET', '/moi', undefined, tEbou);
  assert.equal(r.corps.data.motDePasseDefini, false);

  for (const faible of ['court1', 'longmotdepasse', '123456789']) {
    r = await appel('PUT', '/auth/mot-de-passe', { motDePasse: faible }, tEbou);
    assert.equal(r.statut, 400, faible);
  }
  ok('mots de passe faibles refuses (court, sans chiffre, sans lettre)');

  r = await appel('PUT', '/auth/mot-de-passe', { motDePasse: 'Secret123' }, tEbou);
  assert.equal(r.statut, 200);
  const brut = await prisma.identifiant.findUniqueOrThrow({ where: { telephone: TEL_EBOUEUR } });
  assert.ok(brut.motDePasse.startsWith('scrypt$') && !brut.motDePasse.includes('Secret123'));
  ok('mot de passe defini, stocke sous forme d\'empreinte scrypt');
  r = await appel('GET', '/moi', undefined, tEbou);
  assert.equal(r.corps.data.motDePasseDefini, true);

  r = await appel('POST', '/auth/connexion', { telephone: TEL_EBOUEUR, motDePasse: 'Secret123', espace: 'PERSONNEL' });
  assert.equal(r.statut, 200); assert.equal(r.corps.data.type, 'PERSONNEL');
  r = await appel('GET', '/terrain/moi', undefined, r.corps.data.jeton);
  assert.equal(r.statut, 200); ok('connexion par mot de passe : session de personnel valide');

  r = await appel('POST', '/auth/connexion', { telephone: TEL_EBOUEUR, motDePasse: 'Secret123', espace: 'MENAGE' });
  assert.equal(r.statut, 401); ok('mot de passe juste mais pas d\'espace abonne : refuse');

  r = await appel('PUT', '/auth/mot-de-passe', { motDePasse: 'Nouveau456' }, tEbou);
  assert.equal(r.statut, 400); ok('changement sans l\'ancien mot de passe : refuse');
  r = await appel('PUT', '/auth/mot-de-passe', { motDePasse: 'Nouveau456', ancien: 'Secret123' }, tEbou);
  assert.equal(r.statut, 200); ok('changement avec l\'ancien mot de passe');
  r = await appel('POST', '/auth/connexion', { telephone: TEL_EBOUEUR, motDePasse: 'Secret123' });
  assert.equal(r.statut, 401);
  r = await appel('POST', '/auth/connexion', { telephone: TEL_EBOUEUR, motDePasse: 'Nouveau456' });
  assert.equal(r.statut, 200); ok('l\'ancien mot de passe ne marche plus, le nouveau oui');

  // --- 3. blocage apres cinq echecs ---------------------------------------------
  const messages = new Set<string>();
  for (let i = 0; i < 5; i += 1) {
    r = await appel('POST', '/auth/connexion', { telephone: TEL_EBOUEUR, motDePasse: 'mauvais' + i });
    assert.equal(r.statut, 401); messages.add(r.corps.erreur);
  }
  r = await appel('POST', '/auth/connexion', { telephone: TEL_INCONNU, motDePasse: 'mauvais1' });
  messages.add(r.corps.erreur);
  assert.equal(messages.size, 1); ok('meme message d\'echec pour un numero inconnu et un mauvais mot de passe');
  r = await appel('POST', '/auth/connexion', { telephone: TEL_EBOUEUR, motDePasse: 'Nouveau456' });
  assert.equal(r.statut, 429); ok('cinq echecs : numero bloque, meme avec le bon mot de passe');

  // --- 4. reinitialisation ------------------------------------------------------
  await prisma.codeConnexion.deleteMany({ where: { telephone: TEL_EBOUEUR } });
  const codeLogin = await parCode(TEL_EBOUEUR);
  r = await appel('POST', '/auth/mot-de-passe/reinitialiser', { telephone: TEL_EBOUEUR, code: codeLogin, motDePasse: 'Reinit789' });
  assert.equal(r.statut, 401); ok('un code de connexion ne sert pas a reinitialiser');

  await prisma.codeConnexion.deleteMany({ where: { telephone: TEL_EBOUEUR } });
  const codeReinit = await parCode(TEL_EBOUEUR, 'reinit');
  assert.ok(codeReinit);
  r = await appel('POST', '/auth/verifier', { telephone: TEL_EBOUEUR, code: codeReinit });
  assert.equal(r.statut, 401); ok('un code de reinitialisation ne sert pas a se connecter');
  r = await appel('POST', '/auth/mot-de-passe/reinitialiser', { telephone: TEL_EBOUEUR, code: codeReinit, motDePasse: 'faible' });
  assert.equal(r.statut, 400);
  r = await appel('POST', '/auth/mot-de-passe/reinitialiser', { telephone: TEL_EBOUEUR, code: codeReinit, motDePasse: 'Reinit789' });
  assert.equal(r.statut, 200); ok('reinitialisation avec le bon code (un mot de passe faible n\'a pas brule le code)');
  r = await appel('POST', '/auth/mot-de-passe/reinitialiser', { telephone: TEL_EBOUEUR, code: codeReinit, motDePasse: 'Reinit789' });
  assert.equal(r.statut, 401); ok('le code ne sert qu\'une fois');

  r = await appel('POST', '/auth/connexion', { telephone: TEL_EBOUEUR, motDePasse: 'Reinit789', espace: 'PERSONNEL' });
  assert.equal(r.statut, 200); ok('apres reinitialisation : blocage leve, connexion avec le nouveau mot de passe');

  // un numero inconnu recoit la meme reponse, sans SMS ni code
  r = await appel('POST', '/auth/mot-de-passe/oublie', { telephone: TEL_INCONNU });
  assert.equal(r.statut, 200); assert.equal(r.corps.data.envoye, true); assert.equal(r.corps.data.codeDeTest, undefined);
  assert.equal(await prisma.codeConnexion.count({ where: { telephone: TEL_INCONNU } }), 0);
  ok('mot de passe oublie : meme reponse pour un numero sans compte, aucun code cree');

  // --- 5. mot de passe de l'administrateur defini par variable d'environnement -----
  const avant = { tel: process.env.ADMIN_TELEPHONE, mdp: process.env.ADMIN_MOT_DE_PASSE };
  const muet = { info: () => {}, warn: () => {} };
  try {
    process.env.ADMIN_TELEPHONE = TEL_AMORCE;
    process.env.ADMIN_MOT_DE_PASSE = 'faible';
    await amorcer(muet);
    assert.equal(await prisma.identifiant.count({ where: { telephone: TEL_AMORCE } }), 0);
    ok('ADMIN_MOT_DE_PASSE trop faible : ignore');

    process.env.ADMIN_MOT_DE_PASSE = 'Amorce2026';
    await amorcer(muet);
    r = await appel('POST', '/auth/connexion', { telephone: TEL_AMORCE, motDePasse: 'Amorce2026', espace: 'PERSONNEL' });
    assert.equal(r.statut, 200);
    const compte = await prisma.personnel.findUniqueOrThrow({ where: { telephone: TEL_AMORCE } });
    assert.equal(compte.poste, 'ADMIN');
    ok('ADMIN_MOT_DE_PASSE : l\'administrateur cree au demarrage se connecte avec');

    // un mot de passe change ensuite dans l'application n'est pas ecrase au redemarrage
    const tAmorce = r.corps.data.jeton as string;
    r = await appel('PUT', '/auth/mot-de-passe', { motDePasse: 'Change2026x', ancien: 'Amorce2026' }, tAmorce);
    assert.equal(r.statut, 200);
    await amorcer(muet);
    r = await appel('POST', '/auth/connexion', { telephone: TEL_AMORCE, motDePasse: 'Change2026x', espace: 'PERSONNEL' });
    assert.equal(r.statut, 200);
    r = await appel('POST', '/auth/connexion', { telephone: TEL_AMORCE, motDePasse: 'Amorce2026', espace: 'PERSONNEL' });
    assert.equal(r.statut, 401);
    ok('redemarrage : le mot de passe change dans l\'application n\'est pas ecrase');
  } finally {
    if (avant.tel === undefined) delete process.env.ADMIN_TELEPHONE; else process.env.ADMIN_TELEPHONE = avant.tel;
    if (avant.mdp === undefined) delete process.env.ADMIN_MOT_DE_PASSE; else process.env.ADMIN_MOT_DE_PASSE = avant.mdp;
  }

  console.log('\nAuth : tout est passe.');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
