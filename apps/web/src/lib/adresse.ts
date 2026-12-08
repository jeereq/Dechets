/**
 * « Avenue X, n° 12 » sans doublon quand l'avenue est déjà saisie avec son mot
 * (« Av. Kasa-Vubu », « Avenue de la Paix », « Boulevard du 30 Juin »…).
 */
export function avenueLisible(avenue: string, mot = 'Avenue') {
  const nom = avenue.trim();
  return /^(av\.?|avenue|bd\.?|boulevard|rue|route|ave\.?|place|chauss[ée]e)(\s|$)/i.test(nom) ? nom : `${mot} ${nom}`;
}
