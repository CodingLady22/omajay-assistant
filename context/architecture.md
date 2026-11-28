# Architecture

## Stack

| Layer             | Tool                                  | Purpose                                            |
| ----------------- | ------------------------------------- | -------------------------------------------------- |
| Frontend          | React 19 + Vite + TypeScript          | Secondary web dashboard                            |
| Styling           | Tailwind CSS v4                       | UI styling via `@theme` tokens                     |
| Backend           | Node.js + Express + TypeScript        | REST API server                                    |
| Agent framework   | LangGraph.js + LangChain.js           | Multi-agent orchestration                          |
| LLM               | Gemini via `@langchain/google`        | Routing, scripts, summaries, contract drafting     |
| Database          | MongoDB                               | All data — documents, state, cache                 |
| Vector search     | MongoDB Atlas Vector Search           | RAG over rate cards + old contracts                |
| Messaging         | WhatsApp Cloud API (Meta)             | Primary interface — send + receive                 |
| Instagram         | Instagram Graph API                   | DMs + trending posts                               |
| YouTube           | YouTube Data API v3                   | Trending videos                                    |
| Calendar          | Google Calendar API                   | Read + create events                               |
| PDF generation    | pdf-lib                               | Editable contract PDFs                             |
| Scheduling        | node-cron                             | Daily trends scan + morning briefing               |
| Validation        | zod                                   | Schema validation everywhere                       |

> **Model note:** This project uses Gemini for now (`@langchain/google`, imported from its `/node` entrypoint — the package replacing the now-deprecated `@langchain/google-genai`) — it has a free tier suited to development and testing. Before production, Anthropic and OpenAI will be added as fallback providers so the assistant survives a single provider outage; which provider(s) the client ultimately prefers isn't decided yet. Because the provider is expected to change and multiply, `lib/llm.ts` must expose one provider-agnostic client that every agent imports — no agent file may import a provider SDK directly or hardcode a model string, so adding or swapping providers later never touches agent code.

---

## Two Surfaces, One Brain

The agent graph is the brain. It is reached two ways:

```
WhatsApp message  ─┐
                   ├─→  REST API  ─→  LangGraph orchestrator  ─→  agent nodes
Web dashboard     ─┘
```

Both surfaces hit the same REST endpoints. The same orchestrator runs regardless of where the message came from. WhatsApp is primary; the dashboard is a window into the same system.

---

## Folder Structure

