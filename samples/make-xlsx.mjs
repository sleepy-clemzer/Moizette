// Régénère samples/depenses.xlsx : node samples/make-xlsx.mjs
import { writeFileSync } from 'node:fs';
import * as XLSX from 'xlsx';

const serial = (y, m, d) => Date.UTC(y, m - 1, d) / 86_400_000 + 25_569;
const sheet = XLSX.utils.aoa_to_sheet([
  ['Date', 'Libellé', 'Catégorie', 'Montant'],
  [serial(2026, 12, 1), 'Loyer décembre', 'Logement', 750],
  [serial(2026, 12, 3), 'Marché', 'Courses', 23.4],
  [serial(2026, 12, 5), 'Cinéma', 'Loisirs', 11.899999999999999],
  ['06/12/2026', 'Pharmacie', 'santé', '8,20 €'],
  [serial(2026, 12, 7), 'Montant oublié', 'Divers', null],
]);
for (const row of [2, 3, 4, 6]) sheet[`A${row}`].z = 'dd/mm/yyyy';
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([]), 'Vide');
XLSX.utils.book_append_sheet(book, sheet, 'Décembre');
writeFileSync(new URL('./depenses.xlsx', import.meta.url), XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
