/** Le moteur de l’assistant trouve la bonne fiche pour des questions réelles (pnpm --filter @benime/web test:assistant). */
import { BASE_GESTION } from './base-gestion';
import { BASE_TERRAIN } from './base-terrain';
import { BASE_ABONNE } from './base-abonne';
import { BASE_SITE } from './base-site';
import { chercher, pourPoste, politesse } from './moteur';
const cas: Array<[string, any[], string | null]> = [
  ['comment ajouter un abonné ?', BASE_GESTION, 'ajouter-abonne'],
  ['je veux encaisser 10 dollars', BASE_GESTION, 'encaisser'],
  ['ou voir les pannes', BASE_GESTION, 'incidents'],
  ['changer le prix du passage', BASE_GESTION, 'tarifs'],
  ['vidange du camion', BASE_GESTION, 'entretien'],
  ['différence entre planning et tournées', BASE_GESTION, 'planning-vs-tournees'],
  ['taux du dollar', BASE_GESTION, 'devises'],
  ['rapport excel des couts', BASE_GESTION, 'couts'],
  ['donner des gants à un éboueur', BASE_GESTION, 'equipements'],
  ['mot de passe oublié', BASE_GESTION, 'compte'],
  ['valider une inscription', BASE_GESTION, 'valider'],
  ['xyzzy plop', BASE_GESTION, null],
  ['pas de réseau', BASE_TERRAIN, 'hors-ligne'],
  ['signaler une panne du tricycle', BASE_TERRAIN, 'probleme'],
  ['noter les sacs collectés', BASE_TERRAIN, 'passage'],
  ['kilométrage au départ', BASE_TERRAIN, 'depart'],
  ['recharger avec mpesa', BASE_ABONNE.fr, 'recharger'],
  ['ou sont mes reçus', BASE_ABONNE.fr, 'recus'],
  ['how do I top up', BASE_ABONNE.en, 'recharger'],
  ['combien coute un abonnement', BASE_SITE.fr, 'prix'],
  ['passez vous à limete', BASE_SITE.fr, 'zones'],
  ['comment s’abonner', BASE_SITE.fr, 'abonner'],
  ['how much does it cost', BASE_SITE.en, 'prix'],
  ['que deviennent les plastiques', BASE_SITE.fr, 'dechets'],
];
let ko = 0;
for (const [q, base, attendu] of cas) {
  const r = chercher(q, base);
  const id = r.fiche?.id ?? null;
  if (id !== attendu) { ko++; console.log('KO', q, '->', id, 'attendu', attendu, r.proches.map((f) => f.id)); }
}
const rec = pourPoste(BASE_GESTION, 'RECOUVREMENT', ['abonnes.voir', 'paiements.encaisser']).map((f) => f.id);
if (rec.includes('tarifs') || !rec.includes('encaisser')) { ko++; console.log('KO filtre poste', rec); }
if (!politesse('Bonjour', 'fr') || politesse('bonjour comment encaisser un paiement', 'fr')) { ko++; console.log('KO politesse'); }
console.log(ko ? `${ko} échec(s)` : `Moteur de l’assistant : ${cas.length} questions, tout est bon.`);
process.exit(ko ? 1 : 0);