```
/
├── AGENTS.md                          → Skills index + how the agent should work
├── context/                           → All context files (this folder)
│   ├── project-overview.md
│   ├── architecture.md
│   ├── ui-tokens.md
│   ├── ui-rules.md
│   ├── ui-registry.md
│   ├── code-standards.md
│   ├── library-docs.md
│   ├── build-plan.md
│   ├── progress-tracker.md
│   └── designs/
│       └── glam-ai.html               → Dashboard design reference
│
├── server/                            → Node.js + Express backend
│   ├── index.ts                       → Express app entry, route mounting
│   ├── middleware/
│   │   ├── requireAuth.ts             → Gates /api/* on a valid session cookie (feature 26)
│   │   └── errorHandler.ts            → App-wide JSON error handler, mounted last (feature 28)
│   ├── routes/
│   │   ├── auth.ts                    → POST /api/auth/login, /logout, GET /status — unauthenticated
│   │   ├── chat.ts                    → POST /api/chat — main agent entry
│   │   ├── whatsapp.ts                → WhatsApp webhook (verify + receive)
│   │   ├── trends.ts                  → GET /api/trends
│   │   ├── scripts.ts                 → GET /api/scripts, POST /:id/status, POST /:id/revise, PUT /api/scripts/:id ({ version, draft })
│   │   ├── calendar.ts                → GET /api/calendar, POST /api/calendar/propose
│   │   ├── dms.ts                     → GET /api/dms, POST /api/dms/draft-reply
│   │   ├── contracts.ts               → POST /api/contracts/draft, GET /api/contracts, PUT /api/contracts/:id ({ version, terms }), POST /api/contracts/:id/pdf ({ version }, render), GET /api/contracts/:id/pdf
│   │   ├── documents.ts               → GET/POST /api/documents, DELETE /api/documents/:source
│   │   └── settings.ts                → GET/POST /api/settings — briefing time, reminders, connected-accounts status
│   │
│   ├── agents/                        → LangGraph graph — the brain
│   │   ├── graph.ts                   → Graph definition, nodes + edges
│   │   ├── state.ts                   → Shared AgentState (zod + Annotation)
│   │   ├── orchestrator.ts            → Intent router node
│   │   ├── trends-agent.ts            → Instagram + YouTube trend scan + ranking
│   │   ├── content-agent.ts           → Scripts, captions, hashtags
│   │   ├── calendar-agent.ts          → Read events + propose new events
│   │   ├── dms-agent.ts               → Fetch, classify, summarise, draft replies
│   │   ├── contracts-agent.ts         → RAG retrieve + draft + PDF
│   │   ├── briefing-agent.ts          → Morning briefing builder
│   │   └── types.ts                   → Agent-specific types
│   │
│   ├── services/                      → Third-party API clients
│   │   ├── whatsapp.ts                → WhatsApp Cloud API send/receive
│   │   ├── instagram.ts               → Instagram Graph API (DMs + trends)
│   │   ├── youtube.ts                 → YouTube Data API client
│   │   ├── tiktok.ts                  → STUB — returns [] until API access
│   │   ├── google-calendar.ts         → Google Calendar client
│   │   └── pdf.ts                     → pdf-lib contract rendering
│   │
│   ├── rag/                           → Retrieval over her private documents
│   │   ├── ingest.ts                  → Chunk + embed rate cards / contracts, list/remove by source
│   │   ├── parse.ts                   → Extract text from an uploaded file (PDF via pdf-parse, else UTF-8)
│   │   ├── retrieve.ts                → Vector search query
│   │   └── embeddings.ts              → Embedding model client
│   │
│   ├── jobs/                          → Scheduled tasks
│   │   ├── scheduler.ts               → node-cron registration
│   │   ├── daily-trends.ts            → Daily Instagram + YouTube scan
│   │   └── morning-briefing.ts        → Daily WhatsApp briefing
│   │
│   ├── db/
│   │   ├── client.ts                  → MongoDB connection (singleton)
│   │   ├── collections.ts             → Typed collection accessors
│   │   ├── indexes.ts                 → Index setup incl. vector index
│   │   ├── profile.ts                 → getProfile() — shared across trends-agent, content-agent, jobs/*
│   │   ├── gridfs.ts                  → GridFS upload/download/delete for contract PDFs
│   │   └── versioning.ts              → Shared version check + conflict error for contracts and scripts
│   │
│   ├── lib/
│   │   ├── llm.ts                     → LLM client (Gemini for now) — single source of model config
│   │   ├── logger.ts                  → Structured logging
│   │   ├── env.ts                     → zod-validated env loading
│   │   ├── session.ts                 → Session cookie create/verify + password check (feature 26)
│   │   ├── validation.ts              → parseRequest + objectIdSchema; a bad request is a 400 (feature 28)
│   │   ├── routeErrors.ts             → Shared route catch-block response (feature 28)
│   │   └── utils.ts                   → Shared helpers + constants
│   │
│   └── types/
│       └── index.ts                   → Shared backend types
│
└── client/                               → React + Vite dashboard
    ├── index.html
    ├── src/
    │   ├── main.tsx
    │   ├── App.tsx                     → Router + layout
    │   ├── index.css                  → Tailwind v4 @theme tokens
    │   ├── lib/
    │   │   ├── api.ts                  → fetch wrapper for REST API
    │   │   └── normalize.ts            → Canonical form of editable terms/scripts, for dirty checks (feature 28)
    │   ├── components/
    │   │   ├── layout/
    │   │   │   ├── Sidebar.tsx
    │   │   │   └── Topbar.tsx
    │   │   ├── chat/
    │   │   │   ├── ChatPanel.tsx
    │   │   │   ├── MessageBubble.tsx
    │   │   │   └── QuickChips.tsx
    │   │   ├── trends/
    │   │   │   └── TrendCard.tsx
    │   │   ├── scripts/
    │   │   │   └── ScriptCard.tsx
    │   │   ├── calendar/
    │   │   │   ├── CalendarGrid.tsx
    │   │   │   └── EventItem.tsx
    │   │   ├── dms/
    │   │   │   └── DmItem.tsx
    │   │   ├── contracts/
    │   │   │   └── ContractCard.tsx
    │   │   ├── documents/
    │   │   │   ├── DocumentRow.tsx
    │   │   │   └── UploadDocumentForm.tsx
    │   │   └── common/
    │   │       ├── Chip.tsx
    │   │       ├── ConfirmDialog.tsx
    │   │       └── Modal.tsx           → Reusable content-modal shell (feature 28)
    │   └── pages/
    │       ├── LoginPage.tsx           → Password gate, rendered instead of the shell when unauthenticated (feature 26)
    │       ├── ChatPage.tsx
    │       ├── TrendsPage.tsx
    │       ├── ScriptsPage.tsx
    │       ├── CalendarPage.tsx
    │       ├── DmsPage.tsx
    │       ├── ContractsPage.tsx
    │       └── SettingsPage.tsx
    └── ...
```

