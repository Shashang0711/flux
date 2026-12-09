import ExcelJS from 'exceljs';
import {
  GEO_IMPORT_COLUMNS,
  MAX_GEO_IMPORT_ROWS,
  normaliseHeader,
  parseCsv,
  type GeoImportColumn,
  type GeoImportKind,
} from '@flux/shared';
import { AppException } from '../../common/errors/app.exception';

/** One data row: its row number in the spreadsheet (header = 1) and its cells by column key. */
export interface SheetRow {
  row: number;
  /** Cell text by column key; a key is missing when the file has no such column. */
  values: Record<string, string>;
}

export interface Sheet {
  /** Worksheet name (xlsx), or null for CSV. */
  name: string | null;
  /** Column keys the file has (optional columns it lacks are left unchanged on import). */
  columns: Set<string>;
  rows: SheetRow[];
}

const startsWith = (buffer: Buffer, ...bytes: number[]) => bytes.every((b, i) => buffer[i] === b);

/** Text of an ExcelJS cell value: numbers as typed, formulas by their result, links by text. */
function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('result' in value) return cellText(value.result as ExcelJS.CellValue);
    if ('richText' in value) return value.richText.map((r) => r.text).join('');
    if ('text' in value) return String(value.text);
    // { error: '#N/A' } and other unknown values read as empty.
    return '';
  }
  return String(value);
}

/**
 * Maps the header row to the import's columns: column key → cell index. Each column takes the
 * first header matching its aliases in order of preference, and a header is used once.
 */
function mapHeader(header: string[], columns: readonly GeoImportColumn[]): Map<string, number> {
  const normalised = header.map(normaliseHeader);
  const used = new Set<number>();
  const map = new Map<string, number>();
  for (const column of columns) {
    for (const alias of column.aliases) {
      const index = normalised.findIndex((h, i) => h === alias && !used.has(i));
      if (index >= 0) {
        map.set(column.key, index);
        used.add(index);
        break;
      }
    }
  }
  return map;
}

function missingRequired(map: Map<string, number>, columns: readonly GeoImportColumn[]): string[] {
  return columns.filter((c) => c.required && !map.has(c.key)).map((c) => c.label);
}

function toSheet(
  name: string | null,
  map: Map<string, number>,
  rows: { row: number; cells: string[] }[],
): Sheet {
  const out: SheetRow[] = [];
  for (const { row, cells } of rows) {
    const values: Record<string, string> = {};
    for (const [key, index] of map) values[key] = (cells[index] ?? '').trim();
    // Rows with no value in any import column (totals, blank formatting) are not data.
    if (Object.values(values).some((v) => v !== '')) out.push({ row, values });
  }
  if (out.length > MAX_GEO_IMPORT_ROWS) {
    throw AppException.badRequest(
      `The file has ${out.length} rows; import at most ${MAX_GEO_IMPORT_ROWS} at a time`,
    );
  }
  return { name, columns: new Set(map.keys()), rows: out };
}

function noColumns(kind: GeoImportKind, missing: string[]): AppException {
  return AppException.badRequest(
    `The file has no ${missing.join(', ')} column${missing.length > 1 ? 's' : ''} for a ${kind} import`,
    missing.map((label) => ({ path: 'file', message: `Missing column: ${label}` })),
  );
}

async function readXlsx(buffer: Buffer, kind: GeoImportKind): Promise<Sheet> {
  const columns = GEO_IMPORT_COLUMNS[kind];
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw AppException.badRequest('The file could not be read as an Excel workbook');
  }
  let firstMissing: string[] | null = null;
  // The first visible worksheet with the import's columns (a workbook may hold several lists).
  for (const sheet of workbook.worksheets) {
    if (sheet.state !== 'visible') continue;
    let headerRow = 0;
    const rows: { row: number; cells: string[] }[] = [];
    let map = new Map<string, number>();
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      // row.values is 1-based (index 0 is empty).
      const cells = (row.values as ExcelJS.CellValue[]).slice(1).map(cellText);
      if (headerRow === 0) {
        headerRow = rowNumber;
        map = mapHeader(cells, columns);
        return;
      }
      rows.push({ row: rowNumber, cells });
    });
    if (headerRow === 0) continue;
    const missing = missingRequired(map, columns);
    if (missing.length === 0) return toSheet(sheet.name, map, rows);
    firstMissing ??= missing;
  }
  throw noColumns(kind, firstMissing ?? columns.filter((c) => c.required).map((c) => c.label));
}

function readCsv(buffer: Buffer, kind: GeoImportKind): Sheet {
  if (buffer.includes(0)) {
    throw AppException.badRequest('Upload an Excel workbook (.xlsx) or a CSV file');
  }
  // UTF-8 (Excel's "CSV UTF-8"); anything else is read as Windows-1252, Excel's other CSV.
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    text = new TextDecoder('windows-1252').decode(buffer);
  }
  const [header, ...rest] = parseCsv(text);
  if (!header) throw AppException.badRequest('The file is empty');
  const columns = GEO_IMPORT_COLUMNS[kind];
  const map = mapHeader(header, columns);
  const missing = missingRequired(map, columns);
  if (missing.length > 0) throw noColumns(kind, missing);
  // parseCsv drops blank lines, so numbers count data lines after the header.
  return toSheet(
    null,
    map,
    rest.map((cells, i) => ({ row: i + 2, cells })),
  );
}

/** Reads an import file: .xlsx (by its zip signature) or CSV text. */
export async function readSpreadsheet(buffer: Buffer, kind: GeoImportKind): Promise<Sheet> {
  if (buffer.length === 0) throw AppException.badRequest('The file is empty');
  if (startsWith(buffer, 0x50, 0x4b, 0x03, 0x04)) return readXlsx(buffer, kind);
  if (startsWith(buffer, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) {
    throw AppException.badRequest(
      'Excel 97–2003 workbooks (.xls) are not supported: save the file as .xlsx or CSV',
    );
  }
  return readCsv(buffer, kind);
}
