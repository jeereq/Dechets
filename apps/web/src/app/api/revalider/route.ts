import { timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { ETIQUETTE_SITE } from '@/lib/api';

/**
 * Rafraîchissement du site public : l'API l'appelle après chaque changement fait au back-office
 * (actualités, réalisations, équipe dirigeante, communes, tarifs, réglages). Sans lui, le site
 * garde ses données en cache quelques minutes. Protégé par un secret partagé avec l'API.
 */
export async function POST(request: Request) {
  const secret = process.env.REVALIDATION_SECRET;
  const recu = request.headers.get('x-revalidation') ?? '';
  const egal = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  if (!secret || secret.length < 16 || !egal(recu, secret)) {
    return Response.json({ erreur: 'Non autorisé' }, { status: 401 });
  }
  revalidateTag(ETIQUETTE_SITE);
  return Response.json({ rafraichi: true, le: new Date().toISOString() });
}