---

## System Boundaries

| Folder            | Owns                                                                              |
| ----------------- | --------------------------------------------------------------------------------- |
| `server/middleware/` | Cross-cutting Express gating only (e.g. `requireAuth`) — no business logic, no agent/service calls. |
| `server/routes/`  | HTTP only — parse request, call a node or service, shape the response. No logic.   |
| `server/agents/`  | All agent reasoning. Never imports from `routes/`, `services/` clients call out.   |
| `server/services/`| Third-party API wrappers only. No agent reasoning, no DB writes beyond caching.    |
| `server/rag/`     | Embedding + retrieval only. Used by the contracts agent.                           |
| `server/jobs/`    | Scheduled triggers only. They call agents — they contain no agent logic.           |
| `server/db/`      | MongoDB connection, typed collections, indexes. No business logic.                 |
| `server/lib/`     | LLM client, env, logging, shared utils. Imported everywhere.                       |
| `client/`         | UI only. No agent logic. Talks to the backend through `client/src/lib/api.ts`.    |

---

## Data Flow

### WhatsApp message in

```
Sofia sends WhatsApp message
        ↓
WhatsApp Cloud API → POST /api/whatsapp webhook
        ↓
Verify signature, parse message text + sender
        ↓
Call LangGraph orchestrator with { text, channel: "whatsapp" }
        ↓
Orchestrator classifies intent → routes to the right agent node
        ↓
Agent node does its work (may call a service + DB)
        ↓
Response text returned
        ↓
services/whatsapp.ts sends the reply back to Sofia
```

### Dashboard chat in

```
Dashboard sends POST /api/chat { text }
        ↓
Same orchestrator, channel: "web"
        ↓
Response returned as JSON to the dashboard
```

### Daily trends scan (scheduled)

```
node-cron fires daily-trends job
        ↓
trends-agent scans Instagram Graph + YouTube Data
        ↓
The LLM scores each item for makeup-niche relevance
        ↓
Top results upserted into `trends` collection
```

### Morning briefing (scheduled, autonomous)

```
node-cron fires morning-briefing job
        ↓
briefing-agent gathers: today's events, unfinished drafts,
unsent contracts, unreplied brand DMs
        ↓
The LLM composes a short briefing that asks the plan for the day
        ↓
services/whatsapp.ts sends it to Sofia
```

### Contract draft (RAG)

```
Sofia: "draft a contract for the Velour summer deal"
        ↓
contracts-agent retrieves her relevant rate card lines + past
contract clauses from MongoDB Atlas Vector Search
        ↓
The LLM drafts the contract grounded ONLY in retrieved material
        ↓
Saved to `contracts` collection as structured terms (no PDF yet)
        ↓
She reviews/edits terms in the Contracts modal, then "Save as PDF":
pdf-lib renders an editable PDF from the stored terms → GridFS
        ↓
Downloadable from the dashboard (WhatsApp document delivery still deferred with feature 05)
```

---

## The Agent Graph

The graph is a router-and-specialists pattern. One orchestrator classifies intent, then hands off to exactly one specialist node, which returns a response.

```
                         ┌──────────────────┐
   incoming message ───→ │   orchestrator   │  (classify intent)
                         └────────┬─────────┘
            ┌─────────────┬───────┼────────┬─────────────┬──────────────┐
            ↓             ↓       ↓        ↓             ↓              ↓
        trends        content  calendar   dms        contracts     briefing
        agent          agent    agent    agent         agent         agent
            └─────────────┴───────┴────────┴─────────────┴──────────────┘
                                   ↓
                            response text
```

