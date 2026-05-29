"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { ChatHeader } from "@/components/chat-header";
import { DataSourcesPanel } from "@/components/data-sources-panel";
import { Messages } from "@/components/messages";
import { MultimodalInput } from "@/components/multimodal-input";
import { toast } from "@/components/toast";
import { API_ROUTES, buildChatRoute } from "@/lib/routes";
import type { ChatMessage } from "@/lib/types";
import { fetcher, generateUUID } from "@/lib/utils";

type DataSourcesResponse = {
  dataSources: Array<{
    id: string;
    fileName: string;
    sheetName: string | null;
    fileType: string;
    rowCount: number;
    columnCount: number;
  }>;
};

export function Chat({
  id,
  initialMessages,
  initialChatModel,
}: {
  id: string;
  initialMessages: ChatMessage[];
  initialChatModel: string;
}) {
  const router = useRouter();
  const { mutate: globalMutate } = useSWRConfig();
  const [selectedModelId, setSelectedModelId] = useState(initialChatModel);

  const { data: filesData, mutate: refetchFiles } = useSWR<DataSourcesResponse>(
    API_ROUTES.FILES,
    fetcher,
  );

  const { messages, sendMessage, status, stop, setMessages } = useChat<ChatMessage>({
    id,
    messages: initialMessages,
    experimental_throttle: 100,
    generateId: generateUUID,
    transport: new DefaultChatTransport({
      api: API_ROUTES.CHAT,
      prepareSendMessagesRequest: ({ id: chatId, messages: history, body }) => ({
        body: {
          id: chatId,
          messages: history,
          selectedChatModel: selectedModelId,
          ...body,
        },
      }),
    }),
    onFinish: () => {
      globalMutate(API_ROUTES.CHATS);
      if (typeof window !== "undefined" && window.location.pathname === "/") {
        router.replace(buildChatRoute(id));
      }
    },
    onError: (error) => {
      toast({ type: "error", description: error.message });
    },
  });

  useEffect(() => {
    setMessages(initialMessages);
  }, [id, initialMessages, setMessages]);

  return (
    <div className="grid h-dvh grid-rows-[auto_1fr_auto] bg-background">
      <ChatHeader
        chatId={id}
        selectedModelId={selectedModelId}
        onModelChange={setSelectedModelId}
      />
      <div className="grid min-h-0 grid-cols-1 md:grid-cols-[1fr_320px]">
        <Messages chatId={id} messages={messages} status={status} />
        <DataSourcesPanel
          dataSources={filesData?.dataSources ?? []}
          onDelete={async (dataSourceId) => {
            await fetch(`${API_ROUTES.FILES}?id=${dataSourceId}`, { method: "DELETE" });
            refetchFiles();
          }}
        />
      </div>
      <MultimodalInput
        chatId={id}
        sendMessage={sendMessage}
        status={status}
        stop={stop}
        onFilesUploaded={() => refetchFiles()}
      />
    </div>
  );
}
