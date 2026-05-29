import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export type ColumnSchemaEntry = {
  /** SQL-safe column name (snake_case) */
  name: string;
  /** Original header text from the spreadsheet */
  originalHeader: string;
  /** Inferred data type — `unknown` until the candidate fills in detection */
  type: "string" | "integer" | "float" | "boolean" | "date" | "datetime" | "currency" | "unknown";
  /** 0-based column position in the source file */
  columnIndex: number;
  /** Optional human-readable description (left empty by the stub) */
  description?: string;
};

export type MessagePart = {
  type: string;
  [key: string]: unknown;
};

export const chat = sqliteTable(
  "chat",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    title: text("title").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => ({
    updatedAtIdx: index("chat_updated_at_idx").on(table.updatedAt),
  }),
);

export const message = sqliteTable(
  "message",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    chatId: text("chat_id")
      .notNull()
      .references(() => chat.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    parts: text("parts", { mode: "json" }).$type<MessagePart[]>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => ({
    chatIdIdx: index("message_chat_id_idx").on(table.chatId),
    chatIdCreatedAtIdx: index("message_chat_id_created_at_idx").on(
      table.chatId,
      table.createdAt,
    ),
  }),
);

export const dataSource = sqliteTable(
  "data_source",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    fileName: text("file_name").notNull(),
    /** Excel tab name; null for legacy rows or single-sheet files without a named tab */
    sheetName: text("sheet_name"),
    fileType: text("file_type").notNull(),
    columnSchema: text("column_schema", { mode: "json" })
      .$type<ColumnSchemaEntry[]>()
      .notNull(),
    rowCount: integer("row_count").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => ({
    createdAtIdx: index("data_source_created_at_idx").on(table.createdAt),
  }),
);

export const dataSourceRow = sqliteTable(
  "data_source_row",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    dataSourceId: text("data_source_id")
      .notNull()
      .references(() => dataSource.id, { onDelete: "cascade" }),
    rowIndex: integer("row_index").notNull(),
    data: text("data", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
  },
  (table) => ({
    dataSourceIdIdx: index("data_source_row_data_source_id_idx").on(table.dataSourceId),
    dataSourceIdRowIndexIdx: index("data_source_row_data_source_id_row_index_idx").on(
      table.dataSourceId,
      table.rowIndex,
    ),
  }),
);

export type Chat = typeof chat.$inferSelect;
export type NewChat = typeof chat.$inferInsert;
export type Message = typeof message.$inferSelect;
export type NewMessage = typeof message.$inferInsert;
export type DataSource = typeof dataSource.$inferSelect;
export type NewDataSource = typeof dataSource.$inferInsert;
export type DataSourceRow = typeof dataSourceRow.$inferSelect;
export type NewDataSourceRow = typeof dataSourceRow.$inferInsert;
