import assert from 'node:assert/strict';

/** Inscription libre des abonnes (commune desservie ou non) et validation par l'equipe. */
const { construireApp } = await import('../src/app.js');
const { prisma } = await import('../src/prisma.js');
const ok = (m: string) => console.log('  ok  ' + m);

const app = await construireApp();
const appel = async (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown, jeton?: string) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() as any };
};

const CHEF = '+243819000020';
const EBOU = '+243819000021';
const A = '+243819000022'; // commune desservie
const B = '+243819000023'; // commune pas encore desservie, puis refus
const C = '+243819000024';
const tous = [CHEF, EBOU, A, B, C];

const nettoyer = async () => {
  const menages = await prisma.menage.findMany({ where: { telephone: { in: tous } }, select: { id: true } });
  const ids = menages.map((m) => m.id);
  await prisma.notification.deleteMany({ where: { menageId: { in: ids } } });
  await prisma.paiement.deleteMany({ where: { menageId: { in: ids } } });
  await prisma.menage.deleteMany({ where: { id: { in: ids } } });
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: tous } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: [CHEF, EBOU] } } });
};
await nettoyer();

const ouverte = await prisma.commune.findFirstOrThrow({ where: { statut: 'OUVERTE' } });
const fermee = await prisma.commune.findFirstOrThrow({ where: { statut: { not: 'OUVERTE' } } });
const statutFermeeAvant = fermee.statut;
const ouverteLeAvant = fermee.ouverteLe;
await prisma.commune.update({ where: { id: fermee.id }, data: { statut: 'FERMEE' } });

await prisma.personnel.create({ data: { nom: 'Test Chef', telephone: CHEF, poste: 'SUPERVISEUR' } });
await prisma.personnel.create({ data: { nom: 'Test Eboueur', telephone: EBOU, poste: 'EBOUEUR' } });

async function session(telephone: string, espace?: 'PERSONNEL') {
  let r = await appel('POST', '/auth/code', { telephone });
  r = await appel('POST', '/auth/verifier', { telephone, code: r.corps.data.codeDeTest, espace });
  return r.corps.data.jeton as string;
}
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

