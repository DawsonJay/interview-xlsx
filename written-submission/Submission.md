# ForwardPath AI Engineer Take-Home — Spreadsheet Intelligence

**Candidate:** James Dawson  
**Date:** 2026-05-28  
**Baseline commit:** `8f47cf6`

---

## Executive Summary

The baseline agent works. It loads, it chats, it streams tool calls, and it gives correct answers when the answer lives in the first sheet of an uploaded file. The problem is that most enterprise spreadsheets are not single-sheet files, and the agent silently discards everything after sheet one at upload time — before the model ever runs.

My investigation identified three failure modes. The dominant one is an ingestion problem, not an AI problem: one line of code limits every upload to its first worksheet. For `company_data.xlsx` that means 42 rows from `Q1_2024_Sales` enter the database, while three more sales quarters, a product catalog, a legacy SKU map, and an inventory snapshot are thrown away. The model cannot answer questions about data it was never given.

I fixed the ingestion, verified the fix with a before-and-after test battery, and handled a regression that the fix introduced. All six test questions pass. The two remaining failure modes, along with a user-visible bug encountered during testing, are documented in Part 3 as the next priorities.

---

## Part 1 — Diagnosis

### My approach

The brief asks for diagnosis before fixing. I treated this seriously, because it's easy to jump to a fix for the wrong thing.

I ran all seven sample questions against the baseline, captured the agent's answers, then independently parsed both workbooks to establish ground truth. The goal was to separate "the model reasoned badly" from "the data was never there" — those require completely different fixes. I made no code changes during this phase.

One framing question guided everything: **what does the model actually see?** The LLM never touches the `.xlsx` files directly. It sees only what was stored in the SQLite database at upload time, accessed through two tools: `listDataSources` (what files are available) and `queryData` (fetch rows from one). Any diagnosis that blames the model without first checking what was ingested is incomplete.

The upload path is: file → `parseSpreadsheet()` → `data_source` table + `data_source_row` table → done. That function is the gate.

---

### What the baseline gets right

Before listing what fails, it's worth being fair about what works. The agent is not broken:

- The UI is clean — upload, chat, streaming tool calls all function without errors
- Revenue totals from the monthly report are correct: Q1 2024 at $151,779.26, full year at $582,159.02, both matching the Excel GRAND TOTAL row exactly
- The reconciliation question (Q7) is correctly answered as "No" — the model reasons well when it has two sources to compare
- The tool loop is disciplined — the model generally lists sources before querying, as the system prompt instructs

This matters because it tells you where to look. The failures are not spread evenly across all questions — they cluster specifically on questions that depend on sheets beyond the first one.

---

### The results that revealed the problem

Running all seven sample questions produced this:

| # | Question | Expected | Agent answer | Result |
|---|----------|----------|--------------|--------|
| 1 | Total revenue Q1 2024? | $151,779.26 | $151,779.26 | Pass |
| 2 | Total revenue all of 2024? | $582,159.02 | $582,159.02 | Pass |
| 3 | Units of Cola Classic 12oz sold in 2024? | 2,224 units | 307 units, labeled BEV-003 | Fail |
| 4 | Which customer spent the most? | Fresh Market Co ($65,719.35) | Jet Set Cafe first; correction on follow-up | Partial |
| 5 | How did inventory change in 2024? | Inventory sheet exists | "No inventory data in the available files" | Fail |
| 6 | Revenue per customer (monthly report)? | 12 customers; Fresh Market top | Mostly correct; Acme split into two entities | Mostly pass |
| 7 | Do sales transactions reconcile to report? | No — Q1 txns ~$9k vs report ~$152k | Correct No; transaction figure slightly off | Partial |

The pattern is clear: questions answered from the monthly revenue report (Q1, Q2, Q6) pass. Questions that depend on any other sheet in `company_data.xlsx` fail or partially fail.

When I parsed `company_data.xlsx` independently, the reason became obvious:

