import { desc, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { dataSource } from "@/db/schema";

export async function GET() {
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

  return Response.json({
    dataSources: rows.map((row) => ({
      id: row.id,
      fileName: row.fileName,
      sheetName: row.sheetName,
      fileType: row.fileType,
      rowCount: row.rowCount,
      columnCount: row.columnSchema.length,
      createdAt: row.createdAt,
    })),
  });
}

export async function DELETE(req: NextRequest) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return Response.json({ error: "Missing id" }, { status: 400 });
  }
  await db.delete(dataSource).where(eq(dataSource.id, id));
  return Response.json({ ok: true });
}
