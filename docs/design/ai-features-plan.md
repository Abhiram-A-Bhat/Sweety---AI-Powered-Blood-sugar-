# AI Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add three optional Groq-powered features to Sweety: explain a report, type a reading in plain words, and a personal chat assistant with memory.

**Architecture:** A thin wrapper around `groq-sdk` (`server/src/ai/client.js`) that tests replace with a fake. Three services build on it and on the existing reading, report and cache services. The assistant's memory is two tables plus four tools the model can call, each scoped to the signed-in user. The client hides every AI control unless `GET /api/ai/status` says AI is on.

**Tech Stack:** Node 22+, Express 5, PostgreSQL, `groq-sdk` 1.x, React 19, Vitest + React Testing Library, Jest + Supertest.

**Spec:** `docs/design/ai-features.md`

## Global Constraints

- Env: `GROQ_API_KEY` (empty = AI off), `GROQ_MODEL` (default `openai/gpt-oss-120b`). The tests always run with AI off unless a test installs the fake client.
- All AI routes live under `/api/ai`, are patient-only, and need a login.
- With AI off: `GET /api/ai/status` returns `{ "enabled": false }`, and every other `/api/ai` route returns 404 with code `AI_DISABLED`, message `AI features are turned off on this server.`
- Any model or network failure: 503, code `AI_UNAVAILABLE`, message `The AI assistant is unavailable right now. Please try again later.`
- The assistant never writes readings. Tools: `get_readings`, `get_report`, `save_memory`, `forget_memory` only.
- Memory: at most 30 notes per user (saving a 31st drops the oldest), each at most 200 characters, no case-insensitive duplicates.
- Chat: message at most 1,000 characters; context = last 20 messages; at most 5 tool rounds per turn.
- Plain-word text: at most 200 characters. The server returns a draft and never saves.
- Report explanations are cached with `cache.getOrSet` under `sweety:insight:<userId>:<type>:<date>`, so a reading change clears them.
- Disclaimer shown under every AI text: `Written by AI from your readings. Not medical advice.`
- AI replies render as plain text (React text nodes), never as HTML.
- AI routes are rate limited per user: 20 requests a minute (off in tests).

## Review Focus

- The model calls an unknown tool or sends arguments that aren't valid JSON: the tool result is an error message and the loop goes on; nothing crashes (Task 4).
- The model keeps calling tools: after 5 rounds the user gets `Sorry, I couldn't finish that. Please try asking another way.` (Task 4).
- `forget_memory` with another user's note id, or `get_readings` for any user but the signed-in one: impossible, because tools never take a user id and every query filters by the session's id (Task 4).
- Groq throws (network error, 429): the reply is 503 and the user's message is not saved, so a retry doesn't duplicate it (Task 4).
- Plain words with no reading in them ("hello"): 422, message `I couldn't find a reading in that. Try something like "142 after lunch today".` (Task 3).

---

### Task 1: AI switch, Groq client wrapper and database tables

**Files:**
- Modify: `server/package.json` (add `groq-sdk`), `server/src/config.js`, `server/src/app.js`, `.env.example`
- Create: `server/src/ai/client.js`, `server/src/db/migrations/002_ai.sql`, `server/src/routes/ai.js`, `server/tests/fakeGroq.js`, `server/tests/ai.test.js`
- Modify: `server/tests/helpers.js` (truncate the new tables; reset the AI client to off in `resetDb`)

**Interfaces:**
- Produces: `ai.isEnabled(): boolean`; `ai.complete(params): Promise<ChatCompletionMessage>` (adds `model: config.groqModel`, returns `choices[0].message`, turns any thrown error into the 503 `AppError`); `ai._setClient(client | null)`.
- Produces: `fakeGroq(replies: Array<object | Error>) -> { client, calls }`; each `create(params)` call records `params` in `calls` and returns `{ choices: [{ message: replies[i] }] }`, or throws when `replies[i]` is an `Error`.
- Produces: `aiError.unavailable()`, `aiError.disabled()` in `client.js`; router middleware `requireAi`.
- Produces tables: `chat_messages(id, user_id, role CHECK IN ('user','assistant'), content TEXT, created_at)`, `ai_memories(id, user_id, fact VARCHAR(200), created_at)` with `UNIQUE (user_id, LOWER(fact))` index, both `ON DELETE CASCADE`.

- [ ] **Step 1: Write the failing tests** in `server/tests/ai.test.js`, `describe('AI switch')`:
  - `GET /api/ai/status` as a patient → `{ enabled: false }`; after `ai._setClient(fakeGroq([]).client)` → `{ enabled: true }`.
  - With AI off, `POST /api/ai/parse-reading` → 404, `error.code === 'AI_DISABLED'`.
  - A doctor calling `GET /api/ai/status` → 403.
  - `ai.complete` with a fake that throws → rejects with status 503, code `AI_UNAVAILABLE`.