| Sheet | Content | In the database? |
|-------|---------|-----------------|
| Q1_2024_Sales | 42 rows of transaction data | **Yes — only this one** |
| Q2, Q3, Q4_2024_Sales | Three more quarters of transactions | No |
| Products_Active | SKU to product name mapping | No |
| Products_Legacy | Legacy SKU aliases | No |
| Inventory_Snapshot | Warehouse stock as of 2024-12-31 | No |
| Notes | Workbook layout documentation | No |

The upload function contains this line:

```ts
const sheetName = workbook.SheetNames[0];
```

That's it. That's the root cause. The rest of the workbook is read into memory and immediately discarded.

---

### The three failure modes

#### Failure mode 1 — First-sheet-only ingestion (critical)

This is a storage failure, not a reasoning failure. When the agent says "there is no inventory data in the available files," it is not wrong — there is no inventory data in the database. The user uploaded a file with an inventory sheet; that sheet was discarded before the model ran.

The same issue explains why the Q3 answer (Cola Classic units) covers only Q1 and gives a total of 307 instead of 2,224. Three quarters of sales data simply do not exist in the system.

**Why this matters beyond these test workbooks:** Multi-tab Excel files are the norm in enterprise settings, not the exception. A P&L file typically has monthly tabs. A product file has active and legacy SKUs in separate sheets. An inventory export might have one tab per warehouse. Any of these would be silently truncated to their first sheet at upload, with no error shown to the user. The scope of the problem scales with how the product is used.

**Root cause, precisely:** `src/lib/parse-xlsx.ts`, line 37 — `workbook.SheetNames[0]`. A single `sheet_to_json` call on one sheet, one `data_source` row written to the database per upload.

---

#### Failure mode 2 — No product or customer semantics (high)

Even with correct ingestion, the agent has no understanding of what the data means. Every column is stored as type `unknown`. There is no SKU-to-product mapping, no customer deduplication, and no relationship between the transaction sheets and the catalog sheets.

The Q3 failure illustrates this sharply. The agent returned "307 units of Cola Classic 12oz (BEV-003)." Both parts of that answer are wrong in different ways. BEV-003 is Lemon Lime, not Cola Classic — the agent identified the wrong product because the product catalog was never available. And Cola Classic (BEV-001) also appears under a legacy alias, B-0001-2024, in earlier transaction records — without a lookup table joining them, those sales are invisible even when the quarter sheets are present.

Customer data has a parallel problem. "Acme Corp" and "Acme Corporation Inc." appear as separate entities with no deduplication, which causes ranking errors in Q4 and Q6.

This failure mode is partially dependent on failure mode #1 — you cannot resolve SKUs from a catalog sheet that was never loaded — but it is a distinct problem. Even with all sheets ingested, the agent would need explicit catalog joins and entity resolution to answer Q3 correctly.

**Root cause, precisely:** `discoverColumnSchema()` is a stub returning `unknown` for all columns. No catalog relationship exists in the schema. No entity resolution in tools or prompt.

---

#### Failure mode 3 — Multi-turn answer sprawl and inconsistency (medium–high)

In a single long chat session, each new question causes the model to re-summarise all previous answers — including ones it should have moved on from. Answers contradict each other across turns. The same fact is stated differently in Q3 and Q6. A stakeholder reading the transcript cannot identify which answer is the authoritative one.

This is a real problem for the brief's hard constraint: every numerical answer must be verifiable by a non-technical reviewer. If the model gives two different figures for the same question in the same chat, verification becomes impossible.

The root cause is a combination of factors: the full message history is resent every turn (cumulative context), the system prompt does not instruct the model to answer only the current question, and the partial data from failure mode #1 means the model sometimes finds different subsets of data on re-query.

This mode is genuinely independent from #1 and #2 — it appears even on the revenue questions where the data is correct. Fixing ingestion does not fix sprawl.

