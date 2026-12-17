# AI features: design

Date: 15 December 2026. Status: implemented.

## Why

Sweety is the take-home for a "Junior Full Stack Developer – JavaScript & AI" role. The required
features and all bonus tasks already work. These additions show practical AI work that a reviewer
can run, read and trust, without weakening what already works.

## What gets built

1. **Explain this report.** A button under a report asks the model for a short, plain-language
   description of the patterns in it.
2. **Type a reading in plain words.** "142 after lunch yesterday" fills in the reading form. The user
   checks it and presses Save, so the normal validation and day rules still apply.
3. **Ask Sweety, a chat assistant.** It explains blood glucose topics, answers questions about the
   user's own readings, and remembers things the user tells it.

## Goals

- Every AI feature is optional. With no `GROQ_API_KEY`, the AI parts are hidden and the app works as before.
- Personal: each reply uses that user's latest readings and the notes the assistant keeps about them.
- "Learns continuously" means memory plus live data, not model training: the assistant saves short
  notes about the user and reads current readings on every turn. Users can see and delete the notes.
- Tests need no key and cost nothing: they use a fake model client.

## Non-goals

- No model training or fine-tuning.
- The assistant never writes, edits or deletes readings.
- No streaming replies. Groq is fast enough for whole replies.
- Doctors don't get AI features in this version.

## Anti-goals (a failure even if it works)

- Advice on medicine or doses, or a diagnosis.
- One user's data or notes reaching another user.
- A missing key, a Groq outage or a bad model reply breaking any non-AI feature.
- Numbers in an explanation that aren't in the user's data.

## Approaches considered

| Approach | Trade-off |
| --- | --- |
| **Hermes Agent (Nous Research) as a separate service** | Real "agent that learns" with memory and skills, but it is one person's agent: per-user memory needs one Hermes profile per Sweety user, it adds a Python service, and its terminal and file tools would have to be locked down before app users could reach it. |
| **Hermes-style memory inside the Node server, calling Groq directly (chosen)** | Same idea (memory notes, live data through tools, a loop the model drives) in about 500 lines of JavaScript that reuse the existing auth, data access and cache. No extra service. |
| Claude API | Also a strong option; Groq was chosen for its speed and free tier. |

## Decisions

- **Provider:** Groq, through the official `groq-sdk` package. Model in `GROQ_MODEL`, default
  `openai/gpt-oss-120b` (supports tool calls and strict JSON output on Groq).
- **Where the code lives:** `server/src/ai/` (client wrapper, prompts, tools) and
  `server/src/services/ai*.js`; routes under `/api/ai`, patient-only.
- **Report explanation:** the server sends only the report's computed figures (stats, slot averages,
  status counts, daily averages), never names or emails. Answers are cached with the report cache and
  cleared when a reading changes.
- **Plain-word entry:** strict JSON schema `{date, slot, value}`, each nullable. The server checks the
  draft with the existing validation and returns it with any messages; it never saves.
- **Chat memory:** two new tables, `chat_messages` (user and assistant turns) and `ai_memories`
  (short notes, at most 30 per user, at most 200 characters each).
- **Chat context per turn:** safety rules, today's date, the user's notes, a 14-day summary of their
  readings, and the last 20 messages.
- **Chat tools:** `get_readings`, `get_report`, `save_memory`, `forget_memory`. Every tool runs with
  the signed-in user's id, so the model can't reach anyone else's data. At most 5 tool rounds per turn.
- **Safety:** the system prompt forbids medicine and dose advice and diagnosis, and requires the low
  glucose guidance (below 54 mg/dl or symptoms: treat it now, get help). Replies show as plain text, not HTML.
- **Limits:** AI routes are rate limited per user; messages are capped at 1,000 characters.
- **Errors:** any model or network failure returns 503 "The AI assistant is unavailable right now."
- **Privacy:** README states what goes to Groq and when.

## Left to the builder

Prompt wording, exact UI layout and copy, and the snapshot's exact fields.
