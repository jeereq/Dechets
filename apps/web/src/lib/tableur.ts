/**
 * Télécharge un tableau qu'Excel ouvre directement (CSV avec « ; » et BOM UTF-8 : accents et
 * séparateurs corrects dans Excel en français).
 */
export function telechargerTableur(nomFichier: string, lignes: Array<Array<string | number>>) {
  const cellule = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const texte = '﻿' + lignes.map((l) => l.map(cellule).join(';')).join('\r\n');
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([texte], { type: 'text/csv;charset=utf-8' }));
  lien.download = nomFichier.endsWith('.csv') ? nomFichier : `${nomFichier}.csv`;
  lien.click();
  URL.revokeObjectURL(lien.href);
}