---

### What I ruled out

| Hypothesis | Why ruled out |
|------------|--------------|
| The model is fundamentally unreliable | Revenue questions and reconciliation reasoning are solid when data is present |
| The monthly report is parsed incorrectly | GRAND TOTAL and customer figures match Excel exactly |
| The only fix needed is improving column type inference | That stub improvement alone doesn't open other sheets or provide SKU mapping |

---

## Part 2 — Fix

### What I chose to fix and why

Failure mode #1 — the ingestion scope — is the right target for a single focused fix. It is the root cause with the widest blast radius: fixing it unlocks data for Q3, Q5, and Q7, and makes the catalog and inventory sheets reachable for the first time. Fixing #2 or #3 in isolation while #1 remains would be addressing symptoms while the structural problem stands.

I also confirmed that this is a code problem with a code solution. A prompt change cannot make the model see data that was never stored.

### The approach

The fix is conceptually simple. Instead of calling `sheet_to_json` on `workbook.SheetNames[0]`, map over all sheet names and produce one set of stored rows per sheet. The database gets one `data_source` entry per sheet — each one independently queryable by `queryData` — and `listDataSources` tells the model what is available with the sheet name attached.

In concrete terms:

- `parseWorkbook(buffer)` replaces `parseSpreadsheet(buffer)`. It reads the workbook once and iterates over every sheet name, returning an array of parsed results rather than one.
- The `data_source` schema gains a nullable `sheetName` column, stored alongside the existing `fileName`.
- The upload API loops the array, inserting one `data_source` + its rows per sheet. Sheets with no detectable column headers (like the `Notes` tab) get a placeholder schema so they appear in `listDataSources` without their absence causing the upload to fail.
- `listDataSources` returns `sheetName` alongside `fileName`. Its description to the model is updated to explain that a multi-sheet workbook produces one entry per tab.
- `queryData` is unchanged — it already works per `dataSourceId`, and each sheet now has its own ID.

The sidebar in the UI updates to show the sheet name under the file name, so the user can see what was actually ingested.

### Approaches I considered and rejected

**Merging all sheets into a single table with a `_sheet` column.** Tempting because it preserves a "one file, one source" mental model. Rejected because the sheets in `company_data.xlsx` have fundamentally different schemas — `Q1_2024_Sales` has order IDs and revenue, `Products_Active` has SKU codes and product names, `Inventory_Snapshot` has warehouse locations and stock counts. Merging them produces a wide sparse table where most columns are null for most rows, and any filter (`WHERE product_name = 'Cola'`) silently excludes transaction rows that don't have that column populated. The result is worse than the current state for cross-sheet queries.

**File-level `data_source` with sheet name as a `queryData` parameter.** This would keep one row per file in the database and add a `sheetName` filter argument to the query tool. Rejected because it changes the tool's API contract — `queryData` currently takes a `dataSourceId`, and adding a second dispatch parameter requires updating the tool definition, the system prompt explaining the parameter, and all the type plumbing. That's more moving parts than Approach A for the same outcome. Keeping `queryData` unchanged reduces the risk surface.

**Inferring sheet importance and only ingesting "useful" sheets.** Appealing for UX reasons — you could skip the Notes tab and the sidebar stays tidy. Rejected for Part 2 because: the inference logic adds complexity, the Notes tab is useful context for the model, and the empty-sheet placeholder already handles it gracefully. This is a reasonable Part 4 improvement, not a Part 2 change.

### A regression the fix introduced — and how I handled it

After implementing the ingest change, I ran the full test battery. New-capability questions (inventory sheet, product catalog) passed immediately. But the two revenue questions that had been passing before — Q1 and Q2 — regressed. The model was now routing "What was total revenue in Q1 2024?" to `Q1_2024_Sales`, where the transaction sum is roughly $8,000. The correct answer ($151,779.26) lives in `Customer_Revenue` from the monthly report.

