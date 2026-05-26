import { asc, desc, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db/client";
import { chat, message } from "@/db/schema";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");

  if (id) {
    const found = await db.query.chat.findFirst({ where: eq(chat.id, id) });
    if (!found) {
      return Response.json({ error: "Chat not found" }, { status: 404 });
    }
    const messages = await db
      .select()
      .from(message)
      .where(eq(message.chatId, id))
      .orderBy(asc(message.createdAt));
    return Response.json({ chat: found, messages });
  }

  const rows = await db
    .select({
      id: chat.id,
      title: chat.title,
      createdAt: chat.createdAt,
      updatedAt: chat.updatedAt,
    })
    .from(chat)
    .orderBy(desc(chat.updatedAt));

  return Response.json({ chats: rows });
}

export async function DELETE(req: NextRequest) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return Response.json({ error: "Missing id" }, { status: 400 });
  }
  await db.delete(chat).where(eq(chat.id, id));
  return Response.json({ ok: true });
}
