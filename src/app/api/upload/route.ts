import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { dataSource, dataSourceRow } from "@/db/schema";
import {
  emptySheetPlaceholderSchema,
  extensionFromFileName,
  parseWorkbook,
} from "@/lib/parse-xlsx";

const MAX_SIZE_BYTES = 25 * 1024 * 1024;
const ROW_BATCH_SIZE = 500;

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

  const sheets = parseWorkbook(buffer);

  if (sheets.length === 0) {
    return Response.json({ error: "Could not detect any sheets in the file." }, { status: 422 });
  }

  const insertedSheets: Array<{
    id: string;
    sheetName: string;
    rowCount: number;
    columnCount: number;
  }> = [];

  for (const parsed of sheets) {
    const columnSchema =
      parsed.columnSchema.length > 0
        ? parsed.columnSchema
        : emptySheetPlaceholderSchema(parsed.sheetName);

    const [inserted] = await db
      .insert(dataSource)
      .values({
        fileName: file.name,
        sheetName: parsed.sheetName,
        fileType,
        columnSchema,
        rowCount: parsed.rowCount,
      })
      .returning();

    if (parsed.rows.length > 0) {
      for (let i = 0; i < parsed.rows.length; i += ROW_BATCH_SIZE) {
        const batch = parsed.rows.slice(i, i + ROW_BATCH_SIZE).map((data, offset) => ({
          dataSourceId: inserted.id,
          rowIndex: i + offset,
          data,
        }));
        await db.insert(dataSourceRow).values(batch);
      }
    }

    insertedSheets.push({
      id: inserted.id,
      sheetName: parsed.sheetName,
      rowCount: inserted.rowCount,
      columnCount: columnSchema.length,
    });
  }

  return Response.json({
    fileName: file.name,
    sheets: insertedSheets,
  });
}
