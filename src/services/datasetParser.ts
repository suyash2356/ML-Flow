import { BROWSER_DATASET_MAX_BYTES } from './datasetStorage';

export type SupportedDatasetFormat = 'csv' | 'json' | 'xlsx';

export interface ColumnMetadata {
  name: string;
  type: 'number' | 'boolean' | 'date' | 'string';
}

export interface ParsedDatasetResult {
  format: SupportedDatasetFormat;
  rowCount: number;
  columnCount: number;
  columns: ColumnMetadata[];
  previewRows: Record<string, unknown>[];
  fingerprint: string;
}

export function detectDatasetFormat(filename: string): SupportedDatasetFormat | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return 'xlsx';
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function inferColumnType(values: unknown[]): ColumnMetadata['type'] {
  const nonEmpty = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
  if (nonEmpty.length === 0) return 'string';

  if (nonEmpty.every((v) => typeof v === 'boolean' || v === 'true' || v === 'false')) {
    return 'boolean';
  }
  if (nonEmpty.every((v) => !Number.isNaN(Number(v)) && String(v).trim() !== '')) {
    return 'number';
  }
  if (
    nonEmpty.every((v) => {
      const s = String(v).trim();
      return s.length >= 6 && !Number.isNaN(Date.parse(s));
    })
  ) {
    return 'date';
  }
  return 'string';
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

async function computeFingerprint(file: Blob): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return `size-${file.size}`;
  }
  const slice = file.slice(0, Math.min(file.size, 1024 * 1024));
  const buf = await slice.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 24);
}

export async function parseDatasetFile(file: File): Promise<ParsedDatasetResult> {
  const format = detectDatasetFormat(file.name);
  if (!format) {
    throw new Error(
      `Unsupported file format for "${file.name}". Supported browser formats are CSV, JSON, and XLSX.`,
    );
  }

  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }

  if (file.size >= BROWSER_DATASET_MAX_BYTES) {
    throw new Error(
      `File size (${formatBytes(file.size)}) exceeds the 50 MB Browser Mode limit. Local Agent mode (coming soon) is required for files 50 MB or larger.`,
    );
  }

  const fingerprint = await computeFingerprint(file);

  if (format === 'csv') {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      throw new Error('CSV file must contain a header row and at least one data row.');
    }
    const headers = parseCsvLine(lines[0]).map((h, i) => h || `column_${i + 1}`);
    const previewLimit = Math.min(lines.length - 1, 25);
    const previewRows: Record<string, unknown>[] = [];

    for (let i = 1; i <= previewLimit; i++) {
      const cells = parseCsvLine(lines[i]);
      const row: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        row[h] = cells[idx] ?? '';
      });
      previewRows.push(row);
    }

    const columns: ColumnMetadata[] = headers.map((h) => ({
      name: h,
      type: inferColumnType(previewRows.map((r) => r[h])),
    }));

    return {
      format,
      rowCount: lines.length - 1,
      columnCount: headers.length,
      columns,
      previewRows,
      fingerprint,
    };
  }

  if (format === 'json') {
    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON file. Could not parse JSON contents.');
    }

    const rowsArray = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { data?: unknown[] }).data)
        ? (parsed as { data: unknown[] }).data
        : null;

    if (!rowsArray || rowsArray.length === 0) {
      throw new Error('JSON file must contain a non-empty array of objects (or { data: [...] }).');
    }

    const firstObj = rowsArray[0];
    if (!firstObj || typeof firstObj !== 'object' || Array.isArray(firstObj)) {
      throw new Error('JSON rows must be objects with key-value pairs.');
    }

    const headers = Object.keys(firstObj as Record<string, unknown>);
    const previewRows = rowsArray.slice(0, 25) as Record<string, unknown>[];
    const columns: ColumnMetadata[] = headers.map((h) => ({
      name: h,
      type: inferColumnType(previewRows.map((r) => r[h])),
    }));

    return {
      format,
      rowCount: rowsArray.length,
      columnCount: headers.length,
      columns,
      previewRows,
      fingerprint,
    };
  }

  // Zero-dependency browser XLSX parser (ZIP + XML via DecompressionStream)
  const buf = await file.arrayBuffer();
  const rows = await parseXlsxBuffer(buf);
  if (rows.length === 0) {
    throw new Error('XLSX sheet is empty.');
  }

  const headers = Object.keys(rows[0]);
  const previewRows = rows.slice(0, 25);
  const columns: ColumnMetadata[] = headers.map((h) => ({
    name: h,
    type: inferColumnType(previewRows.map((r) => r[h])),
  }));

  return {
    format,
    rowCount: rows.length,
    columnCount: headers.length,
    columns,
    previewRows,
    fingerprint,
  };
}

async function inflateRaw(compressed: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support DecompressionStream for XLSX parsing.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  await writer.write(copy);
  await writer.close();
  const text = await new Response(ds.readable).text();
  return text;
}

async function extractZipEntries(buf: ArrayBuffer): Promise<Map<string, string>> {
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  const entries = new Map<string, string>();
  let offset = 0;

  while (offset + 30 <= bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const compression = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(bytes.slice(offset + 30, offset + 30 + nameLen));
    const dataStart = offset + 30 + nameLen + extraLen;
    const dataSlice = bytes.slice(dataStart, dataStart + compSize);

    if (name.endsWith('.xml')) {
      if (compression === 0) {
        entries.set(name, new TextDecoder().decode(dataSlice));
      } else if (compression === 8) {
        entries.set(name, await inflateRaw(dataSlice));
      }
    }
    offset = dataStart + compSize;
  }
  return entries;
}

async function parseXlsxBuffer(buf: ArrayBuffer): Promise<Record<string, unknown>[]> {
  const entries = await extractZipEntries(buf);
  const sheetXml = entries.get('xl/worksheets/sheet1.xml');
  if (!sheetXml) {
    throw new Error('Could not find worksheet data in XLSX file.');
  }

  const sharedStrings: string[] = [];
  const ssXml = entries.get('xl/sharedStrings.xml');
  if (ssXml) {
    const ssDoc = new DOMParser().parseFromString(ssXml, 'application/xml');
    const siNodes = Array.from(ssDoc.getElementsByTagName('si'));
    for (const si of siNodes) {
      sharedStrings.push(si.textContent ?? '');
    }
  }

  const doc = new DOMParser().parseFromString(sheetXml, 'application/xml');
  const rowNodes = Array.from(doc.getElementsByTagName('row'));
  if (rowNodes.length < 2) return [];

  const readRow = (rowEl: Element): string[] => {
    const cells = Array.from(rowEl.getElementsByTagName('c'));
    return cells.map((c) => {
      const type = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      if (type === 's') {
        return sharedStrings[Number(v)] ?? '';
      }
      if (type === 'inlineStr') {
        return c.getElementsByTagName('is')[0]?.textContent ?? '';
      }
      return v;
    });
  };

  const headers = readRow(rowNodes[0]).map((h, i) => h.trim() || `column_${i + 1}`);
  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < rowNodes.length; i++) {
    const vals = readRow(rowNodes[i]);
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    rows.push(obj);
  }
  return rows;
}
