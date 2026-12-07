import type { Prisma } from '@prisma/client';
import { prisma } from '../prisma.js';

type Client = Prisma.TransactionClient | typeof prisma;

/** Grille du 18/11/2026, posée une seule fois sur une base sans tarif. Modifiable ensuite dans le back-office. */
export const GRILLE_DEPART: Array<{ formule: 'PAR_PASSAGE' | 'MENSUELLE'; nomFr: string; nomEn: string; montant: number; deviseCode: string; reference?: boolean }> = [
  { formule: 'PAR_PASSAGE', nomFr: 'Ménage simple', nomEn: 'Single household', montant: 6000, deviseCode: 'CDF', reference: true },
  { formule: 'PAR_PASSAGE', nomFr: 'Appartement', nomEn: 'Apartment', montant: 8000, deviseCode: 'CDF' },
  { formule: 'PAR_PASSAGE', nomFr: 'Commerce', nomEn: 'Shop', montant: 10000, deviseCode: 'CDF' },
  { formule: 'MENSUELLE', nomFr: 'Ménage simple', nomEn: 'Single household', montant: 15, deviseCode: 'USD', reference: true },
  { formule: 'MENSUELLE', nomFr: 'Appartement', nomEn: 'Apartment', montant: 20, deviseCode: 'USD' },
  { formule: 'MENSUELLE', nomFr: 'École / Église', nomEn: 'School / Church', montant: 30, deviseCode: 'USD' },
  { formule: 'MENSUELLE', nomFr: 'Boutique', nomEn: 'Small shop', montant: 50, deviseCode: 'USD' },
  { formule: 'MENSUELLE', nomFr: 'Bar / Hôtel / Restaurant', nomEn: 'Bar / Hotel / Restaurant', montant: 80, deviseCode: 'USD' },
  { formule: 'MENSUELLE', nomFr: 'Magasin / PME', nomEn: 'Store / SME', montant: 100, deviseCode: 'USD' },
  { formule: 'MENSUELLE', nomFr: 'Supermarché', nomEn: 'Supermarket', montant: 200, deviseCode: 'USD' },
  { formule: 'MENSUELLE', nomFr: 'Entreprise / Société', nomEn: 'Company', montant: 300, deviseCode: 'USD' },
];

/** Pose la grille de départ si la table est vide (premier démarrage). */
export async function amorcerTarifs() {
  if ((await prisma.tarif.count()) > 0) return;
  const devises = new Set((await prisma.devise.findMany({ select: { code: true } })).map((d) => d.code));
  const lignes = GRILLE_DEPART.filter((l) => devises.has(l.deviseCode));
  await prisma.tarif.createMany({ data: lignes.map((l, i) => ({ ...l, reference: l.reference ?? false, ordre: i })) });
  await synchroniserReferences();
}

/**
 * Recopie les tarifs de référence dans les réglages lus par l'application et le débit des passages :
 * - prix d'un passage : toujours en francs (le crédit des abonnés est en francs), converti au taux du jour ;
 * - prix mensuel : dans la devise du tarif (affichage seulement).
 * À rappeler quand un tarif de référence ou le taux d'une devise change.
 */
export async function synchroniserReferences(tx: Client = prisma) {
  const refs = await tx.tarif.findMany({ where: { reference: true }, include: { devise: true } });
  const ecrire = (cle: string, valeur: string) => tx.reglage.upsert({ where: { cle }, update: { valeur }, create: { cle, valeur } });
  for (const r of refs) {
    if (r.formule === 'PAR_PASSAGE') {
      await ecrire('prix_par_passage', String(Math.round(r.montant * r.devise.taux)));
      await ecrire('devise', 'CDF');
    } else {
      await ecrire('prix_mensuel', String(r.montant));
      await ecrire('devise_mensuel', r.deviseCode);
    }
  }
}

export const presenterTarif = (t: { id: string; formule: string; nomFr: string; nomEn: string | null; montant: number; deviseCode: string; reference: boolean; ordre: number; actif: boolean; devise?: { symbole: string; decimales: number; taux: number } }) => ({
  id: t.id,
  formule: t.formule,
  nomFr: t.nomFr,
  nomEn: t.nomEn,
  montant: t.montant,
  devise: t.deviseCode,
  symbole: t.devise?.symbole ?? t.deviseCode,
  decimales: t.devise?.decimales ?? 0,
  enFrancs: t.devise ? Math.round(t.montant * t.devise.taux) : null,
  reference: t.reference,
  ordre: t.ordre,
  actif: t.actif,
});
