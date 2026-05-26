# interview-xlsx

A minimal XLSX-aware chat starter. Hand this repo to a candidate as a take-home
or live-pairing exercise. It ships with the boring parts already wired up
(chat UI, streaming, tool-calling, file upload, SQLite persistence) and one
intentionally-incomplete file that the candidate fills in.

## What's working out of the box

- **Chat** — Next.js App Router page hitting `streamText` from the Vercel AI
  SDK, streamed back through `useChat`. Tool calls supported.
- **File upload** — drag-paperclip a `.xlsx`/`.xls`/`.csv` into the composer.
  The file is parsed inline (no queue / Redis / worker) and rows are stored
  in SQLite.
- **Tools the model can call** —
  - `listDataSources` — what files has the user uploaded? Returns column
    metadata and row counts.
  - `queryData` — pull rows from a specific file with optional column
    projection and filters. Returns up to 200 rows.
- **Persistence** — local SQLite via Drizzle. Chats and messages survive a
  reload; uploaded data sources too. Schema is in `src/db/schema.ts`, four
  tables (`chat`, `message`, `data_source`, `data_source_row`).

## What's intentionally missing

- Authentication, sessions, organizations, multi-tenancy.
- RAG, embeddings, vector search.
- Background jobs, queues, Redis.
- Object storage — original file bytes are not retained after parsing.
- Real column-type detection — see below.

## The candidate task

The interview prompt lives in `src/lib/parse-xlsx.ts`, in the
`discoverColumnSchema` function. Today it just normalises headers to
`snake_case` and marks every column as `"unknown"`. The candidate's job:

1. Infer real column types from the sampled rows
   (`string` / `integer` / `float` / `boolean` / `date` / `datetime` /
   `currency`).
2. (Stretch) Generate a short, human-readable description per column. The
   AI provider is already configured — see `src/lib/ai/provider.ts`.
3. (Stretch) Coerce values during parsing so the `queryData` tool returns
   real numbers/booleans/dates instead of strings.
4. (Stretch) Surface the inferred type through the `queryData` tool so the
   model knows which columns are numeric.

The grading rubric is up to you — type-inference quality, test coverage,
how cleanly they extend `queryData`, whether they handle edge cases
(empty cells, mixed types, locale-formatted numbers), and how they
decide between a deterministic heuristic and an LLM call.

## Running it

```bash
bun install
cp .env.example .env
# put a real OpenRouter key in .env

bun run db:push          # creates ./data/dev.sqlite with 4 tables
bun run dev              # http://localhost:3000
```

Then:

1. Land on `/` — empty chat.
2. Click the paperclip, attach an `.xlsx` you have lying around.
3. Ask "what files do I have?" — the model should call `listDataSources`.
4. Ask "show me 5 rows from <filename>" — the model should call `queryData`.

Refresh — chat history and data sources persist.

## Project layout

```
src/
  app/
    api/
      chat/route.ts          # POST: streamText with tools
      upload/route.ts        # POST: multipart → parseSpreadsheet → DB
      files/route.ts         # GET/DELETE: list/remove data sources
      chats/route.ts         # GET/DELETE: chat history
    chat/[id]/page.tsx       # resume an existing chat
    page.tsx                 # new chat
    layout.tsx
  components/
    chat.tsx                 # client-side useChat wrapper
    chat-header.tsx          # title + model picker
    messages.tsx             # message list
    multimodal-input.tsx     # composer + .xlsx uploader
    data-sources-panel.tsx   # right-rail file list
    tool-call-view.tsx       # collapsible tool call inspector
    elements/                # AI SDK Elements (Conversation, Response, ...)
    ui/                      # shadcn primitives
  db/
    schema.ts                # 4 tables, drizzle-orm/sqlite-core
    client.ts                # better-sqlite3 + drizzle
  lib/
    ai/
      provider.ts            # OpenRouter client + model list
      prompts.ts             # system prompt
      tools/
        list-data-sources.ts
        query-data.ts
    parse-xlsx.ts            # ★ candidate task lives here
    routes.ts, types.ts, utils.ts
data/                        # gitignored, holds dev.sqlite
drizzle.config.ts
```

## Provider & models

OpenRouter via `@openrouter/ai-sdk-provider`. Default model is
`anthropic/claude-sonnet-4.5`. Override with `OPENROUTER_MODEL` in `.env`
or switch the dropdown in the header. Available choices live in
`src/lib/ai/provider.ts` — feel free to swap or add.
