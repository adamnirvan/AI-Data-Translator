import crypto from 'node:crypto';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  ChartDataPoint,
  ChartSeriesSpec,
  ClarificationInput,
  ColumnInferredType,
  ColumnProfile,
  ComputedMetric,
  DataQualityIssue,
  ParsedDatasetPayload,
} from '../shared/types.ts';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_ROWS = 50_000;
export const MAX_COLUMNS = 100;

export class DatasetValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'DatasetValidationError';
    this.statusCode = statusCode;
  }
}

export interface RawTableData {
  fileName: string;
  fileSize: number;
  format: 'csv' | 'xlsx';
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  rows: Record<string, unknown>[];
}

const MISSING_TOKENS = new Set([
  '',
  'na',
  'n/a',
  'null',
  'none',
  'nil',
  'nan',
  '-',
  '—',
  'undefined',
]);

export function isMissingValue(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  if (typeof val === 'string') {
    return MISSING_TOKENS.has(val.trim().toLowerCase());
  }
  return false;
}

export function parseNumericValue(val: unknown): number | null {
  if (isMissingValue(val)) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'boolean') return null;
  if (val instanceof Date) return null;

  let str = String(val).trim();
  if (!str) return null;

  // Strip common currency prefixes/suffixes only if followed by numbers
  str = str.replace(/^(rp\.?|idr|usd|\$|€|£)\s*/i, '').trim();
  str = str.replace(/\s*(idr|usd)$/i, '').trim();

  // Plain number
  if (/^-?\d+(\.\d+)?$/.test(str)) {
    const n = Number(str);
    return Number.isFinite(n) ? n : null;
  }

  // US thousands: 1,234,567 or 1,234,567.89
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(str)) {
    const n = Number(str.replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  // Indonesian thousands: 1.234.567 or 1.234.567,89
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(str)) {
    const n = Number(str.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  // Simple comma decimal: 125,5 or 12,75
  if (/^-?\d+,\d{1,4}$/.test(str)) {
    const n = Number(str.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }

  return null;
}

export function parseDateValue(val: unknown): Date | null {
  if (isMissingValue(val)) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'number' || typeof val === 'boolean') return null;

  const str = String(val).trim();
  // Require date-like separators or ISO pattern so plain numbers aren't parsed as dates
  if (
    !/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(str) &&
    !/^\d{1,2}[-/]\d{1,2}[-/]\d{4}/.test(str)
  ) {
    return null;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s.*)?$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  // YYYY-MM-DD or ISO timestamp
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getUTCFullYear();
  if (year < 1900 || year > 2100) return null;
  return parsed;
}

export function parseBooleanValue(val: unknown): boolean | null {
  if (isMissingValue(val)) return null;
  if (typeof val === 'boolean') return val;
  const s = String(val).trim().toLowerCase();
  if (s === 'true' || s === 'ya' || s === 'yes') return true;
  if (s === 'false' || s === 'tidak' || s === 'no') return false;
  return null;
}

function normalizeHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((h, idx) => {
    const clean = (h ?? '').trim() || `kolom_${idx + 1}`;
    const count = seen.get(clean) ?? 0;
    seen.set(clean, count + 1);
    return count === 0 ? clean : `${clean}_${count + 1}`;
  });
}

export function parseUploadedBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType = '',
  requestedSheet?: string
): RawTableData {
  if (!buffer || buffer.length === 0) {
    throw new DatasetValidationError('File kosong dan tidak memiliki data.');
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new DatasetValidationError(
      `Ukuran file melebihi batas maksimum ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB.`
    );
  }

  const lowerName = fileName.toLowerCase();
  const isCsv =
    lowerName.endsWith('.csv') ||
    mimeType === 'text/csv' ||
    mimeType === 'application/csv';
  const isXlsx =
    lowerName.endsWith('.xlsx') ||
    lowerName.endsWith('.xls') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mimeType === 'application/vnd.ms-excel';

  if (!isCsv && !isXlsx) {
    throw new DatasetValidationError(
      'Format file tidak didukung. Unggah file berformat CSV (.csv) atau Excel (.xlsx / .xls).'
    );
  }

  if (isCsv) {
    let text = buffer.toString('utf-8');
    // Strip UTF-8 BOM
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
    }
    if (!text.trim()) {
      throw new DatasetValidationError('File CSV kosong atau tidak memiliki baris header.');
    }

    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
      transformHeader: (h) => h.trim(),
    });

    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new DatasetValidationError(
        'File CSV tidak dapat dibaca. Pastikan format pemisah kolom dan tanda kutip valid.'
      );
    }

    const rawFields = parsed.meta.fields ?? [];
    if (rawFields.length === 0) {
      throw new DatasetValidationError('File CSV tidak memiliki baris header.');
    }
    if (rawFields.length > MAX_COLUMNS) {
      throw new DatasetValidationError(
        `Jumlah kolom (${rawFields.length}) melebihi batas maksimum ${MAX_COLUMNS} kolom.`
      );
    }

    const headers = normalizeHeaders(rawFields);
    const rows = parsed.data
      .filter((row) => row && Object.values(row).some((v) => !isMissingValue(v)))
      .slice(0, MAX_ROWS);

    if (parsed.data.length > MAX_ROWS) {
      throw new DatasetValidationError(
        `Jumlah baris (${parsed.data.length}) melebihi batas maksimum ${MAX_ROWS.toLocaleString('id-ID')} baris.`
      );
    }

    if (rows.length === 0) {
      throw new DatasetValidationError('File CSV hanya berisi header tanpa baris data.');
    }

    // Re-map rows if headers were normalized
    const normalizedRows = rows.map((row) => {
      const obj: Record<string, unknown> = {};
      rawFields.forEach((orig, idx) => {
        obj[headers[idx]] = row[orig] ?? null;
      });
      return obj;
    });

    return {
      fileName,
      fileSize: buffer.length,
      format: 'csv',
      sheetNames: ['Data'],
      activeSheet: 'Data',
      headers,
      rows: normalizedRows,
    };
  }

  // XLSX / XLS parsing
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  } catch {
    throw new DatasetValidationError('File Excel rusak atau bukan file XLSX/XLS yang valid.');
  }

  const sheetNames = workbook.SheetNames ?? [];
  if (sheetNames.length === 0) {
    throw new DatasetValidationError('File Excel tidak memiliki worksheet.');
  }

  const activeSheet =
    requestedSheet && sheetNames.includes(requestedSheet)
      ? requestedSheet
      : sheetNames[0];

  const sheet = workbook.Sheets[activeSheet];
  if (!sheet) {
    throw new DatasetValidationError(`Worksheet "${activeSheet}" tidak ditemukan.`);
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    blankrows: false,
  });

  if (matrix.length < 2) {
    throw new DatasetValidationError(
      `Worksheet "${activeSheet}" kosong atau hanya berisi header tanpa data.`
    );
  }

  const rawHeaderRow = (matrix[0] as unknown[]).map((cell) =>
    cell === null || cell === undefined ? '' : String(cell)
  );
  if (rawHeaderRow.length > MAX_COLUMNS) {
    throw new DatasetValidationError(
      `Jumlah kolom (${rawHeaderRow.length}) melebihi batas maksimum ${MAX_COLUMNS} kolom.`
    );
  }

  const headers = normalizeHeaders(rawHeaderRow);
  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_ROWS) {
    throw new DatasetValidationError(
      `Jumlah baris (${dataRows.length}) melebihi batas maksimum ${MAX_ROWS.toLocaleString('id-ID')} baris.`
    );
  }

  const normalizedRows: Record<string, unknown>[] = [];
  for (const rawRow of dataRows) {
    const arr = Array.isArray(rawRow) ? rawRow : [];
    const obj: Record<string, unknown> = {};
    let hasAnyValue = false;
    headers.forEach((h, idx) => {
      const val = arr[idx] ?? null;
      if (!isMissingValue(val)) hasAnyValue = true;
      obj[h] = val;
    });
    if (hasAnyValue) {
      normalizedRows.push(obj);
    }
  }

  if (normalizedRows.length === 0) {
    throw new DatasetValidationError(
      `Worksheet "${activeSheet}" tidak memiliki baris data yang valid.`
    );
  }

  return {
    fileName,
    fileSize: buffer.length,
    format: 'xlsx',
    sheetNames,
    activeSheet,
    headers,
    rows: normalizedRows,
  };
}