- **orchestrator** — single LLM call returns one intent label from a fixed set. Falls back to `content` (general chat) if unsure.
- **trends** — reads stored trends; can trigger a live scan.
- **content** — generates scripts/captions/hashtags.
- **calendar** — reads events; for adds, returns a *proposal* (does not write).
- **dms** — fetches + classifies + drafts; never sends.
- **contracts** — RAG retrieve → draft → PDF.
- **briefing** — only invoked by the scheduler, not the orchestrator.

Intent set (fixed — never invent new ones without updating this list and the orchestrator prompt):

```
trends | content | calendar_read | calendar_add | dms | contract | smalltalk
```

---

## MongoDB Schema

MongoDB holds everything. Collections:

### `profile`

Single document — Sofia's info and preferences.

| Field            | Type     | Notes                                       |
| ---------------- | -------- | ------------------------------------------- |
| _id              | ObjectId |                                             |
| name             | string   | "Sofia Caruso"                              |
| handle           | string   | "@sofiaglam"                                |
| whatsapp_number  | string   | E.164 format, where briefings are sent      |
| niche            | string   | "makeup / beauty"                           |
| style_notes      | string   | Tone + content style for scripts            |
| briefing_time    | string   | Local time for morning briefing, e.g. 08:00 |
| timezone         | string   | IANA tz, e.g. "Europe/Rome"                 |
| reminders        | object   | Optional. `{ events, scripts, contracts, dms: boolean }` — which content categories the daily briefing includes (feature 24). Missing on a legacy profile → every category defaults to `true`. |
| created_at       | Date     |                                             |
| updated_at       | Date     |                                             |

### `trends`

Trending content from the scheduled scan.

| Field        | Type     | Notes                                   |
| ------------ | -------- | --------------------------------------- |
| _id          | ObjectId |                                         |
| platform     | string   | "instagram" \| "youtube" (\| "tiktok")  |
| external_id  | string   | Platform post/video id (dedupe key)     |
| title        | string   |                                         |
| url          | string   |                                         |
| thumbnail    | string   | Optional                                |
| metric       | string   | e.g. "2.4M views"                       |
| metric_value | number   | Numeric for sorting                     |
| relevance    | number   | 0-100, LLM-scored to her niche          |
| summary      | string   | Why it's relevant / content angle       |
| scanned_at   | Date     |                                         |

### `scripts`

Generated content. A discriminated union on `kind` — each kind carries only the fields it needs, rather than one generic `body` object shared by all three (feature 11 decision, replacing the original loose `body` shape).

| Field      | Type     | Notes                                                                        |
| ---------- | -------- | ----------------------------------------------------------------------------- |
| _id        | ObjectId |                                                                               |
| kind       | string   | "reel" \| "caption" \| "carousel" — discriminant                             |
| title      | string   |                                                                               |
| trend_id   | ObjectId | Optional — source trend. Not wired until a structured trend reference travels with a chat request (deferred at feature 11) |
| hashtags   | string[] | Always present, independent of kind                                          |
| status     | string   | "draft" \| "posted"                                                          |
| version    | number   | Optimistic-concurrency counter, as on `contracts` (`db/versioning.ts`). A save that changes the text sends the version its editor (modal or chat session) opened on; a mismatch is a 409. Absent on older scripts, which counts as 0. Status changes and no-edit saves don't touch it |
| created_at | Date     |                                                                               |

Kind-specific fields:

| kind     | Fields                                                                      |
| -------- | ---------------------------------------------------------------------------- |
| reel     | `hook: string`, `body: string`, `cta: string`                                |
| caption  | `variants: string[]` — multiple caption options in one draft                 |
| carousel | `text: string` — schema-complete only; content-agent doesn't generate this kind yet (no design mock, feature 11 decision) |

### `dms`

Cached Instagram DMs + classification.

| Field          | Type     | Notes                                          |
| -------------- | -------- | ---------------------------------------------- |
| _id            | ObjectId |                                                |
| ig_thread_id   | string   | Instagram conversation id                      |
| sender_name    | string   |                                                |
| sender_handle  | string   |                                                |
| last_message   | string   |                                                |
| classification | string   | "brand_inquiry" \| "active_collab" \| "ignore" |
| summary        | string   | LLM summary                                    |
| draft_reply    | string   | Suggested reply — NOT sent                     |
| unread         | boolean  |                                                |
| fetched_at     | Date     |                                                |

