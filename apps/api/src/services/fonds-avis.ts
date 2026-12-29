import { droitsDe } from '../lib/acces.js';
import { noter } from '../lib/journal.js';
import { prisma } from '../prisma.js';
import { prevenirPersonnel } from './alertes.js';

/** « 15 000 FC », « 20 USD ». */
export const montantLisible = (montant: number, devise: string) =>
  `${montant.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} ${devise === 'CDF' ? 'FC' : devise}`;

/** Les personnes qui peuvent décider : la direction et les rôles qui ont « paiements.verser ». */
export async function decideurs() {
  const actifs = await prisma.personnel.findMany({ where: { actif: true, supprimeLe: null }, include: { role: true } });
  const ok = await Promise.all(actifs.map(async (p) => ((await droitsDe(p)).includes('paiements.verser') ? p : null)));
  return ok.filter((p): p is NonNullable<typeof p> => p !== null);
}

/**
 * Prévient au bon moment : les décideurs d'une nouvelle demande, l'agent de la décision et du paiement.
 * Un échec d'envoi n'arrête rien ; tout est aussi noté dans les notifications du back-office.
 */
export async function avisFonds(demandeId: string, quoi: 'demandee' | 'accordee' | 'payee' | 'refusee' | 'versee' | 'echec') {
  const d = await prisma.demandeFonds.findUnique({ where: { id: demandeId }, include: { personnel: true } });
  if (!d) return;
  const somme = montantLisible(d.montant, d.devise);
  try {
    if (quoi === 'demandee') {
      await noter({ id: d.personnelId, nom: d.personnel.nom }, 'paiements', 'Demande de fonds', `${d.reference} · ${somme} · ${d.motif}`);
      const texte = `BENIME : demande de fonds ${d.reference} de ${d.personnel.nom} : ${somme} (${d.motif.slice(0, 60)}). A traiter dans Paiements > Fonds de l'equipe.`;
      for (const p of await decideurs()) if (p.id !== d.personnelId) await prevenirPersonnel(p, 'fonds_equipe', texte).catch(() => undefined);
      return;
    }
    if (quoi === 'echec') {
      await noter({ nom: 'FlexPay' }, 'paiements', 'Fonds non versés', `${d.reference} · ${somme} à ${d.personnel.nom} : à repayer`);
      return;
    }
    const texte = {
      accordee: `BENIME : votre demande ${d.reference} (${somme}) est accordee. L'argent arrive sur votre Mobile Money.`,
      payee: `BENIME : ${somme} vous ont ete remis en especes pour la demande ${d.reference}.`,
      versee: `BENIME : ${somme} ont ete envoyes sur votre Mobile Money (${d.reference}).`,
      refusee: `BENIME : votre demande ${d.reference} (${somme}) est refusee.${d.reponse ? ` Motif : ${d.reponse.slice(0, 80)}` : ''}`,
    }[quoi];
    await prevenirPersonnel(d.personnel, 'fonds_equipe', texte);
  } catch {
    // un avis qui ne part pas ne change rien à la demande
  }
}
