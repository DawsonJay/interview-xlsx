"use client";

import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CHAT_MODELS } from "@/lib/ai/provider";
import { APP_ROUTES } from "@/lib/routes";

export function ChatHeader({
  selectedModelId,
  onModelChange,
}: {
  chatId: string;
  selectedModelId: string;
  onModelChange: (modelId: string) => void;
}) {
  return (
    <header className="flex h-12 items-center justify-between border-b px-4">
      <div className="flex items-center gap-3">
        <Link href={APP_ROUTES.HOME} className="font-semibold text-sm tracking-tight">
          interview-xlsx
        </Link>
        <Button asChild size="sm" variant="ghost">
          <Link href={APP_ROUTES.HOME}>
            <PlusIcon className="size-3.5" />
            New chat
          </Link>
        </Button>
      </div>
      <Select value={selectedModelId} onValueChange={onModelChange}>
        <SelectTrigger className="h-8 w-[220px] text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CHAT_MODELS.map((model) => (
            <SelectItem key={model.id} value={model.id}>
              {model.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </header>
  );
}
