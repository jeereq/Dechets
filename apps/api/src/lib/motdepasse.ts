import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';

const scrypt = promisify(scryptCallback) as (mdp: string, sel: Buffer, longueur: number) => Promise<Buffer>;

const LONGUEUR = 64;

/** Regle commune a la creation, au changement et a la reinitialisation. */
export const motDePasseSchema = z
  .string()
  .min(8, 'Le mot de passe doit avoir au moins 8 caractères.')
  .max(128, 'Le mot de passe est trop long.')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Le mot de passe doit contenir au moins une lettre et un chiffre.');

/** Empreinte « scrypt$sel$hash » : le mot de passe n'est jamais garde en clair. */
export async function hacherMotDePasse(motDePasse: string): Promise<string> {
  const sel = randomBytes(16);
  const hash = await scrypt(motDePasse.normalize('NFKC'), sel, LONGUEUR);
  return `scrypt$${sel.toString('base64url')}$${hash.toString('base64url')}`;
}

// Empreinte factice : on fait le meme calcul pour un numero inconnu, afin que le temps de
// reponse ne revele pas si le numero a un mot de passe.
const FACTICE = `scrypt$${Buffer.alloc(16).toString('base64url')}$${Buffer.alloc(LONGUEUR).toString('base64url')}`;

export async function verifierMotDePasse(motDePasse: string, empreinte: string | null): Promise<boolean> {
  const [algo, sel, hash] = (empreinte ?? FACTICE).split('$');
  if (algo !== 'scrypt' || !sel || !hash) return false;
  const attendu = Buffer.from(hash, 'base64url');
  const calcule = await scrypt(motDePasse.normalize('NFKC'), Buffer.from(sel, 'base64url'), attendu.length);
  return timingSafeEqual(calcule, attendu) && empreinte !== null;
}