This happened because the system prompt tells the model to "pick the data source whose name matches the question." With only one source before the fix, that wasn't a problem. With eight sources, the model matched `Q1_2024_Sales` to a Q1 question and used it.

The instinct to ignore this regression would be wrong. A fix that corrects invisible data loss (users couldn't see inventory at all) while breaking answers users already get right is not shippable. The product should not get worse in the user's experience because we fixed something they couldn't see.

The fix is one line in the system prompt:

> For headline revenue by period, use aggregate/summary sources, not line-item transaction sheets, when both are available.

This is intentionally generic — it does not name any client files, and the model still applies its own judgment about which source looks like a summary vs a transaction ledger. It works for Q1 and Q2 without breaking Q4 and Q5.

I kept the change as minimal as possible deliberately. The brief asks for one fix, and this regression is a side-effect of that fix, not a second failure mode to solve properly. Doing more here would be mission creep on a Part 2 that already has a clear scope. In a real project I would have made the same call: ship the minimal guard with the ingest change, and raise a work item to address source routing properly in the next sprint.

The right long-term answer — detailed in Part 3 #2 — is for the application to look at each sheet when it arrives and make a judgment about what kind of data it is. A sheet with monthly totals and a handful of rows reads differently from one with hundreds of transaction lines. The app can learn to recognise that distinction automatically, store it, and pass it to the model as context — so the model can make a better choice without needing an instruction telling it what to do. The user uploads whatever they like; the app just gets better at understanding what it received.

### Test results

Six questions, run fresh (new chat, both files uploaded) before and after the fix:

| # | Question | Before | After | Notes |
|---|----------|--------|-------|-------|
| 1 | How many sheets from company_data.xlsx can you see? | 1 (Q1 only) | **8 named sheets** | Fix proof |
| 2 | What was total revenue in Q1 2024? | $151,779.26 | **$151,779.26** | Regression guard |
| 3 | What was total revenue for all of 2024? | $582,159.02 | **$582,159.02** | Regression guard |
| 4 | What product is BEV-001 in Products_Active? | "No Products_Active source" | **Cola Classic 12oz** | New capability |
| 5 | What date is the inventory snapshot as of? | "No inventory in the files" | **2024-12-31** | New capability |
| 6 | Do sales transactions reconcile to the monthly report? | No (~$9k Q1 only vs report) | **No (~$49k all quarters vs $582k)** | Richer answer |

All six pass. The reconciliation answer (Q6) is also qualitatively better — it now compares all four quarters of transactions to the full report, which is the correct comparison.

### Commits

```
feat(parse): ingest all workbook sheets
```
Core fix. `parseWorkbook` replaces `parseSpreadsheet`. Per-sheet `data_source` rows, `sheetName` added to schema and exposed through `listDataSources`. `queryData` contract unchanged.

```
fix(prompt): route headline revenue to summary sources
```
Regression guard. One generic prompt line. No tool or schema changes. Separate commit to make the scope separation clear.

---

## Part 3 — What I'd Build Next

### 1. Fix the false network error (chat message persistence)

During testing, a fresh chat would often show a "network error" toast after sending the first question. The full model response generated successfully — the answer was right there in the stream — but then dropped. Sending the same question a second time always worked.

This is the most important thing to fix next because it is the most visible problem a user encounters. Every other issue in this document is invisible until you ask the right question. This one hits on the first interaction.

The root cause is in `POST /api/chat`. When the model finishes streaming, an `onFinish` callback saves the assistant message to SQLite. If the message ID already exists in the database — which can happen when the client retries — the insert throws a `UNIQUE constraint failed: message.id` error, the stream aborts, and `useChat` surfaces a network error to the user. The fix is idempotent inserts: check whether each message ID exists before writing, and skip rather than error if it does. I attempted this during the investigation, ran into a subtlety with the id lifecycle between client retries and the stream state, and made the call to defer it and scope Part 2 cleanly. It needs careful tracing of the message id lifecycle — this is not a one-line fix — but the root cause is well-understood.

**How you'd know it worked:** Single send on any question, no error toast, answer persists in chat history. No double-send workaround.

---

### 2. Structured source metadata (`sourceKind`)

The one-line prompt heuristic added in Part 2 is the right answer for now but the wrong answer at scale. It works because the heuristic is generic enough to apply to any workbook where one source looks like a summary and another looks like transaction rows. But it relies on the model interpreting column names and row counts correctly from the text description in `listDataSources`, and a future client's file naming or column naming could break it silently.

The right answer is to infer the source kind at upload time and store it explicitly. When `parseWorkbook` processes a sheet, it already has the column names and row count. A sheet with columns like `month`, `region`, `revenue` and a small row count looks like a summary. A sheet with `order_id`, `sku`, `quantity`, `unit_price` and hundreds of rows looks like a transaction ledger. A sheet with `sku`, `product_name`, `category` and no numeric aggregates is a reference table.

Store that inference as `sourceKind: "summary" | "transactional" | "reference" | null` on the `data_source` record. Expose it through `listDataSources`. Update the system prompt to say "for period totals, prefer `summary` sources." Remove the heuristic line added in Part 2.

**How you'd know it worked:** Q2 and Q3 stay correct without the prompt heuristic. Upload a new file pair — a pivot summary and a transaction export with different filenames and column names — and revenue routing is correct without any prompt change.

---

### 3. Answer citations (sheet and row references)

The brief states this as a hard constraint: every numerical answer must be verifiable by a non-technical reviewer without re-running the agent. The baseline fails this for most questions, and the fix does not fully address it. The agent will say "the GRAND TOTAL row shows $582,159.02" without specifying which sheet or which row. A reviewer has to open the file and find it themselves.

The fix is to extend `queryData`'s response to include the source sheet name and the row indices matched. The system prompt is updated to require the model to include a citation in every numerical answer — something like "Source: `Customer_Revenue`, GRAND TOTAL row." For aggregations, the citation includes the filter applied: "Sum of `Q1_2024_Sales` rows where quarter = Q1."

This is third on the list because it is purely additive — it makes correct answers more auditable but doesn't change what is correct. The first two items fix bugs and architectural fragility. This one fulfils the hard constraint properly.

**How you'd know it worked:** A non-technical reviewer can locate any figure cited in an agent response within the source spreadsheet in under 60 seconds, without asking anyone or re-running the agent.

---

## Decision Log

The five decisions I made during this investigation that shaped the outcome, with the alternatives I genuinely considered.

---

**1. Diagnose fully before writing any code**

I ran all seven sample questions and validated results against the source workbooks before touching the codebase.

The reason is straightforward: if you write code before you have a documented baseline, you can no longer tell which problems you created and which were already there. Any failure you encounter during testing becomes ambiguous — is that a pre-existing bug or something your change introduced? The only way to make confident before/after claims is to have a clean record of the system's behaviour on unaltered code first.

That locked baseline also caught things a quick read-through of the code wouldn't have. Q3 turned out to be two separate failures — missing data *and* wrong product identity. Q7 had a correct verdict but a wrong supporting number. Those are different problems requiring different fixes, and they only became visible by running actual questions against the actual system before anything changed.

---

**2. Chose ingestion as the Part 2 fix over semantics or sprawl**

With three failure modes identified, I had to pick one. Ingestion (#1) was the choice because it is the root cause with the widest blast radius — fixing it makes catalog data and inventory reachable for the first time, unlocks the correct data for Q3, Q5, and Q7, and does not depend on any other fix to show value. Improving column type inference (#2) would improve metadata quality but not open the missing sheets. Tightening the prompt (#3) would reduce sprawl but not change the fact that the model was working with 1/8th of the uploaded data.

---

**3. One `data_source` row per sheet, not a merged table**

The implementation decision for multi-sheet ingestion was whether to store sheets as separate queryable sources or merge them into a single table. Separate sources won because the sheets have incompatible schemas — merging them would produce a sparse table that breaks in-memory filters and confuses column listing for the model. The tradeoff is that the sidebar shows nine entries instead of two for this dataset, and deleting a file requires deleting multiple sources. Acceptable for now; a group-delete affordance is a reasonable future improvement.

---

**4. Reverted the persistence fix and kept Part 2 scoped**

I wrote an idempotent-insert patch for the network error bug early in the process. It didn't fully resolve the issue, and continuing to investigate it would have consumed time and muddied the Part 2 narrative. The brief says "fix one thing well." Shipping a half-working second fix alongside the main fix is worse than acknowledging the bug clearly and documenting it as the first Part 3 priority. Scope discipline matters.

---

**5. Generic prompt heuristic over hardcoded filenames**

When the revenue regression appeared, the AI's first suggestion was to name `monthly_revenue_report.xlsx` in the system prompt and tell the model to use it for revenue questions. It's a reasonable low-level solution to the immediate problem — it would have fixed Q2 and Q3.

I rejected it because my job is to hold the wider context that an AI assistant doesn't naturally consider. Hardcoding a filename works for this demo dataset and breaks the moment a real client uploads files with different names — which is every real client. The product's value proposition is that it accepts any spreadsheet. An instruction that silently stops working on different data is not a fix; it's a demo patch that passes tests and ships a latent bug.

The generic heuristic ("use summary sources, not transaction sheets") works for any workbook with that structure because it describes the shape of the data, not the name of the file. That distinction matters and it came from reviewing what the AI produced and asking whether it held up against the system's actual purpose, not just the immediate failing test.

---

## Known Limitations

**Reconciliation narrative (Q6) overstates missing data.** Post-fix, the agent correctly says transactions don't reconcile to the report, but suggests "additional quarterly sheets may be missing." All four quarter sheets are loaded. The answer's conclusion is right; the reasoning is imprecise. A citation fix (Part 3 #3) would surface the actual sheets used and make this gap visible.

**Prompt heuristic for revenue routing is fragile.** It works for this dataset. A future workbook with ambiguously named columns, or a summary sheet with a large row count, could re-surface the Q2/Q3 routing error. Part 3 #2 addresses this structurally.

**Inventory change over 2024 is not fully answerable.** `Inventory_Snapshot` records the position at 2024-12-31 only. Without an opening figure, the full-year change cannot be calculated. The correct agent response is "here is the EOY stock; I cannot calculate the change without a beginning-of-year figure." This is a data limitation, not an agent bug — but the agent should say this clearly rather than either refusing or guessing.

**`queryData` has a 200-row cap.** Filters run in memory after loading a full table. Fine for these workbooks; would fail on large enterprise exports without server-side aggregation or pagination.

**Network error / chat persistence.** Fresh chat occasionally requires double-send. Root cause identified and documented. Fix deferred to Part 3 #1 to keep Part 2 scoped.

---

## AI Tool Usage

I set the approach: diagnose before fixing, one failure mode for Part 2, a structured investigation using dev logs, before-and-after test battery, separate commits. AI helped execute within that plan — it did not define it.

**Used AI for:** navigating the codebase after forming my own hypotheses about what might be wrong; recording dev logs in a consistent format as work progressed; exploring Part 2 implementation options once I had defined the constraints; drafting and structuring this document from my investigation notes.

**Did not use AI for:** the investigation sequence itself; deciding which failure mode to fix and why; the call to revert the persistence patch; choosing generic over hardcoded prompt wording (I explicitly rejected the filename-based approach on product grounds); running the browser tests and judging pass/fail from what I saw; deciding what goes in Part 3.

AI accelerated execution. The decisions were mine.
