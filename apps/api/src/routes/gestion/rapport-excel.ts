import ExcelJS from 'exceljs';
import type { Rapport } from './rapport.js';

/**
 * Le rapport du mois en classeur Excel, pour la comptabilité : une feuille par partie,
 * montants en francs congolais (nombres, pas du texte : on peut les additionner).
 */
type Langue = 'fr' | 'en';

const TEXTES = {
  fr: {
    titre: 'BENIME — Rapport de {0}',
    genere: 'Établi le {0}. Montants en francs congolais (FC).',
    resume: 'Résumé',
    valeur: 'Valeur',
    encaisse: 'Encaissé',
    paiements: 'Nombre de paiements',
    moisPrecedent: 'Encaissé le mois d’avant',
    demandes: 'Passages en plus demandés',
    montantDemandes: 'Montant des passages en plus',
    resteAPayer: 'Reste à payer aujourd’hui (tous mois)',
    abonnesQuiDoivent: 'Abonnés qui doivent payer',
    nouveaux: 'Nouveaux abonnés',
    actifs: 'Abonnés actifs aujourd’hui',
    evacuations: 'Évacuations validées',
    collectes: 'Collectes notées',
    sacs: 'Sacs collectés',
    poids: 'Poids noté (kg)',
    tries: 'Collectes triées',
    enVrac: 'Collectes en vrac',
    jours: 'Encaissements par jour',
    jour: 'Jour',
    montant: 'Montant (FC)',
    nombre: 'Nombre',
    total: 'Total',
    moyens: 'Par moyen',
    moyen: 'Moyen de paiement',
    objets: 'Par objet',
    objet: 'Objet',
    devises: 'Par devise',
    devise: 'Devise',
    percu: 'Montant perçu',
    francs: 'En francs (FC)',
    passages: 'Passages en plus',
    paiement: 'Paiement',
    paye: 'Payé (FC)',
    faitAPayer: 'Fait, à payer (FC)',
    pasFait: 'Pas encore fait (FC)',
    debiteurs: 'Qui doit payer',
    abonne: 'Abonné',
    code: 'N° d’abonné',
    telephone: 'Téléphone',
    nbPassages: 'Passages',
    aPayer: 'À payer (FC)',
    dontFinDeMois: 'Dont paiement du mois (FC)',
    depuis: 'Depuis',
    rappels: 'Rappels envoyés',
    nouveauxTitre: 'Abonnés ajoutés',
    nom: 'Nom',
    commune: 'Commune',
    formule: 'Formule',
    statut: 'Statut',
    inscritPar: 'Inscrit par',
    inscritLe: 'Inscrit le',
    enLigne: 'En ligne',
    natures: 'Nature des déchets',
    nature: 'Nature',
    nbCollectes: 'Collectes',
    sansNature: 'Collectes sans nature notée',
  },
  en: {
    titre: 'BENIME — Report for {0}',
    genere: 'Prepared on {0}. Amounts in Congolese francs (FC).',
    resume: 'Summary',
    valeur: 'Value',
    encaisse: 'Received',
    paiements: 'Number of payments',
    moisPrecedent: 'Received the previous month',
    demandes: 'Extra pickups requested',
    montantDemandes: 'Amount of extra pickups',
    resteAPayer: 'Still to pay today (all months)',
    abonnesQuiDoivent: 'Subscribers who owe',
    nouveaux: 'New subscribers',
    actifs: 'Active subscribers today',
    evacuations: 'Approved collections',
    collectes: 'Collections recorded',
    sacs: 'Bags collected',
    poids: 'Recorded weight (kg)',
    tries: 'Sorted collections',
    enVrac: 'Unsorted collections',
    jours: 'Payments per day',
    jour: 'Day',
    montant: 'Amount (FC)',
    nombre: 'Count',
    total: 'Total',
    moyens: 'By method',
    moyen: 'Payment method',
    objets: 'By purpose',
    objet: 'Purpose',
    devises: 'By currency',
    devise: 'Currency',
    percu: 'Amount received',
    francs: 'In francs (FC)',
    passages: 'Extra pickups',
    paiement: 'Payment',
    paye: 'Paid (FC)',
    faitAPayer: 'Done, to pay (FC)',
    pasFait: 'Not done yet (FC)',
    debiteurs: 'Who owes',
    abonne: 'Subscriber',
    code: 'Subscriber no.',
    telephone: 'Phone',
    nbPassages: 'Pickups',
    aPayer: 'To pay (FC)',
    dontFinDeMois: 'Of which monthly payment (FC)',
    depuis: 'Since',
    rappels: 'Reminders sent',
    nouveauxTitre: 'Subscribers added',
    nom: 'Name',
    commune: 'Commune',
    formule: 'Plan',
    statut: 'Status',
    inscritPar: 'Signed up by',
    inscritLe: 'Signed up on',
    enLigne: 'Online',
    natures: 'Waste types',
    nature: 'Type',
    nbCollectes: 'Collections',
    sansNature: 'Collections with no type recorded',
  },
} satisfies Record<Langue, Record<string, string>>;

