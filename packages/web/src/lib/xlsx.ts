import { strFromU8, unzipSync } from 'fflate';

const textOf = (element: Element, tag: string): string =>
  Array.from(element.getElementsByTagName(tag), (t) => t.textContent ?? '').join('');

/** "C7" → 2 */
function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  return [...letters].reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

/** Text of every cell of the first sheet of an .xlsx file. Throws when it is not one. */
export function readXlsx(content: Uint8Array): string[][] {
  const files = unzipSync(content, {
    filter: ({ name }) => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(name),
  });
  const parse = (name: string): Document | null =>
    files[name] ? new DOMParser().parseFromString(strFromU8(files[name]), 'text/xml') : null;

  const sheet = parse('xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error('The file has no sheets');
  const shared = Array.from(
    parse('xl/sharedStrings.xml')?.getElementsByTagName('si') ?? [],
    (item) => textOf(item, 't'),
  );

  return Array.from(sheet.getElementsByTagName('row'), (row) => {
    const cells: string[] = [];
    for (const cell of Array.from(row.getElementsByTagName('c'))) {
      const value = textOf(cell, 'v');
      const type = cell.getAttribute('t');
      cells[columnIndex(cell.getAttribute('r') ?? '')] =
        type === 's'
          ? (shared[Number(value)] ?? '')
          : type === 'inlineStr'
            ? textOf(cell, 't')
            : value;
    }
    return Array.from(cells, (cell) => cell ?? '');
  });
}
