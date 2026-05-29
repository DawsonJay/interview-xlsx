import { tool } from "ai";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { dataSource } from "@/db/schema";

export const listDataSources = tool({
  description:
    "List every uploaded data source. Multi-sheet workbooks produce one entry per sheet (same fileName, different sheetName). Returns id, fileName, sheetName, column schema, and row count. Always call this before queryData so you know which id to query.",
  inputSchema: z.object({}),
  execute: async () => {
    const rows = await db
      .select({
        id: dataSource.id,
        fileName: dataSource.fileName,
        sheetName: dataSource.sheetName,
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
        sheetName: row.sheetName,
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
