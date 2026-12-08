import assert from 'node:assert/strict';
import { construireApp } from '../src/app.js';
import { prisma } from '../src/prisma.js';

/**
 * Grille tarifaire gérée par l'API, prix de référence recopiés, et encaissement dans une devise de la liste.
 * Remet la grille, les réglages et les devises dans leur état d'origine à la fin.
 */
const app = await construireApp();
type M = 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT';
const appel = async (method: M, url: string, jeton?: string, payload?: object) => {
  const r = await app.inject({ method, url, payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() as any };
};
const ok = (m: string) => console.log('  ok  ' + m);
const reglage = async (cle: string) => (await prisma.reglage.findUnique({ where: { cle } }))?.valeur;

const TEL = { admin: '+243819000081', sup: '+243819000082', rec: '+243819000083' };
const ABONNE = '+243819000084';
const sauvegarde = {
  tarifs: await prisma.tarif.findMany(),
  reglages: await prisma.reglage.findMany({ where: { cle: { in: ['prix_par_passage', 'prix_mensuel', 'devise', 'devise_mensuel'] } } }),
  usd: await prisma.devise.findUnique({ where: { code: 'USD' } }),
};
const nettoyer = async () => {
  await prisma.paiement.deleteMany({ where: { menage: { telephone: ABONNE } } });
  // Les SMS partent en arrière-plan : on laisse finir ceux en cours avant d'effacer l'abonné.
  await new Promise((fin) => setTimeout(fin, 400));
  await prisma.notification.deleteMany({ where: { menage: { telephone: ABONNE } } });
  await prisma.menage.deleteMany({ where: { telephone: ABONNE } });
  await prisma.codeConnexion.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.personnel.deleteMany({ where: { telephone: { in: Object.values(TEL) } } });
  await prisma.devise.deleteMany({ where: { code: 'TST' } });
};
await nettoyer();
await prisma.personnel.create({ data: { nom: 'Test Admin', telephone: TEL.admin, poste: 'ADMIN' } });
await prisma.personnel.create({ data: { nom: 'Test Sup', telephone: TEL.sup, poste: 'SUPERVISEUR' } });
await prisma.personnel.create({ data: { nom: 'Test Rec', telephone: TEL.rec, poste: 'RECOUVREMENT' } });
const commune = await prisma.commune.findUniqueOrThrow({ where: { slug: 'lingwala' } });
const abonne = await prisma.menage.create({
  data: { code: 'MN-T084', nom: 'Test Tarif', telephone: ABONNE, communeId: commune.id, avenue: 'A', parcelle: '1' },
});

async function session(telephone: string) {
  const c = await appel('POST', '/auth/code', undefined, { telephone });
  const r = await appel('POST', '/auth/verifier', undefined, { telephone, code: c.corps.data.codeDeTest, espace: 'PERSONNEL' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  return r.corps.data.jeton as string;
}

try {
  const tAdmin = await session(TEL.admin);
  const tSup = await session(TEL.sup);
  const tRec = await session(TEL.rec);

  // --- grille publique -------------------------------------------------------
  let r = await appel('GET', '/tarifs');
  assert.equal(r.statut, 200);
  const publics = r.corps.data as any[];
  assert.ok(publics.length >= 2);
  assert.ok(publics.every((t) => t.actif && t.devise && t.symbole));
  assert.equal(publics.filter((t) => t.reference && t.formule === 'PAR_PASSAGE').length, 1);
  ok('le site lit la grille tarifaire depuis l’API, avec une référence par formule');

  // --- droits -----------------------------------------------------------------
  assert.equal((await appel('GET', '/gestion/tarifs', tSup)).statut, 200);
  assert.equal((await appel('POST', '/gestion/tarifs', tSup, { formule: 'MENSUELLE', nomFr: 'X', montant: 1, devise: 'USD' })).statut, 403);
  assert.equal((await appel('GET', '/gestion/tarifs', tRec)).statut, 403);
  ok('le superviseur lit la grille, seule la direction la modifie');

  // --- créer, modifier, référence ---------------------------------------------
  r = await appel('POST', '/gestion/tarifs', tAdmin, { formule: 'PAR_PASSAGE', nomFr: 'Test grand ménage', nomEn: 'Test large household', montant: 3, devise: 'USD' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  const nouveau = (r.corps.data as any[]).find((t) => t.nomFr === 'Test grand ménage');
  assert.equal(nouveau.enFrancs, Math.round(3 * sauvegarde.usd!.taux));
  assert.equal(nouveau.reference, false);
  r = await appel('POST', '/gestion/tarifs', tAdmin, { formule: 'PAR_PASSAGE', nomFr: 'Devise inconnue', montant: 3, devise: 'XYZ' });
  assert.equal(r.statut, 400);
  ok('un tarif se crée dans une devise de la liste ; une devise inconnue est refusée');

  r = await appel('POST', `/gestion/tarifs/${nouveau.id}/reference`, tAdmin);
  assert.equal(r.statut, 200);
  assert.equal(await reglage('prix_par_passage'), String(Math.round(3 * sauvegarde.usd!.taux)));
  assert.equal(await reglage('devise'), 'CDF');
  ok('devenu référence, son prix s’applique au débit des passages, converti en francs');

  await appel('PATCH', '/gestion/devises/USD', tAdmin, { taux: 3000 });
  assert.equal(await reglage('prix_par_passage'), '9000');
  ok('un nouveau taux du dollar change le prix en francs du passage');

  assert.equal((await appel('DELETE', `/gestion/tarifs/${nouveau.id}`, tAdmin)).statut, 409);
  assert.equal((await appel('PATCH', `/gestion/tarifs/${nouveau.id}`, tAdmin, { actif: false })).statut, 409);
  ok('la référence ne peut être ni supprimée ni masquée');

  const mensuelRef = publics.find((t) => t.formule === 'MENSUELLE' && t.reference);
  r = await appel('PATCH', `/gestion/tarifs/${mensuelRef.id}`, tAdmin, { montant: 17, devise: 'CDF' });
  assert.equal(r.statut, 200);
  assert.equal(await reglage('prix_mensuel'), '17');
  assert.equal(await reglage('devise_mensuel'), 'CDF');
  ok('modifier la référence mensuelle met à jour le prix affiché et sa devise');

  r = await appel('POST', `/gestion/tarifs/${nouveau.id}/deplacer`, tAdmin, { sens: 'haut' });
  assert.equal(r.statut, 200);
  ok('l’ordre de la grille se change');

  assert.equal((await appel('DELETE', '/gestion/devises/USD', tAdmin)).statut, 409);
  ok('une devise utilisée par la grille ne peut pas être supprimée');

  assert.equal((await appel('PUT', '/gestion/reglages', tAdmin, { prix_par_passage: '1' })).statut, 400);
  ok('les prix ne se modifient plus dans les réglages, seulement dans la grille');

  // --- encaissement en devise ---------------------------------------------------
  r = await appel('POST', '/encaissements', tRec, { menageCode: abonne.code, montant: 10, devise: 'USD', mode: 'CASH' });
  assert.equal(r.statut, 201, JSON.stringify(r.corps));
  assert.equal(r.corps.data.montant, 30000);
  assert.equal(r.corps.data.montantDevise, 10);
  assert.equal(r.corps.data.devise, 'USD');
  assert.equal((await prisma.menage.findUniqueOrThrow({ where: { id: abonne.id } })).credit, 30000);
  ok('10 $ encaissés en espèces : 30 000 FC de crédit, montant d’origine gardé');

  r = await appel('POST', '/encaissements', tRec, { menageCode: abonne.code, montant: 5000, mode: 'CASH' });
  assert.equal(r.statut, 201);
  assert.equal(r.corps.data.devise, 'CDF');
  assert.equal(r.corps.data.montantDevise, 5000);
  {
    const liste = await appel('GET', `/gestion/paiements?q=${abonne.code}&statut=RECU`, tAdmin);
    assert.equal(liste.statut, 200);
    const parDevise = liste.corps.data.parDevise as Array<{ devise: string; montant: number; francs: number }>;
    const usd = parDevise.find((t) => t.devise === 'USD');
    const cdf = parDevise.find((t) => t.devise === 'CDF');
    assert.ok(usd && usd.montant >= 10 && cdf && cdf.montant >= 5000, JSON.stringify(parDevise));
    assert.equal(parDevise[0]!.devise, 'CDF');
    const ligne = (liste.corps.data.elements as Array<{ devise: string; montantPercu: number }>).find((e) => e.devise === 'USD');
    assert.equal(ligne?.montantPercu, 10);
  }
  ok('chaque paiement garde sa devise de perception ; totaux par devise dans la liste');
  for (const [nom, corps] of [
    ['devise inconnue', { montant: 10, devise: 'XYZ' }],
    ['francs avec décimales', { montant: 5000.5, devise: 'CDF' }],
    ['trop petit une fois converti', { montant: 0.1, devise: 'USD' }],
  ] as const) {
    r = await appel('POST', '/encaissements', tRec, { menageCode: abonne.code, mode: 'CASH', ...corps });
    assert.equal(r.statut, 400, `${nom} : ${r.statut}`);
  }
  r = await appel('GET', '/terrain/devises', tRec);
  assert.equal(r.statut, 200);
  assert.ok((r.corps.data as any[]).some((d) => d.code === 'USD'));
  ok('francs par défaut ; devise inconnue, décimales en francs et montant trop petit refusés ; liste côté terrain');
} finally {
  await nettoyer();
  await prisma.tarif.deleteMany({});
  if (sauvegarde.tarifs.length) await prisma.tarif.createMany({ data: sauvegarde.tarifs });
  for (const r of sauvegarde.reglages) await prisma.reglage.update({ where: { cle: r.cle }, data: { valeur: r.valeur } });
  if (sauvegarde.usd) await prisma.devise.update({ where: { code: 'USD' }, data: { taux: sauvegarde.usd.taux } });
  await app.close();
  await prisma.$disconnect();
}
console.log('\nTarifs et devises : tout est bon.');
