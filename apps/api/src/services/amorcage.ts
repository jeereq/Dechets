import { assurerRoles, roleDuCode } from '../lib/roles.js';
import { COMMUNES_KINSHASA } from '@benime/shared';
import { hacherMotDePasse, motDePasseSchema } from '../lib/motdepasse.js';
import { amorcerTarifs } from '../lib/tarifs.js';
import { amorcerNatures } from '../lib/natures.js';
import { prisma } from '../prisma.js';

type Journal = { info: (message: string) => void; warn: (message: string) => void };

/** Reglages de depart. Les valeurs deja saisies dans le back-office ne sont jamais ecrasees. */
const REGLAGES: Array<{ cle: string; valeur: string }> = [
  { cle: 'prix_par_passage', valeur: '6000' }, // grille du 18/11/2026, menage simple, en CDF
  { cle: 'prix_mensuel', valeur: '15' }, // grille du 18/11/2026, menage simple
  { cle: 'devise_mensuel', valeur: 'USD' },
  { cle: 'passages_par_semaine', valeur: '1' },
  { cle: 'devise', valeur: 'CDF' },
  { cle: 'alerte_veille_passage', valeur: 'true' },
  { cle: 'canal_sms', valeur: 'true' },
  { cle: 'canal_whatsapp', valeur: 'true' },
  { cle: 'canal_push', valeur: 'true' },
  { cle: 'demande_en_ligne', valeur: 'true' },
  { cle: 'demande_apres_passage', valeur: 'true' },
  { cle: 'demande_fin_de_mois', valeur: 'true' },
  { cle: 'rappel_passages_jours', valeur: '3' },
  { cle: 'rappel_fin_de_mois_jour', valeur: '25' },
];

/**
 * Prepare une base vide, et ne change rien a une base deja en service : on peut donc
 * l'appeler a chaque demarrage (deploiement compris).
 *
 * - les communes manquantes sont ajoutees (le statut d'une commune existante est conserve) ;
 * - les reglages manquants sont ajoutes (les valeurs existantes sont conservees) ;
 * - le compte ADMIN_TELEPHONE / ADMIN_NOM est cree s'il n'existe pas ; s'il existe deja comme
 *   superviseur (ancien deploiement) et qu'aucun administrateur n'existe, il est promu :
 *   sans lui, personne ne peut gerer les comptes de direction ni les tarifs ;
 * - ADMIN_MOT_DE_PASSE, s'il est renseigne, definit le mot de passe de ce compte tant qu'il n'en a
 *   pas : un mot de passe change ensuite dans l'application n'est jamais ecrase au redemarrage.
 */
export async function amorcer(journal: Journal = console) {
  for (const commune of COMMUNES_KINSHASA) {
    await prisma.commune.upsert({
      where: { slug: commune.slug },
      update: {},
      create: {
        slug: commune.slug,
        nom: commune.nom,
        statut: commune.statut,
        ouverteLe: commune.statut === 'OUVERTE' ? new Date() : null,
      },
    });
  }

  // Devises de depart : le franc (monnaie de stockage, par defaut) et le dollar. Jamais ecrasees.
  if ((await prisma.devise.count()) === 0) {
    await prisma.devise.createMany({
      data: [
        { code: 'CDF', nom: 'Franc congolais', symbole: 'FC', taux: 1, decimales: 0, parDefaut: true },
        { code: 'USD', nom: 'Dollar américain', symbole: '$', taux: 2800, decimales: 2 },
      ],
    });
  }

  for (const reglage of REGLAGES) {
    await prisma.reglage.upsert({ where: { cle: reglage.cle }, update: {}, create: reglage });
  }

  // Grille tarifaire de départ (une seule fois) ; ses tarifs de référence fixent les prix ci-dessus.
  await amorcerTarifs();
  await amorcerNatures();

  // Rôles de départ, et un rôle pour chaque personne qui n'en a pas.
  await assurerRoles();

  const telephone = process.env.ADMIN_TELEPHONE?.replace(/[\s.-]/g, '');
  if (telephone && /^\+243\d{9}$/.test(telephone)) {
    const existant = await prisma.personnel.findUnique({
      where: { telephone },
      select: { id: true, poste: true },
    });
    if (!existant) {
      await prisma.personnel.create({
        data: { telephone, nom: process.env.ADMIN_NOM?.trim() || 'Administrateur', poste: 'ADMIN', roleId: (await roleDuCode('ADMIN'))?.id ?? null },
      });
      journal.info(`Administrateur cree : ${telephone}`);
    } else if (existant.poste === 'SUPERVISEUR' && (await prisma.personnel.count({ where: { poste: 'ADMIN', actif: true } })) === 0) {
      await prisma.personnel.update({ where: { id: existant.id }, data: { poste: 'ADMIN', roleId: (await roleDuCode('ADMIN'))?.id ?? null } });
      journal.info(`Compte promu administrateur : ${telephone}`);
    }

    const motDePasse = process.env.ADMIN_MOT_DE_PASSE;
    if (motDePasse) {
      if (!motDePasseSchema.safeParse(motDePasse).success) {
        journal.warn('ADMIN_MOT_DE_PASSE ignore : 8 caracteres au moins, avec une lettre et un chiffre.');
      } else if (!(await prisma.identifiant.findUnique({ where: { telephone }, select: { telephone: true } }))) {
        await prisma.identifiant.create({ data: { telephone, motDePasse: await hacherMotDePasse(motDePasse) } });
        journal.info(`Mot de passe de l'administrateur defini : ${telephone}`);
      }
    }
  } else {
    const direction = await prisma.personnel.count({ where: { poste: { in: ['ADMIN', 'SUPERVISEUR'] }, actif: true } });
    if (direction === 0) {
      journal.warn(
        'Aucun administrateur : renseignez ADMIN_TELEPHONE (format +243XXXXXXXXX) pour pouvoir ouvrir le back-office.',
      );
    }
  }
}
