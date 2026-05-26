import { tool } from "ai";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { dataSource } from "@/db/schema";

export const listDataSources = tool({
  description:
    "List every uploaded data source (CSV/XLSX file). Returns each file's id, filename, column schema, and row count. Always call this before queryData so you know which id to query.",
  inputSchema: z.object({}),
  execute: async () => {
    const rows = await db
      .select({
        id: dataSource.id,
        fileName: dataSource.fileName,
        fileType: dataSource.fileType,
        rowCount: dataSource.rowCount,
        columnSchema: dataSource.columnSchema,
        createdAt: dataSource.createdAt,
      })
      .from(dataSource)
      .orderBy(desc(dataSource.createdAt));

    return {
      dataSources: rows.map((row) => ({
        id: row.id,
        fileName: row.fileName,
        fileType: row.fileType,
        rowCount: row.rowCount,
        columns: row.columnSchema.map((column) => ({
          name: column.name,
          originalHeader: column.originalHeader,
          type: column.type,
        })),
      })),
    };
  },
});