function isIdentifierName(colName: string): boolean {
  return /(^id$|_id$|id$|^kode|^code|^ref|reference|^sku|^nik|^no_|_no$|nomor)/i.test(
    colName.trim()
  );
}

function isAmbiguousColumnName(colName: string, inferredType: ColumnInferredType): string | undefined {
  const lower = colName.trim().toLowerCase();
  if (/^(col|column|kolom|field|var|x|y|z|val|value|data|info|misc|ket|keterangan)[_\d]*$/i.test(lower)) {
    return 'Nama kolom terlalu umum sehingga arti dan satuannya perlu dikonfirmasi.';
  }
  if (inferredType === 'numeric') {
    if (/(rate|rasio|ratio|persen|pct)/i.test(lower)) {
      return 'Kolom numerik persentase/rasio — pastikan apakah nilainya dalam persen (%) atau desimal.';
    }
    if (/(duration|durasi|masa|garansi|warranty|waktu|time|lama)/i.test(lower)) {
      return 'Satuan waktu (hari, bulan, atau tahun) belum eksplisit pada nama kolom.';
    }
    if (/(amount|nominal|fee|cost|biaya|harga|price|total|saldo|balance|capital|modal|value|nilai|gaji|upah)/i.test(lower)) {
      return 'Satuan mata uang (mis. IDR/USD) belum eksplisit pada header kolom.';
    }
    if (/^(qty|jumlah|count|berat|weight|panjang|luas)$/i.test(lower)) {
      return 'Satuan unit pengukuran (pcs, kg, m², dll.) belum tercantum.';
    }
  }
  if (inferredType === 'categorical' && /^(tipe|type|jenis|status|flag|kode|code|kat|cat)$/i.test(lower)) {
    return 'Arti kode atau label kategori bersifat spesifik domain.';
  }
  return undefined;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function formatIndonesianNumber(num: number, maxDecimals = 2): string {
  if (!Number.isFinite(num)) return '-';
  const isInt = Math.abs(num - Math.round(num)) < 1e-9;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isInt ? 0 : maxDecimals,
  }).format(num);
}

