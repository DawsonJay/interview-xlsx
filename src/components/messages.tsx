"use client";

import type { ChatStatus } from "ai";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/elements/conversation";
import { Loader } from "@/components/elements/loader";
import { Message, MessageContent } from "@/components/elements/message";
import { Response } from "@/components/elements/response";
import { Greeting } from "@/components/greeting";
import { ToolCallView } from "@/components/tool-call-view";
import type { ChatMessage } from "@/lib/types";

export function Messages({
  messages,
  status,
}: {
  chatId: string;
  messages: ChatMessage[];
  status: ChatStatus;
}) {
  if (messages.length === 0) {
    return (
      <div className="flex items-center justify-center px-4">
        <Greeting />
      </div>
    );
  }

  return (
    <Conversation>
      <ConversationContent className="mx-auto w-full max-w-3xl space-y-2">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        {status === "submitted" && (
          <div className="flex items-center gap-2 px-4 pb-2 text-muted-foreground text-xs">
            <Loader />
            <span>Thinking…</span>
          </div>
        )}
      </ConversationContent>
      <ConversationScrollButton />
    </Conversation>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  return (
    <Message from={message.role}>
      <MessageContent>
        {message.parts.map((part, index) => {
          const key = `${message.id}-${index}`;
          if (part.type === "text") {
            return <Response key={key}>{part.text}</Response>;
          }
          if (part.type.startsWith("tool-")) {
            return <ToolCallView key={key} part={part} />;
          }
          return null;
        })}
      </MessageContent>
    </Message>
  );
}
