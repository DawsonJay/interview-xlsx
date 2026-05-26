import { convertToModelMessages, smoothStream, stepCountIs, streamText } from "ai";
import { asc, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { chat, message, type MessagePart } from "@/db/schema";
import { DEFAULT_CHAT_MODEL, chatModel } from "@/lib/ai/provider";
import { systemPrompt } from "@/lib/ai/prompts";
import { listDataSources } from "@/lib/ai/tools/list-data-sources";
import { queryData } from "@/lib/ai/tools/query-data";
import { generateUUID } from "@/lib/utils";

const requestSchema = z.object({
  id: z.string(),
  messages: z.array(z.any()),
  selectedChatModel: z.string().optional(),
});

const TITLE_MAX_LENGTH = 120;

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let body: z.infer<typeof requestSchema>;

  try {
    body = requestSchema.parse(await req.json());
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { id, messages, selectedChatModel } = body;

  const existing = await db.query.chat.findFirst({ where: eq(chat.id, id) });

  if (!existing) {
    const firstUserMessage = messages.find((m) => m.role === "user");
    const title = chatTitle(firstUserMessage);
    await db.insert(chat).values({ id, title });
  } else {
    await db
      .update(chat)
      .set({ updatedAt: new Date() })
      .where(eq(chat.id, id));
  }

  const incoming = messages[messages.length - 1];
  if (incoming?.role === "user") {
    await db.insert(message).values({
      id: incoming.id ?? generateUUID(),
      chatId: id,
      role: "user",
      parts: (incoming.parts ?? []) as MessagePart[],
    });
  }

  const stored = await db
    .select()
    .from(message)
    .where(eq(message.chatId, id))
    .orderBy(asc(message.createdAt));

  const uiMessages = stored.map((row) => ({
    id: row.id,
    role: row.role as "user" | "assistant" | "system",
    parts: row.parts,
  }));

  const modelMessages = await convertToModelMessages(uiMessages as never);

  const result = streamText({
    model: chatModel(selectedChatModel ?? DEFAULT_CHAT_MODEL),
    system: systemPrompt(),
    messages: modelMessages,
    stopWhen: stepCountIs(5),
    experimental_transform: smoothStream({ chunking: "word" }),
    tools: { listDataSources, queryData },
  });

  return result.toUIMessageStreamResponse({
    onFinish: async ({ messages: finalMessages }) => {
      const newAssistantMessages = finalMessages.filter(
        (m) => m.role === "assistant" && !stored.some((s) => s.id === m.id),
      );
      for (const assistant of newAssistantMessages) {
        await db.insert(message).values({
          id: assistant.id,
          chatId: id,
          role: "assistant",
          parts: assistant.parts as MessagePart[],
        });
      }
    },
  });
}

function chatTitle(firstUserMessage: { parts?: unknown[] } | undefined): string {
  if (!firstUserMessage?.parts) return "New chat";
  const text = (firstUserMessage.parts as { type?: string; text?: string }[])
    .filter((part) => part.type === "text" && typeof part.text === "string")
    .map((part) => part.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "New chat";
  if (text.length <= TITLE_MAX_LENGTH) return text;
  return `${text.slice(0, TITLE_MAX_LENGTH - 1)}…`;
}