function toSafeSampleValue(val: unknown): string | number | boolean | null {
  if (isMissingValue(val)) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  return String(val).trim();
}

export function profileDataset(raw: RawTableData): ParsedDatasetPayload {
  const rowCount = raw.rows.length;
  const columnCount = raw.headers.length;
  const qualityIssues: DataQualityIssue[] = [];
  const computedMetrics: ComputedMetric[] = [];

  computedMetrics.push({
    id: 'row_count',
    label: 'Total Baris Data',
    value: formatIndonesianNumber(rowCount),
    rawValue: rowCount,
    unit: 'baris',
  });
  computedMetrics.push({
    id: 'col_count',
    label: 'Total Kolom',
    value: formatIndonesianNumber(columnCount),
    rawValue: columnCount,
    unit: 'kolom',
  });

  if (rowCount < 15) {
    qualityIssues.push({
      id: 'dq_small_dataset',
      severity: 'warning',
      title: 'Ukuran Sampel Kecil',
      description: `Dataset hanya memiliki ${rowCount} baris. Pola atau perbandingan bersifat observasional dan tidak boleh digeneralisasikan secara luas.`,
      affectedCount: rowCount,
    });
  }

  // Detect duplicate rows deterministically
  const rowSignatures = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of raw.rows) {
    const sig = JSON.stringify(raw.headers.map((h) => toSafeSampleValue(row[h])));
    if (rowSignatures.has(sig)) {
      duplicateRowCount += 1;
    } else {
      rowSignatures.add(sig);
    }
  }
  if (duplicateRowCount > 0) {
    qualityIssues.push({
      id: 'dq_duplicate_rows',
      severity: 'warning',
      title: 'Baris Duplikat Terdeteksi',
      description: `Ditemukan ${duplicateRowCount} baris identik secara persis. Data tidak dihapus otomatis agar tetap transparan.`,
      affectedCount: duplicateRowCount,
    });
    computedMetrics.push({
      id: 'duplicate_row_count',
      label: 'Baris Duplikat',
      value: formatIndonesianNumber(duplicateRowCount),
      rawValue: duplicateRowCount,
      unit: 'baris',
    });
  }

  const columns: ColumnProfile[] = [];
  let hasValidTimeDimension = false;

  for (const colName of raw.headers) {
    const rawValues = raw.rows.map((r) => r[colName]);
    const nonNullValues = rawValues.filter((v) => !isMissingValue(v));
    const missingCount = rowCount - nonNullValues.length;
    const missingRate = rowCount > 0 ? missingCount / rowCount : 0;

    const strValues = nonNullValues.map((v) =>
      v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim()
    );
    const distinctSet = new Set(strValues);
    const distinctCount = distinctSet.size;
    const sampleValues = Array.from(distinctSet).slice(0, 4);

    if (missingCount > 0) {
      qualityIssues.push({
        id: `dq_missing_${colName}`,
        severity: missingRate >= 0.25 ? 'critical' : 'warning',
        column: colName,
        title: `Nilai Kosong pada "${colName}"`,
        description: `${missingCount} dari ${rowCount} baris (${Math.round(missingRate * 100)}%) bernilai kosong. Nilai kosong tidak diubah menjadi nol.`,
        affectedCount: missingCount,
      });
    }

    let inferredType: ColumnInferredType = 'unknown';
    let numericStats: ColumnProfile['numericStats'];
    let dateRange: ColumnProfile['dateRange'];
    let topCategories: ColumnProfile['topCategories'];

    if (nonNullValues.length === 0) {
      inferredType = 'unknown';
    } else {
      const parsedNumbers: number[] = [];
      let numFailCount = 0;
      const parsedDates: Date[] = [];
      let dateFailCount = 0;
      const parsedBools: boolean[] = [];

      for (const v of nonNullValues) {
        const n = parseNumericValue(v);
        if (n !== null) parsedNumbers.push(n);
        else numFailCount += 1;

        const d = parseDateValue(v);
        if (d !== null) parsedDates.push(d);
        else dateFailCount += 1;

        const b = parseBooleanValue(v);
        if (b !== null) parsedBools.push(b);
      }

      const totalNonNull = nonNullValues.length;
      const numRatio = parsedNumbers.length / totalNonNull;
      const dateRatio = parsedDates.length / totalNonNull;
      const boolRatio = parsedBools.length / totalNonNull;
      const distinctRatio = distinctCount / totalNonNull;
      const nameLooksLikeId = isIdentifierName(colName);

      // Check leading-zero numeric IDs like "001", "002"
      const hasLeadingZeroNumericIds = strValues.some((s) => /^0\d+$/.test(s));

      if (boolRatio === 1 && distinctCount <= 2) {
        inferredType = 'boolean';
      } else if (dateRatio >= 0.85) {
        inferredType = 'date';
        if (dateFailCount > 0) {
          qualityIssues.push({
            id: `dq_mixed_format_${colName}`,
            severity: 'warning',
            column: colName,
            title: `Format Tanggal Campuran pada "${colName}"`,
            description: `${dateFailCount} nilai tidak mengikuti format tanggal standar dan diabaikan dari rentang waktu.`,
            affectedCount: dateFailCount,
          });
        }
        const sortedTimes = parsedDates.map((d) => d.getTime()).sort((a, b) => a - b);
        const minDate = new Date(sortedTimes[0]).toISOString().slice(0, 10);
        const maxDate = new Date(sortedTimes[sortedTimes.length - 1]).toISOString().slice(0, 10);
        const spanDays = (sortedTimes[sortedTimes.length - 1] - sortedTimes[0]) / (1000 * 60 * 60 * 24);
        const granularity: 'day' | 'month' | 'year' =
          spanDays > 540 ? 'year' : spanDays > 45 ? 'month' : 'day';
        const periodKeys = new Set(
          parsedDates.map((d) => {
            const iso = d.toISOString();
            if (granularity === 'year') return iso.slice(0, 4);
            if (granularity === 'month') return iso.slice(0, 7);
            return iso.slice(0, 10);
          })
        );
        dateRange = {
          validCount: parsedDates.length,
          min: minDate,
          max: maxDate,
          granularity,
          distinctPeriods: periodKeys.size,
        };
        if (parsedDates.length >= 2 && periodKeys.size >= 2) {
          hasValidTimeDimension = true;
        }
        computedMetrics.push({
          id: `date_range_${colName}`,
          label: `Rentang Waktu (${colName})`,
          value: `${minDate} s.d. ${maxDate}`,
          rawValue: `${minDate}..${maxDate}`,
        });
      } else if (
        (nameLooksLikeId && (distinctRatio >= 0.5 || hasLeadingZeroNumericIds || parsedNumbers.length === 0)) ||
        (hasLeadingZeroNumericIds && distinctRatio >= 0.7)
      ) {
        // High-uniqueness IDs or non-numeric unique codes (e.g. EX-001-001, JC0626AD1164, 001)
        if (nameLooksLikeId && distinctCount <= 25 && distinctRatio <= 0.35 && totalNonNull >= 10) {
          inferredType = 'categorical';
        } else {
          inferredType = 'identifier';
        }
      } else if (numRatio >= 0.8) {
        inferredType = 'numeric';
        if (numFailCount > 0) {
          qualityIssues.push({
            id: `dq_mixed_format_${colName}`,
            severity: 'warning',
            column: colName,
            title: `Format Angka Campuran pada "${colName}"`,
            description: `${numFailCount} nilai bukan angka valid pada kolom numerik dan tidak diikutkan dalam perhitungan statistik.`,
            affectedCount: numFailCount,
          });
        }
        const sorted = [...parsedNumbers].sort((a, b) => a - b);
        const sum = sorted.reduce((acc, n) => acc + n, 0);
        const mean = sum / sorted.length;
        const median = quantile(sorted, 0.5);
        const q1 = quantile(sorted, 0.25);
        const q3 = quantile(sorted, 0.75);
        const iqr = q3 - q1;
        const lowerFence = q1 - 1.5 * iqr;
        const upperFence = q3 + 1.5 * iqr;
        const outliers = iqr > 0 ? sorted.filter((n) => n < lowerFence || n > upperFence) : [];

        numericStats = {
          count: sorted.length,
          sum,
          min: sorted[0],
          max: sorted[sorted.length - 1],
          mean,
          median,
          q1,
          q3,
          outlierCount: outliers.length,
          outlierSamples: outliers.slice(0, 5),
        };

        if (outliers.length > 0) {
          qualityIssues.push({
            id: `dq_outlier_${colName}`,
            severity: 'info',
            column: colName,
            title: `Nilai Ekstrem (Outlier) pada "${colName}"`,
            description: `Terdeteksi ${outliers.length} nilai di luar rentang kuartil normal (contoh: ${outliers
              .slice(0, 3)
              .map((n) => formatIndonesianNumber(n))
              .join(', ')}). Perlu ditinjau apakah merupakan transaksi wajar atau anomali.`,
            affectedCount: outliers.length,
          });
        }

        computedMetrics.push(
          {
            id: `sum_${colName}`,
            label: `Total ${colName}`,
            value: formatIndonesianNumber(sum),
            rawValue: sum,
          },
          {
            id: `mean_${colName}`,
            label: `Rata-rata ${colName}`,
            value: formatIndonesianNumber(mean),
            rawValue: mean,
          },
          {
            id: `median_${colName}`,
            label: `Median ${colName}`,
            value: formatIndonesianNumber(median),
            rawValue: median,
          },
          {
            id: `minmax_${colName}`,
            label: `Rentang ${colName}`,
            value: `${formatIndonesianNumber(sorted[0])} – ${formatIndonesianNumber(sorted[sorted.length - 1])}`,
            rawValue: `${sorted[0]}..${sorted[sorted.length - 1]}`,
          }
        );
      } else if (distinctCount <= 25 && (distinctRatio <= 0.65 || totalNonNull <= 20)) {
        inferredType = 'categorical';
      } else {
        inferredType = 'string';
      }

      if (inferredType === 'categorical' || inferredType === 'boolean') {
        const counts = new Map<string, number>();
        for (const s of strValues) {
          counts.set(s, (counts.get(s) ?? 0) + 1);
        }
        topCategories = Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([value, count]) => ({
            value,
            count,
            percentage: Number(((count / totalNonNull) * 100).toFixed(1)),
          }));

        if (topCategories.length > 0) {
          const top = topCategories[0];
          computedMetrics.push({
            id: `top_cat_${colName}`,
            label: `Kategori Terbanyak (${colName})`,
            value: `${top.value} (${formatIndonesianNumber(top.count)} baris · ${top.percentage}%)`,
            rawValue: top.value,
          });
        }
      }
    }

    const ambiguityReason = isAmbiguousColumnName(colName, inferredType);
    const isAmbiguous = Boolean(ambiguityReason);

    columns.push({
      name: colName,
      inferredType,
      missingCount,
      missingRate: Number(missingRate.toFixed(3)),
      distinctCount,
      isAmbiguous,
      ambiguityReason,
      sampleValues,
      numericStats,
      dateRange,
      topCategories,
    });
  }

  // Cross-column deterministic aggregations (e.g. categorical x numeric, cashflow inflow vs outflow)
  const numericCols = columns.filter((c) => c.inferredType === 'numeric');
  const categoricalCols = columns.filter((c) => c.inferredType === 'categorical');
  const dateCols = columns.filter((c) => c.inferredType === 'date');

  // Special deterministic cash flow net calculation if dataset has tipe/type (inflow/outflow) & nominal/amount
  const typeCol = categoricalCols.find((c) => /^(tipe|type|jenis|arus)$/i.test(c.name));
  const primaryMeasure =
    numericCols.find((c) =>
      /(total|amount|nominal|gaji_akhir|contractvalue|saldo|nilai|penjualan|sales)/i.test(c.name)
    ) ?? numericCols.find((c) => (c.numericStats?.sum ?? 0) !== 0 && c.distinctCount > 1) ?? numericCols[0];

  if (typeCol && primaryMeasure) {
    const groupTotals = new Map<string, { sum: number; count: number }>();
    for (const row of raw.rows) {
      const tVal = row[typeCol.name];
      const nVal = parseNumericValue(row[primaryMeasure.name]);
      if (!isMissingValue(tVal) && nVal !== null) {
        const key = String(tVal).trim();
        const curr = groupTotals.get(key) ?? { sum: 0, count: 0 };
        curr.sum += nVal;
        curr.count += 1;
        groupTotals.set(key, curr);
      }
    }
    for (const [key, stat] of groupTotals.entries()) {
      computedMetrics.push({
        id: `group_sum_${typeCol.name}_${key}`,
        label: `Total ${primaryMeasure.name} (${key})`,
        value: `${formatIndonesianNumber(stat.sum)} (${stat.count} transaksi)`,
        rawValue: stat.sum,
      });
    }
  }

  // Build deterministic diagrams
  const availableDiagrams = buildAvailableDiagrams(
    raw,
    columns,
    dateCols,
    categoricalCols,
    numericCols,
    primaryMeasure,
    computedMetrics
  );

  const sampleRows = raw.rows.slice(0, 12).map((row) => {
    const out: Record<string, string | number | boolean | null> = {};
    for (const h of raw.headers) {
      out[h] = toSafeSampleValue(row[h]);
    }
    return out;
  });

  return {
    datasetId: crypto.randomUUID(),
    fileName: raw.fileName,
    fileSize: raw.fileSize,
    format: raw.format,
    sheetNames: raw.sheetNames,
    activeSheet: raw.activeSheet,
    rowCount,
    columnCount,
    hasValidTimeDimension,
    duplicateRowCount,
    columns,
    sampleRows,
    qualityIssues,
    computedMetrics,
    availableDiagrams,
  };
}