- [ ] **Step 2: Run** `npx jest ai` → FAIL (route not found).
- [ ] **Step 3: Implement.** Config: `groqApiKey: isTest ? '' : process.env.GROQ_API_KEY || ''`, `groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-120b'`. `client.js` builds `new Groq({ apiKey })` only when the key is set. Mount `app.use('/api/ai', requireAuth, requireRole('patient'), require('./routes/ai'))`. The router starts with an `express-rate-limit` limiter keyed by `req.user.id` (20 a minute, skipped in tests, 429 message `Too many AI requests. Please wait a minute.`). Add both variables to `.env.example` with comments.
- [ ] **Step 4: Run** `npx jest` → all pass, including the old suites.
- [ ] **Step 5: Commit** `feat(ai): optional Groq client, AI status route and chat tables`

### Task 2: Explain this report

**Files:**
- Create: `server/src/ai/prompts.js`, `server/src/services/aiInsightService.js`
- Modify: `server/src/routes/ai.js`
- Test: `server/tests/ai.test.js`

**Interfaces:**
- Consumes: `reportService.getReport(userId, type, date) -> { report }`, `cache.getOrSet(userId, key, compute)`, `ai.complete`.
- Produces: `SAFETY_RULES: string` and `reportInsightMessages(report): ChatMessage[]` in `prompts.js`; `explainReport(userId, type, date) -> Promise<{ text: string, cached: boolean }>`.
- Route: `POST /api/ai/reports/:type/explain?date=YYYY-MM-DD` → `{ text }` with header `X-Cache`.

- [ ] **Step 1: Write the failing tests**, `describe('explain report')` (seed 3 readings on 2026-10-15):
  - Returns the fake's text. The user message sent to the model includes `"average":134.3` and does not include the user's email or name.
  - A second call → `X-Cache: HIT` and the fake was called once; after `POST /api/readings` the next call is a `MISS`.
  - An empty period → 422, message `There are no readings to explain in this period.`, and the fake was never called.
  - `type=weekly` → 400 (from `getReport`).
- [ ] **Step 2: Run** `npx jest ai -t "explain"` → FAIL.
- [ ] **Step 3: Implement.** The model input is JSON of `{ type, range, stats, statusCounts, inTargetPercent, slotAverages, days }`, where `days` is the series entries that have readings (`date`, `average`, `count`), plus the target bands (low < 70, fasting 80–130, after meals < 180). The system prompt is `SAFETY_RULES` plus: at most 120 words, use only the numbers given, no medicine or dose advice, end with one practical, non-medical suggestion.
- [ ] **Step 4: Run** `npx jest` → all pass.
- [ ] **Step 5: Commit** `feat(ai): explain a report in plain language, cached with the report`

### Task 3: Type a reading in plain words

**Files:**
- Create: `server/src/services/aiParseService.js`
- Modify: `server/src/ai/prompts.js`, `server/src/routes/ai.js`
- Test: `server/tests/ai.test.js`

**Interfaces:**
- Consumes: `validateReadingInput(body, { partial: true })`, `todayInZone(config.timezone)`, `SLOT_KEYS`.
- Produces: `parseReading(text: string) -> Promise<{ draft: { date: string|null, slot: string|null, value: number|null }, errors: Record<string,string> }>`.
- Route: `POST /api/ai/parse-reading` with body `{ text }` → 200 `{ draft, errors }`.
- Request to the model: `response_format: { type: 'json_schema', json_schema: { name: 'reading_draft', strict: true, schema } }`; schema properties `date` (`['string','null']`), `slot` (`enum` of the four keys plus `null`), `value` (`['integer','null']`), all required, `additionalProperties: false`.

- [ ] **Step 1: Write the failing tests**, `describe('plain-word reading')`:
  - Fake returns `'{"date":"<yesterday>","slot":"after_lunch","value":142}'` → 200, `draft` equal to that, `errors` `{}`; the system prompt sent includes today's date.
  - Fake returns a tomorrow date → 200 with `errors.date === 'Date cannot be in the future.'`.
  - Fake returns all nulls → 422 with the Review Focus message.
  - Fake returns `'not json'` → 503 `AI_UNAVAILABLE`.
  - Text of 201 characters, or empty → 422 `Please type up to 200 characters.` / `Please type a reading.`, and the fake was never called.
