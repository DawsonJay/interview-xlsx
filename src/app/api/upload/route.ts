import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { dataSource, dataSourceRow } from "@/db/schema";
import { extensionFromFileName, parseSpreadsheet } from "@/lib/parse-xlsx";

const MAX_SIZE_BYTES = 25 * 1024 * 1024;

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return Response.json({ error: "Missing `file` field" }, { status: 400 });
  }

  const fileType = extensionFromFileName(file.name);
  if (!fileType) {
    return Response.json(
      { error: `Unsupported file type. Upload a .xlsx, .xls, or .csv file.` },
      { status: 400 },
    );
  }

  if (file.size > MAX_SIZE_BYTES) {
    return Response.json(
      { error: `File too large (${file.size} bytes). Max is ${MAX_SIZE_BYTES}.` },
      { status: 413 },
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const { columnSchema, rows, rowCount } = parseSpreadsheet(buffer);

  if (columnSchema.length === 0) {
    return Response.json({ error: "Could not detect any columns in the file." }, { status: 422 });
  }

  const [inserted] = await db
    .insert(dataSource)
    .values({
      fileName: file.name,
      fileType,
      columnSchema,
      rowCount,
    })
    .returning();

  if (rows.length > 0) {
    const batchSize = 500;
    for (let i = 0; i < rows.length; i += batchSize) {
      const batch = rows.slice(i, i + batchSize).map((data, offset) => ({
        dataSourceId: inserted.id,
        rowIndex: i + offset,
        data,
      }));
      await db.insert(dataSourceRow).values(batch);
    }
  }

  return Response.json({
    id: inserted.id,
    fileName: inserted.fileName,
    fileType: inserted.fileType,
    rowCount: inserted.rowCount,
    columnCount: columnSchema.length,
  });
}
