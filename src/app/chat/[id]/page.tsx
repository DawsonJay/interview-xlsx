import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Chat } from "@/components/chat";
import { db } from "@/db/client";
import { chat, message } from "@/db/schema";
import { DEFAULT_CHAT_MODEL } from "@/lib/ai/provider";
import type { ChatMessage } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const chatRow = await db.query.chat.findFirst({ where: eq(chat.id, id) });
  if (!chatRow) notFound();

  const stored = await db
    .select()
    .from(message)
    .where(eq(message.chatId, id))
    .orderBy(asc(message.createdAt));

  const initialMessages: ChatMessage[] = stored.map((row) => ({
    id: row.id,
    role: row.role as ChatMessage["role"],
    parts: row.parts as ChatMessage["parts"],
  }));

  return (
    <Chat id={id} initialChatModel={DEFAULT_CHAT_MODEL} initialMessages={initialMessages} />
  );
}