const LIBELLES: Record<Langue, Record<string, string>> = {
  fr: {
    CASH: 'Espèces', AIRTEL_MONEY: 'Airtel Money', ORANGE_MONEY: 'Orange Money', M_PESA: 'M-Pesa', AFRIMONEY: 'Afrimoney', CARTE: 'Carte', VIREMENT: 'Virement', CREDIT: 'Avec le crédit',
    ABONNEMENT: 'Abonnement', RECHARGE_CREDIT: 'Recharge du crédit', FOURNITURE: 'Fournitures', PASSAGE: 'Passage',
    APRES_PASSAGE: 'Après le passage', FIN_DE_MOIS: 'À la fin du mois',
    MENSUELLE: 'Mensuelle', PAR_PASSAGE: 'Par passage',
    ACTIF: 'Actif', A_VALIDER: 'À valider', SUSPENDU: 'Suspendu', RESILIE: 'Résilié', REFUSE: 'Refusé',
  },
  en: {
    CASH: 'Cash', AIRTEL_MONEY: 'Airtel Money', ORANGE_MONEY: 'Orange Money', M_PESA: 'M-Pesa', AFRIMONEY: 'Afrimoney', CARTE: 'Card', VIREMENT: 'Bank transfer', CREDIT: 'With credit',
    ABONNEMENT: 'Subscription', RECHARGE_CREDIT: 'Credit top-up', FOURNITURE: 'Supplies', PASSAGE: 'Pickup',
    APRES_PASSAGE: 'After the pickup', FIN_DE_MOIS: 'At the end of the month',
    MENSUELLE: 'Monthly', PAR_PASSAGE: 'Per pickup',
    ACTIF: 'Active', A_VALIDER: 'To approve', SUSPENDU: 'Suspended', RESILIE: 'Cancelled', REFUSE: 'Refused',
  },
};

