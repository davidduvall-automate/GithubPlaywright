/**
 * Excel Data Loader — reads test data from a single .xlsx workbook.
 *
 * Each sheet in the workbook represents a different data category
 * (e.g. "ltl-orders", "ftl-orders", "customers").
 *
 * Row 1 = column headers, rows 2+ = data rows.
 * Business users maintain data in Excel/Google Sheets, export as .xlsx.
 */

import * as XLSX from 'xlsx';
import * as path from 'path';

const WORKBOOK_PATH = path.resolve(__dirname, '..', '..', 'test-data', 'test-data.xlsx');

let workbookCache: XLSX.WorkBook | null = null;

function getWorkbook(): XLSX.WorkBook {
  if (!workbookCache) {
    workbookCache = XLSX.readFile(WORKBOOK_PATH);
  }
  return workbookCache;
}

/**
 * Read all rows from a named sheet as typed objects.
 *
 * Column headers (row 1) become object keys.
 * Empty rows are skipped automatically.
 *
 * @example
 * const orders = readSheet<LtlOrderRow>('ltl-orders');
 * // => [{ customer_search: 'Siglers', customer_option: 'Siglers - 2983', ... }, ...]
 */
export function readSheet<T = Record<string, string>>(sheetName: string): T[] {
  const wb = getWorkbook();
  const sheet = wb.Sheets[sheetName];
  if (!sheet) {
    const available = wb.SheetNames.join(', ');
    throw new Error(
      `Sheet "${sheetName}" not found in ${WORKBOOK_PATH}.\nAvailable sheets: ${available}`,
    );
  }
  return XLSX.utils.sheet_to_json<T>(sheet, { defval: '' });
}

/**
 * Read a single row by index (0-based, after header).
 */
export function readRow<T = Record<string, string>>(sheetName: string, index: number): T {
  const rows = readSheet<T>(sheetName);
  if (index >= rows.length) {
    throw new Error(`Row index ${index} out of range. Sheet "${sheetName}" has ${rows.length} data rows.`);
  }
  return rows[index];
}

/**
 * Get the number of data rows in a sheet (excluding the header row).
 */
export function rowCount(sheetName: string): number {
  return readSheet(sheetName).length;
}

/**
 * List all sheet names in the workbook.
 */
export function listSheets(): string[] {
  return getWorkbook().SheetNames;
}

/**
 * Read all rows from a named sheet in a specific workbook file.
 * Use this when data lives in a file other than the default test-data.xlsx.
 *
 * @param filePath  Absolute path to the .xlsx file
 * @param sheetName Sheet name to read
 */
export function readSheetFromFile<T = Record<string, string>>(filePath: string, sheetName: string): T[] {
  const wb = XLSX.readFile(filePath);
  const sheet = wb.Sheets[sheetName];
  if (!sheet) {
    const available = wb.SheetNames.join(', ');
    throw new Error(
      `Sheet "${sheetName}" not found in ${filePath}.\nAvailable sheets: ${available}`,
    );
  }
  return XLSX.utils.sheet_to_json<T>(sheet, { defval: '' });
}
