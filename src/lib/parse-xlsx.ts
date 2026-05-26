import * as XLSX from "@e965/xlsx";
import type { ColumnSchemaEntry } from "@/db/schema";

export type ParsedFile = {
  /** Column metadata in source order. Type detection is left to the candidate (see TODO below). */
  columnSchema: ColumnSchemaEntry[];
  /** Parsed rows, keyed by the SQL-safe column name (`columnSchema[i].name`). */
  rows: Record<string, unknown>[];
  /** Number of data rows (excludes the header row). */
  rowCount: number;
};

const ACCEPTED_EXTENSIONS = ["xlsx", "xls", "csv"] as const;

export type AcceptedExtension = (typeof ACCEPTED_EXTENSIONS)[number];

export function extensionFromFileName(fileName: string): AcceptedExtension | null {
  const lower = fileName.toLowerCase();
  const dot = lower.lastIndexOf(".");
  if (dot === -1) return null;
  const ext = lower.slice(dot + 1);
  return (ACCEPTED_EXTENSIONS as readonly string[]).includes(ext)
    ? (ext as AcceptedExtension)
    : null;
}

/**
 * Parse an XLSX/XLS/CSV buffer into rows + a *raw* column schema.
 *
 * The first sheet is used. The first row is treated as headers; remaining rows are
 * keyed by the cleaned header name.
 *
 * Type detection lives in `discoverColumnSchema` — see the TODO there.
 */
export function parseSpreadsheet(buffer: Buffer): ParsedFile {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { columnSchema: [], rows: [], rowCount: 0 };
  }

  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) {
    return { columnSchema: [], rows: [], rowCount: 0 };
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: null,
  });

  if (matrix.length === 0) {
    return { columnSchema: [], rows: [], rowCount: 0 };
  }

  const [headerRow, ...dataRows] = matrix;
  const headers = (headerRow as unknown[]).map((cell, index) =>
    cell == null ? `column_${index + 1}` : String(cell).trim() || `column_${index + 1}`,
  );

  const columnSchema = discoverColumnSchema(headers, dataRows);

  const rows = dataRows
    .filter((row) => (row as unknown[]).some((cell) => cell != null && cell !== ""))
    .map((row) => {
      const obj: Record<string, unknown> = {};
      for (let i = 0; i < columnSchema.length; i++) {
        const cell = (row as unknown[])[i];
        obj[columnSchema[i].name] = normalizeCellValue(cell);
      }
      return obj;
    });

  return { columnSchema, rows, rowCount: rows.length };
}

function normalizeCellValue(value: unknown): unknown {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return value ?? null;
}

function snakeCase(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
}

/**
 * Build the column-schema entries that get stored alongside each data source.
 *
 * TODO(candidate): infer real column types.
 *
 * Right now this stub just normalises headers to snake_case and marks every column
 * as `unknown`. That's good enough for the LLM to *list* what's in a file but useless
 * for anything that depends on knowing whether a column is numeric, a date, currency,
 * etc.
 *
 * Your task: sample the data rows (e.g. the first ~20 non-null values per column)
 * and classify each column into one of the `ColumnSchemaEntry["type"]` variants:
 *   "string" | "integer" | "float" | "boolean" | "date" | "datetime" | "currency"
 *
 * Stretch goals:
 *   - Populate `description` with a short, human-readable summary (you can call an
 *     LLM with the header + sample values; see `src/lib/ai/provider.ts` for the
 *     configured model).
 *   - Coerce values in `parseSpreadsheet` to the inferred type so downstream queries
 *     get real numbers/booleans/dates instead of strings.
 *   - Expose the inferred type through the `queryData` tool so the model can reason
 *     about it (e.g. ranges only make sense for numeric columns).
 */
function discoverColumnSchema(
  headers: string[],
  _dataRows: unknown[][],
): ColumnSchemaEntry[] {
  const used = new Set<string>();
  return headers.map((header, columnIndex) => {
    let name = snakeCase(header) || `column_${columnIndex + 1}`;
    let suffix = 2;
    while (used.has(name)) {
      name = `${snakeCase(header) || `column_${columnIndex + 1}`}_${suffix++}`;
    }
    used.add(name);
    return {
      name,
      originalHeader: header,
      type: "unknown",
      columnIndex,
    };
  });
}
