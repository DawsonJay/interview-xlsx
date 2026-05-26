import { tool } from "ai";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { dataSource, dataSourceRow } from "@/db/schema";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

const filterSchema = z.object({
  column: z.string().describe("Column name as listed by listDataSources."),
  op: z.enum(["eq", "neq", "contains", "gt", "gte", "lt", "lte"]),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
});

export const queryData = tool({
  description:
    "Read rows from a previously uploaded data source. Optionally project specific columns or filter rows. Returns up to 200 rows; default 50. Use listDataSources first to get the id and column names.",
  inputSchema: z.object({
    dataSourceId: z.string().describe("id returned by listDataSources"),
    columns: z
      .array(z.string())
      .optional()
      .describe("Subset of column names to return. Omit to return all columns."),
    filters: z.array(filterSchema).optional(),
    limit: z.number().int().min(1).max(MAX_LIMIT).optional(),
  }),
  execute: async ({ dataSourceId, columns, filters, limit }) => {
    const source = await db.query.dataSource.findFirst({
      where: eq(dataSource.id, dataSourceId),
    });

    if (!source) {
      return { error: `No data source with id ${dataSourceId}` };
    }

    const effectiveLimit = limit ?? DEFAULT_LIMIT;
    const rows = await db
      .select()
      .from(dataSourceRow)
      .where(eq(dataSourceRow.dataSourceId, dataSourceId))
      .orderBy(asc(dataSourceRow.rowIndex));

    const filtered = filters?.length
      ? rows.filter((row) => filters.every((filter) => matchesFilter(row.data, filter)))
      : rows;

    const projected = filtered.slice(0, effectiveLimit).map((row) => projectRow(row.data, columns));

    return {
      fileName: source.fileName,
      totalRows: source.rowCount,
      matchedRows: filtered.length,
      returnedRows: projected.length,
      truncated: filtered.length > projected.length,
      rows: projected,
    };
  },
});

function matchesFilter(
  data: Record<string, unknown>,
  filter: z.infer<typeof filterSchema>,
): boolean {
  const cell = data[filter.column];

  switch (filter.op) {
    case "eq":
      return cell === filter.value;
    case "neq":
      return cell !== filter.value;
    case "contains":
      return typeof cell === "string" && typeof filter.value === "string"
        ? cell.toLowerCase().includes(filter.value.toLowerCase())
        : false;
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const cellNum = typeof cell === "number" ? cell : Number(cell);
      const valueNum = typeof filter.value === "number" ? filter.value : Number(filter.value);
      if (Number.isNaN(cellNum) || Number.isNaN(valueNum)) return false;
      if (filter.op === "gt") return cellNum > valueNum;
      if (filter.op === "gte") return cellNum >= valueNum;
      if (filter.op === "lt") return cellNum < valueNum;
      return cellNum <= valueNum;
    }
  }
}

function projectRow(
  data: Record<string, unknown>,
  columns: string[] | undefined,
): Record<string, unknown> {
  if (!columns || columns.length === 0) return data;
  const out: Record<string, unknown> = {};
  for (const column of columns) {
    out[column] = data[column];
  }
  return out;
}
