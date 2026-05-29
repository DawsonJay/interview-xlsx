"use client";

import { FileSpreadsheetIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";

type DataSource = {
  id: string;
  fileName: string;
  sheetName: string | null;
  fileType: string;
  rowCount: number;
  columnCount: number;
};

export function DataSourcesPanel({
  dataSources,
  onDelete,
}: {
  dataSources: DataSource[];
  onDelete: (id: string) => void;
}) {
  return (
    <aside className="hidden flex-col border-l md:flex">
      <div className="border-b px-4 py-3">
        <h2 className="font-medium text-sm">Data sources</h2>
        <p className="text-muted-foreground text-xs">
          Files the chat can query via tools
        </p>
      </div>
      {dataSources.length === 0 ? (
        <div className="px-4 py-6 text-muted-foreground text-xs">
          No files yet. Attach a .xlsx with the paperclip below.
        </div>
      ) : (
        <ul className="flex-1 divide-y overflow-y-auto">
          {dataSources.map((source) => (
            <li key={source.id} className="flex items-start gap-2 px-4 py-3">
              <FileSpreadsheetIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-sm">{source.fileName}</div>
                <div className="text-muted-foreground text-xs">
                  {source.sheetName ? (
                    <>
                      <span className="block truncate">{source.sheetName}</span>
                      {source.rowCount} rows · {source.columnCount} columns
                    </>
                  ) : (
                    <>
                      {source.rowCount} rows · {source.columnCount} columns
                    </>
                  )}
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                onClick={() => onDelete(source.id)}
                aria-label={`Delete ${source.fileName}`}
              >
                <Trash2Icon className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