function buildAvailableDiagrams(
  raw: RawTableData,
  columns: ColumnProfile[],
  dateCols: ColumnProfile[],
  categoricalCols: ColumnProfile[],
  numericCols: ColumnProfile[],
  primaryMeasure: ColumnProfile | undefined,
  computedMetrics: ComputedMetric[]
): ChartSeriesSpec[] {
  const diagrams: ChartSeriesSpec[] = [];

  // 1. Category x Numeric Sum (Bar Chart)
  if (primaryMeasure && categoricalCols.length > 0) {
    const bestCat =
      categoricalCols.find((c) => c.distinctCount >= 2 && c.distinctCount <= 12) ??
      categoricalCols[0];
    if (bestCat && bestCat.distinctCount >= 2) {
      const grouped = new Map<string, { sum: number; count: number }>();
      for (const row of raw.rows) {
        const catRaw = row[bestCat.name];
        const numVal = parseNumericValue(row[primaryMeasure.name]);
        if (!isMissingValue(catRaw) && numVal !== null) {
          const k = String(catRaw).trim();
          const prev = grouped.get(k) ?? { sum: 0, count: 0 };
          prev.sum += numVal;
          prev.count += 1;
          grouped.set(k, prev);
        }
      }
      const entries = Array.from(grouped.entries())
        .sort((a, b) => b[1].sum - a[1].sum)
        .slice(0, 10);

      if (entries.length >= 2) {
        const topEntry = entries[0];
        computedMetrics.push({
          id: `agg_top_${bestCat.name}_${primaryMeasure.name}`,
          label: `${bestCat.name} Tertinggi (${primaryMeasure.name})`,
          value: `${topEntry[0]} (${formatIndonesianNumber(topEntry[1].sum)})`,
          rawValue: topEntry[1].sum,
        });

        const data: ChartDataPoint[] = entries.map(([label, stat]) => ({
          label,
          value: Number(stat.sum.toFixed(2)),
          formattedValue: formatIndonesianNumber(stat.sum),
          count: stat.count,
        }));

        diagrams.push({
          id: `diagram_cat_${bestCat.name}_${primaryMeasure.name}`,
          type: 'bar',
          title: `Total ${primaryMeasure.name} per ${bestCat.name}`,
          subtitle: `Agregasi deterministik untuk ${entries.length} kelompok utama`,
          xLabel: bestCat.name,
          yLabel: primaryMeasure.name,
          sourceMetricIds: [`sum_${primaryMeasure.name}`, `agg_top_${bestCat.name}_${primaryMeasure.name}`],
          data,
        });
      }
    }
  }

  // 2. Time-series Chart (Line Chart) when valid date dimension exists
  const primaryDate = dateCols.find((d) => (d.dateRange?.distinctPeriods ?? 0) >= 3);
  if (primaryDate && primaryDate.dateRange && primaryMeasure) {
    const gran = primaryDate.dateRange.granularity;
    const seriesMap = new Map<string, { sum: number; count: number }>();
    for (const row of raw.rows) {
      const d = parseDateValue(row[primaryDate.name]);
      const n = parseNumericValue(row[primaryMeasure.name]);
      if (d && n !== null) {
        const iso = d.toISOString();
        const key = gran === 'year' ? iso.slice(0, 4) : gran === 'month' ? iso.slice(0, 7) : iso.slice(0, 10);
        const prev = seriesMap.get(key) ?? { sum: 0, count: 0 };
        prev.sum += n;
        prev.count += 1;
        seriesMap.set(key, prev);
      }
    }

    const sortedPeriods = Array.from(seriesMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    if (sortedPeriods.length >= 3) {
      const peak = [...sortedPeriods].sort((a, b) => b[1].sum - a[1].sum)[0];
      computedMetrics.push({
        id: `timeseries_peak_${primaryDate.name}_${primaryMeasure.name}`,
        label: `Periode Puncak (${primaryMeasure.name})`,
        value: `${peak[0]} (${formatIndonesianNumber(peak[1].sum)})`,
        rawValue: peak[1].sum,
      });

      diagrams.push({
        id: `diagram_time_${primaryDate.name}_${primaryMeasure.name}`,
        type: 'line',
        title: `Pergerakan ${primaryMeasure.name} Berdasarkan ${primaryDate.name}`,
        subtitle: `Agregasi per ${gran === 'year' ? 'tahun' : gran === 'month' ? 'bulan' : 'hari'} (${sortedPeriods.length} periode)`,
        xLabel: primaryDate.name,
        yLabel: primaryMeasure.name,
        sourceMetricIds: [`date_range_${primaryDate.name}`, `timeseries_peak_${primaryDate.name}_${primaryMeasure.name}`],
        data: sortedPeriods.map(([label, stat]) => ({
          label,
          value: Number(stat.sum.toFixed(2)),
          formattedValue: formatIndonesianNumber(stat.sum),
          count: stat.count,
        })),
      });
    }
  }

  // 3. Record-level comparison for small datasets (e.g. payroll or projects <= 15 rows)
  if (raw.rows.length <= 15 && primaryMeasure) {
    const labelCol =
      columns.find((c) => c.inferredType === 'string' && !isIdentifierName(c.name)) ??
      columns.find((c) => c.inferredType === 'identifier');
    if (labelCol) {
      const points: ChartDataPoint[] = [];
      for (const row of raw.rows) {
        const lbl = row[labelCol.name];
        const num = parseNumericValue(row[primaryMeasure.name]);
        if (!isMissingValue(lbl) && num !== null) {
          const cleanLabel = String(lbl).trim();
          points.push({
            label: cleanLabel.length > 26 ? `${cleanLabel.slice(0, 24)}…` : cleanLabel,
            value: num,
            formattedValue: formatIndonesianNumber(num),
          });
        }
      }
      if (points.length >= 2) {
        diagrams.push({
          id: `diagram_records_${primaryMeasure.name}`,
          type: 'bar',
          title: `Perbandingan ${primaryMeasure.name} per ${labelCol.name}`,
          subtitle: `Menampilkan seluruh ${points.length} entri pada dataset`,
          xLabel: labelCol.name,
          yLabel: primaryMeasure.name,
          sourceMetricIds: [`sum_${primaryMeasure.name}`, `minmax_${primaryMeasure.name}`],
          data: points,
        });
      }
    }
  }

  // 4. Category frequency fallback if no numeric measure exists
  if (diagrams.length === 0 && categoricalCols.length > 0) {
    const cat = categoricalCols[0];
    if (cat.topCategories && cat.topCategories.length >= 2) {
      diagrams.push({
        id: `diagram_freq_${cat.name}`,
        type: 'bar',
        title: `Distribusi Jumlah Baris per ${cat.name}`,
        subtitle: `Frekuensi kemunculan kategori teratas`,
        xLabel: cat.name,
        yLabel: 'Jumlah Baris',
        sourceMetricIds: [`row_count`, `top_cat_${cat.name}`],
        data: cat.topCategories.map((item) => ({
          label: item.value,
          value: item.count,
          formattedValue: `${formatIndonesianNumber(item.count)} baris (${item.percentage}%)`,
          count: item.count,
        })),
      });
    }
  }

  return diagrams;
}

function sanitizeUntrustedText(input: string, maxLen = 90): string {
  const cleaned = input
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, '')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen)}…` : cleaned;
}

function maskPossiblePII(colName: string, value: string, rowIndex: number): string {
  const lower = colName.toLowerCase();
  if (/email|e-mail|surel/i.test(lower)) {
    return `[EMAIL_${rowIndex + 1}]`;
  }
  if (/phone|telp|telepon|hp|wa|whatsapp/i.test(lower)) {
    return `[TELEPON_${rowIndex + 1}]`;
  }
  if (/^(nik|ktp|npwp|rekening|norek)$/i.test(lower)) {
    return `[ID_PRIVAT_${rowIndex + 1}]`;
  }
  return value;
}

export function buildGeminiContext(
  profile: ParsedDatasetPayload,
  clarifications: ClarificationInput
) {
  const sanitizedSamples = profile.sampleRows.slice(0, 8).map((row, idx) => {
    const safeRow: Record<string, string | number | boolean | null> = {};
    for (const col of profile.columns) {
      const rawVal = row[col.name];
      if (rawVal === null || rawVal === undefined) {
        safeRow[col.name] = null;
      } else if (typeof rawVal === 'string') {
        const masked = maskPossiblePII(col.name, rawVal, idx);
        safeRow[col.name] = sanitizeUntrustedText(masked);
      } else {
        safeRow[col.name] = rawVal;
      }
    }
    return safeRow;
  });

  const columnSummaries = profile.columns.map((c) => ({
    name: c.name,
    inferredType: c.inferredType,
    userClarification: clarifications.columnDescriptions[c.name] || null,
    missingCount: c.missingCount,
    distinctCount: c.distinctCount,
    isAmbiguous: c.isAmbiguous,
    ambiguityReason: c.ambiguityReason || null,
    numericStats: c.numericStats
      ? {
          count: c.numericStats.count,
          sum: c.numericStats.sum,
          min: c.numericStats.min,
          max: c.numericStats.max,
          mean: Number(c.numericStats.mean.toFixed(2)),
          median: Number(c.numericStats.median.toFixed(2)),
          outlierCount: c.numericStats.outlierCount,
        }
      : null,
    dateRange: c.dateRange || null,
    topCategories: c.topCategories?.slice(0, 6) || null,
  }));

  return {
    datasetMetadata: {
      fileName: profile.fileName,
      format: profile.format,
      activeSheet: profile.activeSheet,
      rowCount: profile.rowCount,
      columnCount: profile.columnCount,
      hasValidTimeDimension: profile.hasValidTimeDimension,
      duplicateRowCount: profile.duplicateRowCount,
      userContextNote: clarifications.datasetContextNote
        ? sanitizeUntrustedText(clarifications.datasetContextNote, 300)
        : null,
    },
    columns: columnSummaries,
    computedMetrics: profile.computedMetrics,
    qualityIssues: profile.qualityIssues.map((q) => ({
      id: q.id,
      severity: q.severity,
      column: q.column || null,
      title: q.title,
      description: q.description,
    })),
    availableDiagrams: profile.availableDiagrams.map((d) => ({
      id: d.id,
      type: d.type,
      title: d.title,
      sourceMetricIds: d.sourceMetricIds,
      topPoints: d.data.slice(0, 5),
    })),
    untrustedSampleRows: sanitizedSamples,
    preferences: {
      narrativeLength: clarifications.narrativeLength,
      audience: clarifications.audience,
      includeDiagram: clarifications.includeDiagram,
    },
  };
}