### `events`

Calendar cache + pending proposals.

| Field         | Type     | Notes                                          |
| ------------- | -------- | ---------------------------------------------- |
| _id           | ObjectId |                                                |
| gcal_id       | string   | Google Calendar event id (null if proposed)    |
| title         | string   |                                                |
| start         | Date     |                                                |
| end           | Date     |                                                |
| location      | string   |                                                |
| status        | string   | "confirmed" \| "proposed"                      |
| created_at    | Date     |                                                |

`proposed` events live here until Sofia approves; on approval they're written to Google Calendar and flipped to `confirmed`.

### `documents`

RAG source material — her rate cards and old contracts, chunked + embedded.

| Field      | Type     | Notes                                          |
| ---------- | -------- | ---------------------------------------------- |
| _id        | ObjectId |                                                |
| doc_type   | string   | "rate_card" \| "contract"                      |
| source     | string   | Original filename                              |
| chunk      | string   | Text chunk                                     |
| embedding  | number[] | Vector — indexed by Atlas Vector Search        |
| created_at | Date     |                                                |

### `contracts`

Drafted contracts.

| Field       | Type     | Notes                                  |
| ----------- | -------- | -------------------------------------- |
| _id         | ObjectId |                                        |
| brand       | string   |                                        |
| deal_summary| string   | What the deal is                       |
| terms       | ContractTerms | Structured, per-field-groundable terms — see below |
| pdf_path    | string \| null | GridFS file id (bucket `contract_pdfs`), or `null` when no PDF matches the current terms (a new draft has none; a terms edit clears it — feature 28) |
| sources     | string[] | `documents.source` filenames that grounded the *original* draft — not a claim about hand-edited fields |
| edited_fields | string[] | Top-level `ContractTerms` keys she has hand-edited since the draft (feature 28). Server-computed by diffing, never trusted from the client. An edited field is no longer grounded; absent/empty on a never-edited or pre-feature-28 contract |
| version     | number   | Optimistic-concurrency counter. A terms save and a PDF generation write only if it still matches what they read, then increment it; the loser gets a 409 and discards any file it uploaded. Absent on older contracts, which counts as 0. Status changes don't touch it |
| status      | string   | "draft" \| "sent"                      |
| created_at  | Date     |                                        |

Index: compound `{ brand: 1, status: 1 }` (non-unique) — supports per-brand draft lookups.

`ContractTerms` (feature 20): `{ deliverables: { name: string; rate: string | null }[]; totalFee: string | null; paymentTerms: string | null; usageRights: string | null; exclusivity: string | null; timeline: string | null; revisions: string | null }`. Every field is `null` when retrieval didn't cover it — the "never invent a rate or term" rule enforced per-field, not just at the whole-draft level. Any non-null value is copied verbatim from a retrieved `documents` chunk, never paraphrased or recalculated.

### `briefings`

Morning briefing log.

| Field        | Type     | Notes                          |
| ------------ | -------- | ------------------------------ |
| _id          | ObjectId |                                |
| sent_at      | Date     |                                |
| content      | string   | The briefing text sent         |
| her_reply    | string   | Her plan-for-the-day reply     |

### `agent_runs` / `agent_logs`

Same purpose as in the job-getter project — track each agent invocation and log steps for debugging. Scope every query that touches user-specific data, even though this is single-user, so the pattern stays consistent if multi-user is ever added.

---

## File Storage — Contract PDFs

