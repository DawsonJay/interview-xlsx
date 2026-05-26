import type { UIMessage } from "ai";

export type ChatMessage = UIMessage;

export type AttachedDataSource = {
  id: string;
  fileName: string;
  fileType: string;
  rowCount: number;
  columnCount: number;
};