const MOIS = {
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

const VERT = 'FF156E3A';
const FC = '#,##0" FC"';

export async function classeurRapport(r: Rapport, langue: Langue): Promise<Buffer> {
  const t = TEXTES[langue];
  const lib = (cle: string) => LIBELLES[langue][cle] ?? cle;
  const remplir = (s: string, v: string) => s.replace('{0}', v);
  const [annee, m] = r.mois.split('-').map(Number) as [number, number];
  const nomMois = `${MOIS[langue][m - 1]} ${annee}`;
  const kinshasa = (d: Date) => new Date(d.getTime() + 3_600_000);

  const classeur = new ExcelJS.Workbook();
  classeur.creator = 'BENIME';
  classeur.created = new Date();

  /** Une feuille avec un titre, un tableau d'en-têtes et ses lignes ; colonnes de montants au format FC. */
  const feuille = (nom: string, entetes: string[], lignes: Array<Array<string | number | Date | null>>, options: { montants?: number[]; dates?: number[]; largeurs?: number[]; total?: boolean } = {}) => {
    const f = classeur.addWorksheet(nom.slice(0, 31), { views: [{ state: 'frozen', ySplit: 3 }] });
    f.getCell('A1').value = remplir(t.titre, nomMois);
    f.getCell('A1').font = { bold: true, size: 14, color: { argb: VERT } };
    f.getCell('A2').value = nom;
    f.getCell('A2').font = { bold: true, size: 12 };
    const tete = f.getRow(3);
    entetes.forEach((e, i) => {
      const c = tete.getCell(i + 1);
      c.value = e;
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERT } };
      c.alignment = { vertical: 'middle', wrapText: true };
    });
    tete.height = 30;
    lignes.forEach((l) => f.addRow(l));
    if (options.total && lignes.length) {
      const fin = 3 + lignes.length;
      const ligne = f.addRow([t.total]);
      ligne.font = { bold: true };
      for (const col of options.montants ?? []) {
        const lettre = f.getColumn(col).letter;
        ligne.getCell(col).value = { formula: `SUM(${lettre}4:${lettre}${fin})` };
      }
    }
    for (const col of options.montants ?? []) f.getColumn(col).numFmt = FC;
    for (const col of options.dates ?? []) f.getColumn(col).numFmt = 'dd/mm/yyyy';
    entetes.forEach((e, i) => {
      f.getColumn(i + 1).width = options.largeurs?.[i] ?? Math.max(14, Math.min(40, e.length + 4));
    });
    return f;
  };

  // Résumé.
  const e = r.encaissements;
  const p = r.passagesEnPlus;
  const resume = feuille(
    t.resume,
    [t.resume, t.valeur],
    [
      [t.encaisse, e.total],
      [t.paiements, e.nombre],
      [t.moisPrecedent, e.moisPrecedent],
      [t.demandes, p.nombre],
      [t.montantDemandes, p.montant],
      [t.resteAPayer, p.restant.montant],
      [t.abonnesQuiDoivent, p.restant.nombreAbonnes],
      [t.nouveaux, r.abonnes.nouveaux],
      [t.actifs, r.abonnes.actifs],
      [t.evacuations, r.evacuations.valides],
      [t.collectes, r.dechets.collectes],
      [t.sacs, r.dechets.sacs],
      [t.poids, r.dechets.poidsKg],
      [t.tries, r.dechets.tries],
      [t.enVrac, r.dechets.enVrac],
    ],
    { largeurs: [40, 20] },
  );
  // Seules les lignes d'argent ont le format FC.
  for (const ligne of [4, 6, 8, 9]) resume.getCell(`B${ligne}`).numFmt = FC;
  resume.getCell('A20').value = remplir(t.genere, kinshasa(new Date()).toISOString().slice(0, 10).split('-').reverse().join('/'));
  resume.getCell('A20').font = { italic: true, color: { argb: 'FF5B6B61' } };

  feuille(t.jours, [t.jour, t.montant], e.parJour.map((j) => [new Date(Date.UTC(annee, m - 1, j.jour)), j.montant]), { montants: [2], dates: [1], total: true, largeurs: [14, 18] });
  feuille(t.moyens, [t.moyen, t.nombre, t.montant], e.parMode.map((l) => [lib(l.cle), l.nombre, l.montant]), { montants: [3], total: true, largeurs: [24, 12, 18] });
  feuille(t.objets, [t.objet, t.nombre, t.montant], e.parObjet.map((l) => [lib(l.cle), l.nombre, l.montant]), { montants: [3], total: true, largeurs: [24, 12, 18] });
  if (e.parDevise.length > 0) {
    feuille(t.devises, [t.devise, t.nombre, t.percu, t.francs], e.parDevise.map((d) => [d.devise, d.nombre, d.montant, d.francs]), { montants: [4], largeurs: [12, 12, 18, 18] });
  }
  feuille(
    t.passages,
    [t.paiement, t.nombre, t.montant, t.paye, t.faitAPayer, t.pasFait],
    p.parReglement.map((l) => [lib(l.reglement), l.nombre, l.montant, l.montantPaye, l.aPayer, l.aVenir]),
    { montants: [3, 4, 5, 6], total: true, largeurs: [24, 12, 18, 16, 18, 18] },
  );
  feuille(
    t.debiteurs,
    [t.abonne, t.code, t.telephone, t.nbPassages, t.aPayer, t.dontFinDeMois, t.depuis, t.rappels],
    p.restant.abonnes.map((a) => [a.nom, a.code, a.telephone, a.nombre, a.montant, a.finDeMois, kinshasa(a.depuis), a.rappels]),
    { montants: [5, 6], dates: [7], total: true, largeurs: [30, 14, 16, 10, 16, 20, 12, 10] },
  );
  feuille(
    t.nouveauxTitre,
    [t.nom, t.code, t.telephone, t.commune, t.formule, t.statut, t.inscritPar, t.inscritLe],
    r.abonnes.liste.map((a) => [a.nom, a.code, a.telephone, a.commune, lib(a.formule), lib(a.statut), a.inscritPar ?? t.enLigne, kinshasa(a.creeLe)]),
    { dates: [8], largeurs: [30, 14, 16, 18, 14, 12, 22, 12] },
  );
  const natures = feuille(
    t.natures,
    [t.nature, t.nbCollectes, t.sacs, t.poids],
    r.dechets.parNature.map((n) => [langue === 'en' && n.nomEn ? n.nomEn : n.nomFr, n.collectes, n.sacs, n.poidsKg]),
    { largeurs: [28, 14, 14, 16] },
  );
  natures.addRow([]);
  natures.addRow([t.sansNature, r.dechets.sansNature]);

  return Buffer.from(await classeur.xlsx.writeBuffer());
}

