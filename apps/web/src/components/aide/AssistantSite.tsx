'use client';

import { usePathname, useRouter } from 'next/navigation';
import { getCommunes, getTarifs } from '@/lib/api';
import { BASE_SITE } from '@/lib/assistant/base-site';
import type { Fiche } from '@/lib/assistant/moteur';
import { formaterPrix } from '@/lib/format';
import { CHEMINS, lien, type Locale } from '@/lib/i18n';
import { Assistant } from './Assistant';

/** Les applications (espace abonné, back-office, terrain) ont leur propre assistant. */
const APPLIS = /^\/(fr|en)\/(espace|gestion|terrain)(\/|$)/;

/**
 * Assistant du site public. Les réponses sur les prix et les zones sont complétées en direct :
 * tarifs de référence et communes ouvertes lus dans l'API.
 */
export function AssistantSite({ locale }: { locale: Locale }) {
  const chemin = usePathname();
  const router = useRouter();
  const langue = locale === 'en' ? 'en' : 'fr';
  if (APPLIS.test(chemin ?? '')) return null;

  async function completer(fiche: Fiche): Promise<string[]> {
    if (fiche.id === 'prix') {
      const tarifs = await getTarifs();
      const ref = (formule: string) => tarifs.find((t) => t.formule === formule && t.reference);
      const passage = ref('PAR_PASSAGE');
      const mois = ref('MENSUELLE');
      const nom = (t: { nomFr: string; nomEn: string | null }) => (langue === 'en' && t.nomEn ? t.nomEn : t.nomFr).toLowerCase();
      const lignes: string[] = [];
      if (passage) lignes.push(langue === 'en' ? `• ${formaterPrix(passage.montant, passage.devise)} per pickup (${nom(passage)})` : `• ${formaterPrix(passage.montant, passage.devise)} par passage (${nom(passage)})`);
      if (mois) lignes.push(langue === 'en' ? `• ${formaterPrix(mois.montant, mois.devise)} per month (${nom(mois)})` : `• ${formaterPrix(mois.montant, mois.devise)} par mois (${nom(mois)})`);
      return lignes;
    }
    if (fiche.id === 'zones') {
      const ouvertes = (await getCommunes()).filter((c) => c.statut === 'OUVERTE').map((c) => c.nom);
      if (!ouvertes.length) return [];
      return [langue === 'en' ? `Served today: ${ouvertes.join(', ')}.` : `Desservi aujourd’hui : ${ouvertes.join(', ')}.`];
    }
    return [];
  }

  return (
    <Assistant
      langue={langue}
      fiches={BASE_SITE[langue]}
      titre={langue === 'en' ? 'BENIME assistant' : 'Assistant BENIME'}
      accueil={langue === 'en' ? 'Hello! I answer your questions about BENIME: prices, areas, how to subscribe and pay.' : 'Bonjour ! Je réponds à vos questions sur BENIME : prix, zones desservies, abonnement, paiement.'}
      suggestions={['prix', 'zones', 'abonner', 'payer', 'contact']}
      completer={completer}
      onAction={(cible) => {
        const cle = cible.replace('lien:', '') as keyof typeof CHEMINS;
        if (cle in CHEMINS) router.push(lien(locale, cle));
      }}
    />
  );
}