Contract PDFs are stored in **MongoDB GridFS** (everything in MongoDB, per project decision). `contracts.pdf_path` holds the GridFS file id, or `null` when no PDF matches the current terms. Since feature 28 the PDF is presentation, not data: the structured `terms` are the source of truth, drafting no longer renders a PDF, and one is rendered only by the explicit "Save as PDF" action (`POST /api/contracts/:id/pdf`). Editing terms invalidates it (nulls `pdf_path`, deletes the GridFS file). The dashboard and WhatsApp both fetch the PDF through `GET /api/contracts/:id/pdf`, which 404s when none exists. Both writes carry the `version` the editor opened on, so an out-of-date editor gets a 409 even when nothing overlapped in time. A superseded file is deleted only after the write that replaced it has won the `version` check, and an upload whose attach loses or errors is removed (kept, and logged, only if the contract can't be confirmed detached from it). The one accepted orphan is a failed delete of an old file, which is logged with its id.

**Request errors (every route):** parse params and body with `parseRequest` (`lib/validation.ts`) and answer through `sendRouteError` (`lib/routeErrors.ts`): bad input or id → 400, version conflict → 409, anything else → 500. A bare `ZodError` is deliberately a 500, because agents zod-parse LLM output too. Failures before a route runs (malformed JSON, oversized body) go to `middleware/errorHandler.ts`, so no response is ever Express's HTML error page.

---

## RAG Pattern (Contracts)

```
Ingest (one-time + on new upload):
  rate cards + old contracts
        ↓
  chunk into ~500-token pieces
        ↓
  embed each chunk
        ↓
  store { chunk, embedding, doc_type } in `documents`

Retrieve (per contract request):
  build query from brand + deal details
        ↓
  embed query
        ↓
  MongoDB Atlas $vectorSearch top-k chunks
        ↓
  pass retrieved chunks to the LLM as the ONLY source of rates/terms
```

**Note:** This project requires an Atlas-tier MongoDB cluster, since `$vectorSearch` is an Atlas-only feature — the configured `MONGODB_URI` points at such a cluster.

---

## Authentication

This is a single-user personal assistant. The web dashboard is protected by a single shared password (feature 26), not per-user accounts. The WhatsApp webhook is protected by Meta's signature verification — every inbound webhook call must pass signature check before processing. No multi-user auth, no OAuth provider login for end users.

**Dashboard login (feature 26):** `POST /api/auth/login` compares the submitted password against `DASHBOARD_PASSWORD` (HMAC-then-`timingSafeEqual`, never a raw compare) and, on match, sets an httpOnly, `sameSite: lax`, `secure`-in-production cookie holding a self-verifying token — `base64url(payload).hmacSignature`, signed with `SESSION_SECRET` via Node's built-in `crypto`. No session store, no DB collection; the cookie itself is the session, valid 7 days. `requireAuth` (`server/middleware/requireAuth.ts`) is mounted on `/api` for every route except `/api/auth/*` (login/logout/status must be reachable before authentication) and `/api/whatsapp` (once built — keeps its own separate Meta signature check). An unauthenticated request gets `401` in the standard `{ success: false, error }` wrapper. `POST /api/auth/login` is throttled in-memory per IP (5 failed attempts / 15 minutes) — not persisted, resets on restart. The client (`App.tsx`) checks `GET /api/auth/status` before rendering the router; unauthenticated renders `LoginPage` instead of the sidebar shell. `GET /api/contracts/:id/pdf` rides under the same gate automatically, since it's mounted under `/api`.

The third-party connections (Instagram, WhatsApp, Google Calendar, YouTube) authenticate **server-side** using tokens the client provides. Those tokens live in env vars, never in the database, never in the frontend. `DASHBOARD_PASSWORD` and `SESSION_SECRET` are the same trust tier — env only, part of the eager/core schema since they now gate the whole app.

---

## Invariants

Rules the AI agent must never violate:

- Routes contain no agent reasoning. Agents contain no HTTP handling.
- `server/agents/` never imports from `server/routes/` or `client/`.
- All LLM calls go through `lib/llm.ts` — never import a provider SDK (Gemini's, or later Anthropic's/OpenAI's) directly in agent files.
- The WhatsApp webhook always verifies Meta's signature before processing a message.
- The DMs agent **never sends** a reply. It only drafts. Sending requires a separate, explicitly user-approved action.
- The calendar agent **never writes** an event directly. `calendar_add` produces a `proposed` event; only an explicit approval writes to Google Calendar.
- The morning briefing is the only autonomous outbound action. No other agent messages Sofia unprompted.
- The contracts agent grounds every rate and term in retrieved `documents` chunks. It never invents a number or clause. If retrieval returns nothing relevant, it says so rather than guessing.
- TikTok service always returns an empty array until real API access — never fake TikTok data.
- Every Stagehand-style external call and every API call is wrapped in try/catch and logged to `agent_logs`; one failure never crashes a run.
- The intent set is fixed: `trends | content | calendar_read | calendar_add | dms | contract | smalltalk`. Never add an intent without updating this file and the orchestrator prompt.
- Tokens for third-party services come from env vars only — never stored in MongoDB, never sent to the frontend.
- All MongoDB writes go through typed accessors in `db/collections.ts` — never raw collection access scattered across files.
