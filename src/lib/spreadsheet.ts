import * as XLSX from 'xlsx';

import {
  parsePlasticCsv,
  type CsvParseResult,
  type Subsidiary,
} from './circulariq';

export interface ParsedSheet {
  name: string;
  csv: string;
  rowCount: number;
}

export interface LoadedWorkbook {
  fileName: string;
  fileType: 'csv' | 'excel';
  sheets: ParsedSheet[];
}

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function isAcceptedSpreadsheetFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return lower.endsWith('.csv') || lower.endsWith('.xlsx') || lower.endsWith('.xls');
}

function normalizeMonthCell(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const yyyy = value.getFullYear();
    const mm = String(value.getMonth() + 1).padStart(2, '0');
    return `${yyyy}-${mm}`;
  }
  const str = String(value ?? '').trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 7);
  if (/^\d{4}\/\d{1,2}/.test(str)) {
    const [y, m] = str.split('/');
    return `${y}-${m.padStart(2, '0')}`;
  }
  const parsed = Date.parse(str);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  return str;
}

function escapeCsvCell(value: unknown): string {
  const raw = value instanceof Date
    ? normalizeMonthCell(value)
    : String(value ?? '').trim();
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function rowsToNormalizedCsv(rows: unknown[][]): { csv: string; dataRowCount: number } {
  const nonEmpty = rows.filter((row) =>
    Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''),
  );
  if (nonEmpty.length === 0) return { csv: '', dataRowCount: 0 };

  const headerRow = nonEmpty[0].map((cell) => String(cell ?? '').trim());
  const monthIdx = headerRow.findIndex((h) => h.toLowerCase() === 'month');

  const lines: string[] = [headerRow.map(escapeCsvCell).join(',')];
  for (let i = 1; i < nonEmpty.length; i++) {
    const row = nonEmpty[i];
    const normalized = headerRow.map((_, colIdx) => {
      const cell = colIdx < row.length ? row[colIdx] : '';
      if (colIdx === monthIdx) return escapeCsvCell(normalizeMonthCell(cell));
      return escapeCsvCell(cell);
    });
    lines.push(normalized.join(','));
  }

  return { csv: lines.join('\n'), dataRowCount: Math.max(0, nonEmpty.length - 1) };
}

export async function loadSpreadsheetWorkbook(file: File): Promise<LoadedWorkbook> {
  if (!isAcceptedSpreadsheetFile(file)) {
    throw new Error('Unsupported file type. Please upload a .csv, .xlsx, or .xls file.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File is larger than 10 MB. Please split it into smaller batches.');
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv')) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    return {
      fileName: file.name,
      fileType: 'csv',
      sheets: [
        {
          name: 'CSV Data',
          csv: text,
          rowCount: Math.max(0, lines.length - 1),
        },
      ],
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheets: ParsedSheet[] = [];

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    if (!ws) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    const { csv, dataRowCount } = rowsToNormalizedCsv(matrix);
    if (csv && dataRowCount > 0) {
      sheets.push({ name: sheetName, csv, rowCount: dataRowCount });
    }
  }

  if (sheets.length === 0) {
    throw new Error('No data rows were found in this workbook.');
  }

  return {
    fileName: file.name,
    fileType: 'excel',
    sheets,
  };
}

function matchSheetToSubsidiary(
  sheetName: string,
  subsidiaries: Subsidiary[],
): Subsidiary | undefined {
  const needle = sheetName.trim().toLowerCase();
  if (!needle) return undefined;
  return (
    subsidiaries.find((s) => s.name.toLowerCase() === needle) ??
    subsidiaries.find((s) => s.town.toLowerCase() === needle) ??
    subsidiaries.find((s) => s.name.toLowerCase().includes(needle)) ??
    subsidiaries.find((s) => needle.includes(s.town.toLowerCase()))
  );
}

export function parseWorkbookSheets(
  workbook: LoadedWorkbook,
  selectedSheetName: string, // '__ALL__' or specific sheet name
  options: {
    subsidiaries: Subsidiary[];
    defaultSubsidiaryId?: string;
    matchSheetNamesToBranch?: boolean;
  },
): CsvParseResult {
  const targets =
    selectedSheetName === '__ALL__'
      ? workbook.sheets
      : workbook.sheets.filter((s) => s.name === selectedSheetName);

  const validEntries: CsvParseResult['validEntries'] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const showSheetPrefix = targets.length > 1;

  for (const sheet of targets) {
    const inferredBranch =
      options.matchSheetNamesToBranch && options.subsidiaries.length > 0
        ? matchSheetToSubsidiary(sheet.name, options.subsidiaries)
        : undefined;

    const result = parsePlasticCsv(sheet.csv, {
      subsidiaries: options.subsidiaries,
      defaultSubsidiaryId: inferredBranch?.id ?? options.defaultSubsidiaryId,
    });

    validEntries.push(...result.validEntries);
    const prefix = showSheetPrefix ? `[${sheet.name}] ` : '';
    errors.push(...result.errors.map((err) => `${prefix}${err}`));
    warnings.push(...result.warnings.map((w) => `${prefix}${w}`));
  }

  return { validEntries, errors, warnings };
}

export function downloadExcelTemplate(subsidiaries: Subsidiary[] = []) {
  const sub1 = subsidiaries[0]?.name ?? 'Nairobi HQ';
  const sub2 = subsidiaries[1]?.town ?? 'Mombasa';
  const sub3 = subsidiaries[2]?.town ?? 'Kisumu';

  const sampleRows = [
    {
      month: '2026-11',
      subsidiary: sub1,
      material: 'PET',
      category: 'Bottles & Jars',
      weightKg: 4500,
      recycledPct: 32,
      notes: '500ml beverage bottles',
    },
    {
      month: '2026-11',
      subsidiary: sub2,
      material: 'LDPE',
      category: 'Films & Wraps',
      weightKg: 1800,
      recycledPct: 14,
      notes: 'Pallet shrink wrap',
    },
    {
      month: '2026-11',
      subsidiary: sub3,
      material: 'Multi-layer',
      category: 'Sachets & Pouches',
      weightKg: 950,
      recycledPct: 0,
      notes: 'Retail condiment pouches',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 12 },
    { wch: 22 },
    { wch: 14 },
    { wch: 20 },
    { wch: 12 },
    { wch: 13 },
    { wch: 28 },
  ];

  const guideRows = [
    { Column: 'month', Required: 'Yes', Notes: 'Format YYYY-MM (Excel dates are also converted automatically).' },
    { Column: 'subsidiary', Required: 'No', Notes: 'Branch name or town (also accepts branch, town, location, or site).' },
    { Column: 'material', Required: 'Yes', Notes: 'PET, HDPE, LDPE, PP, PS, PVC, Multi-layer, or Other.' },
    { Column: 'category', Required: 'No', Notes: 'Bottles & Jars, Films & Wraps, Rigid Containers, Sachets & Pouches, Crates & Pallets, or Other.' },
    { Column: 'weightKg', Required: 'Yes', Notes: 'Positive number in kilograms.' },
    { Column: 'recycledPct', Required: 'No', Notes: '0 to 100 (defaults to 0).' },
    { Column: 'notes', Required: 'No', Notes: 'Optional line/batch description.' },
  ];
  const guideSheet = XLSX.utils.json_to_sheet(guideRows);
  guideSheet['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 68 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Plastic Logs');
  XLSX.utils.book_append_sheet(wb, guideSheet, 'Instructions');
  XLSX.writeFile(wb, 'circulariq-plastic-template.xlsx');
}
