import { strToU8, zipSync } from 'fflate';

/** A minimal .xlsx with these rows, its texts shared like the ones the bank makes. */
export function makeXlsx(rows: string[][]): Uint8Array<ArrayBuffer> {
  const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const texts = rows.flat();
  let index = 0;
  const sheetRows = rows.map((row, r) => {
    const cells = row.map((text, c) => {
      const i = index++;
      // Empty cells are left out, as in a real file
      return text ? `<c r="${String.fromCharCode(65 + c)}${r + 1}" t="s"><v>${i}</v></c>` : '';
    });
    return `<row r="${r + 1}">${cells.join('')}</row>`;
  });
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const file = zipSync({
    'xl/worksheets/sheet1.xml': strToU8(
      `<?xml version="1.0"?><worksheet ${ns}><sheetData>${sheetRows.join('')}</sheetData></worksheet>`,
    ),
    'xl/sharedStrings.xml': strToU8(
      `<?xml version="1.0"?><sst ${ns}>${texts.map((t) => `<si><t>${escape(t)}</t></si>`).join('')}</sst>`,
    ),
  });
  return new Uint8Array(file);
}

/** Invented movements, in the layout of the Excel of Santander. */
export const STATEMENT_ROWS: string[][] = [
  ['Cuenta inventada', '', '', 'Titular', ''],
  ['ES00 0000 0000 0000 0000 0000', '', '', '03/12/2026 | 10:00:00'],
  [],
  ['Movimientos'],
  ['Fecha operación', 'Fecha valor', 'Concepto', 'Importe', 'Saldo', 'Divisa'],
  ['03/12/2026', '03/12/2026', 'Nomina Empresa Inventada', '1.500,00', '2.440,00', 'EUR'],
  ['02/12/2026', '01/12/2026', 'Compra Tienda & Cia', '−10,00', '940,00', 'EUR'],
  ['02/12/2026', '01/12/2026', 'Devolucion Tienda & Cia', '10,00', '950,00', 'EUR'],
  ['02/12/2026', '01/12/2026', 'Compra Tienda & Cia', '−10,00', '940,00', 'EUR'],
  ['30/11/2026', '30/11/2026', 'Recibo Luz', '−50,00', '950,00', 'EUR'],
];
