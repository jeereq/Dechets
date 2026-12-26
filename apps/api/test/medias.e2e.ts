import assert from 'node:assert/strict';

/** Images du site : signature Cloudinary, adresses acceptees, droits. Les secrets ci-dessous sont fictifs. */
process.env.CLOUDINARY_CLOUD_NAME = 'demo-benime';
process.env.CLOUDINARY_API_KEY = '123456789012345';
process.env.CLOUDINARY_API_SECRET = 'secret-de-test';

const { construireApp } = await import('../src/app.js');
const { prisma } = await import('../src/prisma.js');
const { signerParametres } = await import('../src/lib/cloudinary.js');
const ok = (m: string) => console.log('  ok  ' + m);

// Exemple de la documentation Cloudinary (« Generating authentication signatures »).
assert.equal(
  signerParametres({ eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: 1315060510 }, 'abcd'),
  'bfd09f95f331f558cbd1320e67aa8d488770583e',
);
ok('signature identique a l\'exemple de la documentation Cloudinary');

const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown, jeton?: string) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() as any };
};

const TEL = '+243819000010';
const TEL_EBOU = '+243819000011';
const nettoyer = async () => {
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: [TEL, TEL_EBOU] } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: [TEL, TEL_EBOU] } } });
  await prisma.membreSite.deleteMany({ where: { nom: 'Test Image' } });
  await prisma.realisation.deleteMany({ where: { lieu: 'Test Image' } });
};
await nettoyer();
// La vitrine du site se modifie à la direction (droit « site.gerer »).
await prisma.personnel.create({ data: { nom: 'Test Chef', telephone: TEL, poste: 'ADMIN' } });
await prisma.personnel.create({ data: { nom: 'Test Eboueur', telephone: TEL_EBOU, poste: 'EBOUEUR' } });

async function jeton(telephone: string) {
  let r = await appel('POST', '/auth/code', { telephone });
  r = await appel('POST', '/auth/verifier', { telephone, code: r.corps.data.codeDeTest, espace: 'PERSONNEL' });
  return r.corps.data.jeton as string;
}

try {
  const t = await jeton(TEL);
  const tEbou = await jeton(TEL_EBOU);

  let r = await appel('POST', '/gestion/medias/signature', { dossier: 'equipe' });
  assert.equal(r.statut, 401); ok('sans session : refuse');
  r = await appel('POST', '/gestion/medias/signature', { dossier: 'equipe' }, tEbou);
  assert.equal(r.statut, 403); ok('personnel de terrain : refuse');
  r = await appel('POST', '/gestion/medias/signature', { dossier: 'ailleurs' }, t);
  assert.equal(r.statut, 400); ok('dossier inconnu : refuse');

  r = await appel('POST', '/gestion/medias/signature', { dossier: 'equipe' }, t);
  assert.equal(r.statut, 200);
  const e = r.corps.data;
  assert.equal(e.cloudName, 'demo-benime');
  assert.equal(e.apiKey, '123456789012345');
  assert.equal(e.folder, 'benime/equipe');
  assert.equal(e.signature, signerParametres({ folder: 'benime/equipe', timestamp: e.timestamp }, 'secret-de-test'));
  assert.ok(Math.abs(e.timestamp - Date.now() / 1000) < 10);
  assert.ok(!JSON.stringify(r.corps).includes('secret-de-test'));
  ok('signature pour le dossier choisi, sans jamais renvoyer le secret');

  // adresses d'images acceptees / refusees
  const valide = 'https://res.cloudinary.com/demo-benime/image/upload/v1733500000/benime/equipe/marie.jpg';
  r = await appel('POST', '/gestion/equipe-site', { nom: 'Test Image', fonctionFr: 'Test', photo: valide }, t);
  assert.equal(r.statut, 201); assert.equal(r.corps.data.photo, valide);
  const id = r.corps.data.id as string;
  ok('image Cloudinary acceptee (equipe)');
  for (const mauvais of ['https://exemple.com/pixel.gif', 'http://res.cloudinary.com/x/image/upload/a.jpg', 'javascript:alert(1)', '/photos/../secret.jpg ']) {
    r = await appel('PATCH', `/gestion/equipe-site/${id}`, { photo: mauvais }, t);
    assert.equal(r.statut, 400, mauvais);
  }
  ok('autres adresses refusees (hote quelconque, http, javascript:, remontee de dossier)');
  r = await appel('PATCH', `/gestion/equipe-site/${id}`, { photo: '/photos/equipe-epi.jpg' }, t);
  assert.equal(r.statut, 200); ok('fichier du site (/photos/...) toujours accepte');
  r = await appel('PATCH', `/gestion/equipe-site/${id}`, { photo: '' }, t);
  assert.equal(r.statut, 200); assert.equal(r.corps.data.photo, null); ok('chaine vide : image retiree');

  r = await appel('POST', '/gestion/realisations', { lieu: 'Test Image', date: '2026-12-01T12:00:00.000Z', photoAvant: valide, photoApres: 'https://exemple.com/x.jpg' }, t);
  assert.equal(r.statut, 400);
  r = await appel('POST', '/gestion/realisations', { lieu: 'Test Image', date: '2026-12-01T12:00:00.000Z', photoAvant: valide, photoApres: valide.replace('marie', 'apres') }, t);
  assert.equal(r.statut, 201); ok('realisations : photos avant/apres validees de la meme facon');

  // Site public : seules les realisations publiees ET avec deux photos sortent.
  const idPaire = r.corps.data.id as string;
  const unePhoto = await appel('POST', '/gestion/realisations', { lieu: 'Test Image', date: '2026-12-02T12:00:00.000Z', photoAvant: valide, publiee: true }, t);
  assert.equal(unePhoto.statut, 201);
  let pub = await appel('GET', '/realisations');
  assert.equal(pub.statut, 200);
  assert.ok(!pub.corps.data.some((x: any) => x.lieu === 'Test Image'), 'brouillon ou une seule photo : pas sur le site');
  ok('site public : un brouillon ou une realisation a une seule photo n\'apparait pas');
  r = await appel('PATCH', `/gestion/realisations/${idPaire}`, { publiee: true }, t);
  assert.equal(r.statut, 200);
  pub = await appel('GET', '/realisations');
  const vue = pub.corps.data.find((x: any) => x.id === idPaire);
  assert.ok(vue && vue.photoAvant && vue.photoApres);
  assert.deepEqual(Object.keys(vue).sort(), ['date', 'id', 'legende', 'lieu', 'photoApres', 'photoAvant', 'video']);
  ok('site public : publiee + deux photos = visible, sans champ interne');
  r = await appel('PATCH', `/gestion/realisations/${idPaire}`, { publiee: false }, t);
  pub = await appel('GET', '/realisations');
  assert.ok(!pub.corps.data.some((x: any) => x.id === idPaire));
  ok('site public : depubliee, elle disparait');

  console.log('\nImages : tout est passe.');
} finally {
  await nettoyer();
  await app.close();
  await prisma.$disconnect();
}