- [ ] **Step 2: Run** `npx jest ai -t "plain-word"` → FAIL.
- [ ] **Step 3: Implement.** Validate only the draft's non-null fields; return the draft whatever the errors are, so the form can show them.
- [ ] **Step 4: Run** `npx jest` → all pass.
- [ ] **Step 5: Commit** `feat(ai): turn a plain-word reading into a form draft`

### Task 4: Ask Sweety: memory, tools and chat

**Files:**
- Create: `server/src/services/memoryService.js`, `server/src/ai/tools.js`, `server/src/services/chatService.js`
- Modify: `server/src/ai/prompts.js`, `server/src/routes/ai.js`
- Test: `server/tests/ai.test.js`

**Interfaces:**
- Produces `memoryService`: `list(userId) -> Memory[]` (newest first; `{ id, fact, createdAt }`), `save(userId, fact) -> Memory` (trims, checks length, ignores case-insensitive duplicates by returning the existing note, drops the oldest past 30), `remove(userId, id)` (404 `Note not found.` unless it is that user's).
- Produces `tools.js`: `TOOL_DEFINITIONS` (OpenAI function format) and `runTool(userId, name, rawArgs: string) -> Promise<object>`. It never throws: bad JSON, an unknown tool or an `AppError` becomes `{ error: message }`.
  - `get_readings({ from?, to?, slot? })`: defaults to the last 14 days, at most 92 days, newest 60 readings, through `readingService.list`.
  - `get_report({ type, date? })`: through `reportService.getReport`, returning `stats`, `range`, `slotAverages`, `inTargetPercent`.
  - `save_memory({ fact })`, `forget_memory({ id })`.
- Produces `chatService`: `history(userId) -> { messages: {role, content, createdAt}[], memories }` (last 50), `send(userId, message) -> { reply: string, memories: Memory[] }`, `clear(userId)` (deletes messages, keeps notes), `snapshot(userId, today) -> object` (last 14 days: count, average, highest, lowest, low count, per-slot averages, latest reading).
- `chatSystemMessage({ name, today, memories, snapshot }): string` in `prompts.js`: `SAFETY_RULES`; the low-glucose rule (below 54 mg/dl or symptoms of a low: treat it now with fast sugar and get medical help); explains glucose topics in simple words; uses tools for the user's data; saves a note only for lasting, useful facts the user states (routines, preferences, conditions, goals), never readings; the notes and the snapshot.
- Routes: `GET /api/ai/chat` → `history`; `POST /api/ai/chat` `{ message }` → `send`; `DELETE /api/ai/chat` → 204; `DELETE /api/ai/memories/:id` → 204.

- [ ] **Step 1: Write the failing tests**, `describe('Ask Sweety')`:
  - A plain answer: the fake returns `{ content: 'Fasting means…' }` → reply returned, both turns saved, `GET /api/ai/chat` lists 2 messages.
  - Memory through a tool: the fake first returns a `save_memory` tool call with `{"fact":"Walks after dinner"}`, then text → the reply's `memories` contains the note; the second `create` call's messages include a `tool` message with the matching `tool_call_id`; the next turn's system message contains `Walks after dinner`.
  - `get_readings` tool: the result sent back contains the user's seeded value and none of another user's readings.
  - Isolation: user B's `forget_memory` with user A's note id → tool result `{ error: 'Note not found.' }`, A's note still there; `DELETE /api/ai/memories/<A's id>` as B → 404.
  - Bad tool arguments (`'{oops'`) and an unknown tool name → the tool results are `{ error: … }` and the final text still comes back.
  - Six tool-call replies in a row → reply is the Review Focus fallback, and the fake was called 6 times (5 tool rounds plus the 6th answer refused).
  - Fake throws → 503 and no message saved.
  - Message of 1,001 characters → 422 `Please keep your message under 1,000 characters.`
  - Memory cap: saving 31 notes keeps 30 and drops the first; a duplicate in another case returns the existing note.
  - `DELETE /api/ai/chat` empties the history but keeps the notes.
- [ ] **Step 2: Run** `npx jest ai -t "Ask Sweety"` → FAIL.
- [ ] **Step 3: Implement.** Loop: send the system message, the last 20 messages and the new message; while the reply has `tool_calls` and rounds < 5, append the assistant message and one `tool` message per call (`runTool` results, `JSON.stringify`); if it still asks for tools after 5 rounds, use the fallback. Empty final text also gets the fallback. Save the user message and the reply in one transaction, only after success.
- [ ] **Step 4: Run** `npx jest` → all pass.
- [ ] **Step 5: Commit** `feat(ai): Ask Sweety assistant with per-user memory and data tools`

### Task 5: Client: explain button and plain-word entry

**Files:**
- Modify: `client/src/lib/api.js`, `client/src/components/ReportsPanel.jsx`, `client/src/pages/ReportsPage.jsx`, `client/src/components/ReadingForm.jsx`, `client/src/pages/TodayPage.jsx`, `client/src/styles.css`
- Create: `client/src/lib/ai.js`, `client/src/components/AiExplain.jsx`, `client/src/components/QuickEntry.jsx`
- Test: `client/src/__tests__/AiFeatures.test.jsx`, `client/src/__tests__/ReadingForm.test.jsx`

**Interfaces:**
- Produces api: `aiStatus()`, `explainReport(type, date)`, `parseReading(text)`, `chatHistory()`, `sendChat(message)`, `clearChat()`, `deleteMemory(id)`.
- Produces `useAiEnabled(): boolean` (fetches status once per page load and shares the result; false on any error).
- Produces `<AiExplain load={() => Promise<{text}>} />`: a button `Explain this report`, then the text and the disclaimer; errors shown in `form-error`.
- `ReportsPanel` gains an optional prop `explain(type, date)`; when given and the report isn't empty, it renders `AiExplain` keyed by type and range.
- `ReadingForm` gains an optional prop `draft: { date, slot, value }`, used for the starting values when `initial` is not set.
- Produces `<QuickEntry onDraft={(draft, errors) => void} />`: labelled input `Type a reading` with the placeholder `e.g. 142 after lunch yesterday`, and a button `Fill in the form`.

- [ ] **Step 1: Write the failing tests:**
  - `ReadingForm` with `draft={{ date: TODAY, slot: 'after_lunch', value: 142 }}` → value `142`, After lunch checked.
  - `AiExplain`: click → shows the resolved text and the disclaimer; a rejected load shows its message.
  - `QuickEntry`: typing and pressing the button calls `api.parseReading` (mocked with `vi.mock('../lib/api')`) and `onDraft` with the draft.
- [ ] **Step 2: Run** `npx vitest run` → FAIL.
- [ ] **Step 3: Implement.** TodayPage shows `QuickEntry` above the add form when AI is on and nothing is being edited; on a draft it sets the page date and remounts the form with `key` and `draft`.
- [ ] **Step 4: Run** `npx vitest run` and `npx vite build` → pass.
- [ ] **Step 5: Commit** `feat(client): explain a report and type a reading in plain words`

### Task 6: Client: Ask Sweety page

**Files:**
- Create: `client/src/pages/AssistantPage.jsx`
- Modify: `client/src/App.jsx` (route `/assistant`, patient-only), `client/src/components/Layout.jsx` (nav `Ask Sweety` when AI is on), `client/src/styles.css`
- Test: `client/src/__tests__/AiFeatures.test.jsx`

**Interfaces:**
- Consumes: the api functions and `useAiEnabled` from Task 5.

- [ ] **Step 1: Write the failing tests** (api mocked):
  - It loads the history; sending `How was my week?` shows that message right away, then the mocked reply.
  - The memory panel lists the notes; clicking `Forget` on one calls `deleteMemory(id)` and removes it.
  - With no notes, it shows `Sweety will remember useful things you tell it, like your routine.`
- [ ] **Step 2: Run** `npx vitest run` → FAIL.
- [ ] **Step 3: Implement.** The page has a message list (`aria-live="polite"`), a textarea where Enter sends and Shift+Enter adds a new line, three starter questions shown when the history is empty, a `Clear chat` button (confirm dialog), and the memory panel with the disclaimer.
- [ ] **Step 4: Run** `npx vitest run` and `npx vite build` → pass.
- [ ] **Step 5: Commit** `feat(client): Ask Sweety chat page with memory panel`

### Task 7: Docs, Docker and full check

**Files:**
- Modify: `README.md` (AI section: what each feature does, setup, what data goes to Groq and when, why the Hermes-style design was chosen; env table rows), `docker-compose.yml` (`GROQ_API_KEY: ${GROQ_API_KEY:-}`, `GROQ_MODEL`), `server/openapi.yaml` (the `/ai/*` paths)

- [ ] **Step 1:** Update the docs. Validate that `openapi.yaml` parses and all `$ref`s resolve.
- [ ] **Step 2:** Run the full server suite against PostgreSQL and the client suite and build → all pass.
- [ ] **Step 3:** Browser check without a key: no AI controls anywhere, and everything else still works. With a key in `.env`: explain a report, fill the form from plain words, and chat (save a note, ask about last week, check the safety answer to "should I take more insulin?").
- [ ] **Step 4: Commit** `docs: AI features, Groq setup and privacy notes`