try {
  const chef = await session(CHEF, 'PERSONNEL');
  const ebou = await session(EBOU, 'PERSONNEL');

  // --- Inscription dans une commune desservie
  let visiteur = await session(A);
  let r = await appel('POST', '/menages', { nom: 'Abonne A', communeSlug: ouverte.slug, avenue: 'Avenue Test', parcelle: '12', formule: 'MENSUELLE' }, visiteur);
  assert.equal(r.statut, 201);
  assert.equal(r.corps.data.menage.statut, 'A_VALIDER');
  assert.equal(r.corps.data.menage.communeDesservie, true);
  const jetonA = r.corps.data.jeton as string;
  const idA = r.corps.data.menage.id as string;
  ok('inscription en commune desservie : compte cree, statut A_VALIDER');

  // --- Inscription dans une commune pas encore desservie
  visiteur = await session(B);
  r = await appel('POST', '/menages', { nom: 'Abonne B', communeSlug: fermee.slug, avenue: 'Avenue Lointaine', parcelle: '3', formule: 'PAR_PASSAGE' }, visiteur);
  assert.equal(r.statut, 201);
  assert.equal(r.corps.data.menage.statut, 'A_VALIDER');
  assert.equal(r.corps.data.menage.communeDesservie, false);
  const idB = r.corps.data.menage.id as string;
  assert.equal((await prisma.commune.findUniqueOrThrow({ where: { id: fermee.id } })).statut, 'DEMANDES_RECUES');
  ok('inscription en commune non desservie : compte cree, la commune passe a DEMANDES_RECUES');

  // --- Tant que le compte n'est pas valide : pas de demande ni de recharge
  r = await appel('POST', '/demandes', { type: 'DES_QUE_POSSIBLE' }, jetonA);
  assert.equal(r.statut, 403);
  assert.match(r.corps.erreur, /validation/);
  r = await appel('POST', '/paiements', { montant: 5000, mode: 'AIRTEL_MONEY', telephone: '+243819000022' }, jetonA);
  assert.equal(r.statut, 403);
  assert.match(r.corps.erreur, /validation/);
  ok('avant validation : demande de passage et recharge refusees, avec un message clair');

  // --- Vue de l'equipe
  r = await appel('GET', '/gestion/menages?statut=A_VALIDER', undefined, chef);
  assert.equal(r.statut, 200);
  assert.ok(r.corps.data.elements.some((m: any) => m.id === idA) && r.corps.data.elements.some((m: any) => m.id === idB));
  assert.ok(r.corps.data.aValider >= 2);
  r = await appel('GET', '/gestion/tableau', undefined, chef);
  assert.ok(r.corps.data.comptesAValider >= 2);
  ok('back-office : liste « a valider », compteur et tableau de bord');

  // --- Droits
  r = await appel('POST', `/gestion/menages/${idA}/valider`, {}, ebou);
  assert.equal(r.statut, 403);
  r = await appel('POST', `/gestion/menages/${idA}/valider`, {});
  assert.equal(r.statut, 401);
  ok('un eboueur ou un visiteur ne peut pas valider');

  // --- Validation (commune desservie)
  r = await appel('POST', `/gestion/menages/${idA}/valider`, {}, chef);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.statut, 'ACTIF');
  assert.ok(r.corps.data.valideLe);
  r = await appel('POST', `/gestion/menages/${idA}/valider`, {}, chef);
  assert.equal(r.statut, 409);
  ok('validation : compte ACTIF avec date, et pas de double validation');

  // --- Apres validation, l'abonne peut recharger
  r = await appel('GET', '/moi', undefined, jetonA);
  assert.equal(r.corps.data.menage.statut, 'ACTIF');
  r = await appel('POST', '/paiements', { montant: 5000, mode: 'AIRTEL_MONEY', telephone: '+243819000022' }, jetonA);
  assert.notEqual(r.statut, 403, 'la recharge n\'est plus bloquee par la validation');
  ok('apres validation : la recharge n\'est plus bloquee');

  // --- Refus avec motif
  r = await appel('POST', `/gestion/menages/${idB}/refuser`, { motif: 'Adresse introuvable' }, chef);
  assert.equal(r.statut, 200);
  assert.equal(r.corps.data.statut, 'RESILIE');
  r = await appel('POST', `/gestion/menages/${idB}/valider`, {}, chef);
  assert.equal(r.statut, 409);
  ok('refus : compte clos, et on ne peut plus le valider');

  // --- SMS envoyes (traces)
  await attendre(400);
  const modeles = async (id: string) => (await prisma.notification.findMany({ where: { menageId: id } })).map((n) => n.modele);
  const a = await modeles(idA);
  const b = await modeles(idB);
  assert.ok(a.includes('inscription_recue') && a.includes('compte_valide'), `A : ${a}`);
  assert.ok(b.includes('inscription_recue') && b.includes('compte_refuse'), `B : ${b}`);
  const refus = await prisma.notification.findFirstOrThrow({ where: { menageId: idB, modele: 'compte_refuse' } });
  assert.match(refus.contenu, /Adresse introuvable/);
  ok('SMS : inscription recue, compte valide, compte refuse (avec le motif)');

  // --- Validation en commune non desservie : prevenu que le service attend
  visiteur = await session(C);
  r = await appel('POST', '/menages', { nom: 'Abonne C', communeSlug: fermee.slug, avenue: 'Avenue Test', parcelle: '9', formule: 'MENSUELLE' }, visiteur);
  const idC = r.corps.data.menage.id as string;
  r = await appel('POST', `/gestion/menages/${idC}/valider`, {}, chef);
  assert.equal(r.corps.data.communeDesservie, false);
  await attendre(400);
  const msg = await prisma.notification.findFirstOrThrow({ where: { menageId: idC, modele: 'compte_valide' } });
  assert.match(msg.contenu, /pas encore desservie/);
  ok('validation en commune non desservie : l\'abonne est prevenu que le service attend l\'ouverture');

  // --- Ouverture de la commune : les inscrits d'avant (valides ou en attente) sont prevenus, pas les refuses
  r = await appel('GET', '/gestion/communes', undefined, chef);
  assert.ok(r.corps.data.find((c: any) => c.slug === fermee.slug).leadsEnAttente >= 1);
  r = await appel('PATCH', `/gestion/communes/${fermee.slug}`, { statut: 'OUVERTE' }, chef);
  assert.equal(r.statut, 200);
  r = await appel('POST', `/gestion/communes/${fermee.slug}/prevenir`, {}, chef);
  assert.equal(r.statut, 200);
  await attendre(400);
  const ouvert = await prisma.notification.findFirstOrThrow({ where: { menageId: idC, modele: 'commune_ouverte' } });
  assert.match(ouvert.contenu, /actif/);
  assert.equal(await prisma.notification.count({ where: { menageId: idB, modele: 'commune_ouverte' } }), 0);
  assert.equal((await prisma.menage.findUniqueOrThrow({ where: { id: idC } })).attendOuverture, false);
  const avant = await prisma.notification.count({ where: { menageId: idC, modele: 'commune_ouverte' } });
  r = await appel('POST', `/gestion/communes/${fermee.slug}/prevenir`, {}, chef);
  await attendre(300);
  assert.equal(await prisma.notification.count({ where: { menageId: idC, modele: 'commune_ouverte' } }), avant);
  ok('ouverture de la commune : inscrits prevenus une seule fois, pas le compte refuse');

  console.log('\nInscription : tout est passe.');
} finally {
  await nettoyer();
  await prisma.commune.update({ where: { id: fermee.id }, data: { statut: statutFermeeAvant, ouverteLe: ouverteLeAvant } });
  await app.close();
  await prisma.$disconnect();
}
