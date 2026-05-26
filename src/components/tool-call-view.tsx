import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

type ToolPart = {
  type: string;
  toolName?: string;
  state?: string;
  input?: unknown;
  output?: unknown;
};

export function ToolCallView({ part }: { part: ToolPart }) {
  const [expanded, setExpanded] = useState(false);
  const toolName = part.toolName ?? part.type.replace(/^tool-/, "");
  const state = part.state ?? "";

  return (
    <div className="my-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
      <button
        type="button"
        className="flex w-full items-center gap-2 text-muted-foreground hover:text-foreground"
        onClick={() => setExpanded((prev) => !prev)}
      >
        <ChevronRightIcon
          className={cn("size-3 transition-transform", expanded && "rotate-90")}
        />
        <span className="font-mono">{toolName}</span>
        {state && <span className="text-muted-foreground/70">· {state}</span>}
      </button>
      {expanded && (
        <div className="mt-2 space-y-2">
          {part.input != null && (
            <pre className="overflow-x-auto rounded bg-background p-2 font-mono text-[11px]">
              {JSON.stringify(part.input, null, 2)}
            </pre>
          )}
          {part.output != null && (
            <pre className="overflow-x-auto rounded bg-background p-2 font-mono text-[11px]">
              {JSON.stringify(part.output, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
