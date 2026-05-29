"use client";

import type { ChatStatus, UIMessage } from "ai";
import { PaperclipIcon } from "lucide-react";
import { type ChangeEvent, useCallback, useRef, useState } from "react";
import {
  PromptInput,
  PromptInputButton,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputToolbar,
  PromptInputTools,
} from "@/components/elements/prompt-input";
import { toast } from "@/components/toast";
import { API_ROUTES } from "@/lib/routes";

type SendMessage = (message: { role: "user"; parts: UIMessage["parts"] }) => void;

export function MultimodalInput({
  sendMessage,
  status,
  stop,
  onFilesUploaded,
}: {
  chatId: string;
  sendMessage: SendMessage;
  status: ChatStatus;
  stop: () => void;
  onFilesUploaded: () => void;
}) {
  const [input, setInput] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      setIsUploading(true);
      const uploaded: string[] = [];
      try {
        for (const file of list) {
          const form = new FormData();
          form.append("file", file);
          const response = await fetch(API_ROUTES.UPLOAD, {
            method: "POST",
            body: form,
          });
          if (!response.ok) {
            const body = (await response.json().catch(() => ({}))) as { error?: string };
            toast({
              type: "error",
              description: body.error ?? `Upload failed for ${file.name}`,
            });
            continue;
          }
          const data = (await response.json()) as {
            fileName: string;
            sheets: Array<{ sheetName: string; rowCount: number }>;
          };
          const sheetCount = data.sheets?.length ?? 0;
          const totalRows = data.sheets?.reduce((sum, s) => sum + s.rowCount, 0) ?? 0;
          uploaded.push(
            `${data.fileName} (${sheetCount} sheet${sheetCount === 1 ? "" : "s"}, ${totalRows} rows)`,
          );
        }
        if (uploaded.length > 0) {
          toast({ type: "success", description: `Uploaded: ${uploaded.join(", ")}` });
          onFilesUploaded();
        }
      } finally {
        setIsUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    },
    [onFilesUploaded],
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) handleUpload(event.target.files);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "streaming" || status === "submitted") {
      stop();
      return;
    }
    const trimmed = input.trim();
    if (!trimmed) return;
    sendMessage({
      role: "user",
      parts: [{ type: "text", text: trimmed }],
    });
    setInput("");
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-4 pt-2">
      <PromptInput onSubmit={handleSubmit}>
        <PromptInputTextarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask about your data, or attach a .xlsx file…"
        />
        <PromptInputToolbar>
          <PromptInputTools>
            <PromptInputButton
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              aria-label="Attach spreadsheet"
            >
              <PaperclipIcon className="size-4" />
              {isUploading ? "Uploading…" : "Attach .xlsx"}
            </PromptInputButton>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              multiple
              hidden
              onChange={handleFileChange}
            />
          </PromptInputTools>
          <PromptInputSubmit
            status={status}
            disabled={!input.trim() && status === "ready"}
          />
        </PromptInputToolbar>
      </PromptInput>
    </div>
  );
}
