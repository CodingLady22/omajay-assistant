// GET /api/auth/status, and the response of a successful login/logout.
export type AuthStatus = {
  authenticated: boolean;
};

export type TrendPlatform = "instagram" | "youtube" | "tiktok";

// Mirrors server/src/types/index.ts's `Trend` (the `trends` collection schema)
// as it arrives over JSON — _id is a string, scanned_at is an ISO string.
export type Trend = {
  _id?: string;
  platform: TrendPlatform;
  external_id: string;
  title: string;
  url: string;
  thumbnail?: string;
  metric: string;
  metric_value: number;
  relevance: number;
  summary: string;
  scanned_at: string;
};

export type ScriptStatus = "draft" | "posted";

type ScriptCommon = {
  _id?: string;
  title: string;
  trend_id?: string;
  hashtags: string[];
  // Sent back with a save so an out-of-date editor is refused. Absent == 0.
  version?: number;
  status: ScriptStatus;
  created_at: string;
};

export type ReelScript = ScriptCommon & {
  kind: "reel";
  hook: string;
  body: string;
  cta: string;
};

export type CaptionScript = ScriptCommon & {
  kind: "caption";
  variants: string[];
};

export type CarouselScript = ScriptCommon & {
  kind: "carousel";
  // Carried for schema fidelity, mirroring server/src/types/index.ts — content-agent
  // doesn't generate this kind yet, ScriptCard renders a placeholder for it.
  text: string;
};

// Mirrors server/src/types/index.ts's `ScriptDoc` (the `scripts` collection schema)
// as it arrives over JSON — same discriminated-union shape, _id/created_at as strings.
export type Script = ReelScript | CaptionScript | CarouselScript;

// Mirrors server/src/types/index.ts's `ScriptDraft` — the editable subset of a
// reel/caption script, no `_id`/`status`/`created_at`. This is the working copy
// shape sent to and returned from the revise/save routes (see ChatPanel.tsx's
// script-editing mode). carousel is excluded — nothing generates that kind yet.
export type ReelScriptDraft = { kind: "reel" } & Pick<ReelScript, "title" | "hook" | "body" | "cta" | "hashtags">;
export type CaptionScriptDraft = { kind: "caption" } & Pick<CaptionScript, "title" | "variants" | "hashtags">;
export type ScriptDraft = ReelScriptDraft | CaptionScriptDraft;

export type EventColor = "pink" | "coral" | "success" | "info";

// Mirrors server/src/types/index.ts's `CalendarEventView` (GET /api/calendar's
// response shape) — read-only, not the `events` collection schema itself.
// `color` is always "pink" for real events (no per-event category signal
// exists in Google Calendar data yet) — see progress-tracker.md, feature 13.
export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  location: string;
  color: EventColor;
  status: "confirmed" | "proposed";
};

export type ContractStatus = "draft" | "sent";

export type ContractDeliverable = {
  name: string;
  rate: string | null;
};

// Every field null when retrieval didn't cover it — mirrors
// server/src/types/index.ts's ContractTerms exactly (the hard "never invent
// a rate or term" rule, enforced per-field).
export type ContractTerms = {
  deliverables: ContractDeliverable[];
  totalFee: string | null;
  paymentTerms: string | null;
  usageRights: string | null;
  exclusivity: string | null;
  timeline: string | null;
  revisions: string | null;
};

export type ContractTermKey = keyof ContractTerms;

// Mirrors server/src/types/index.ts's `ContractDoc` (the `contracts`
// collection schema) as it arrives over JSON — _id/created_at as strings.
export type Contract = {
  _id?: string;
  brand: string;
  deal_summary: string;
  terms: ContractTerms;
  // null = no PDF matches the current terms (fresh draft, or terms edited since
  // the last render) — mirrors server/src/types/index.ts, feature 28.
  pdf_path: string | null;
  // The original draft's grounding — says nothing about fields in edited_fields.
  sources: string[];
  edited_fields?: ContractTermKey[];
  // Sent back with a save so an out-of-date editor is refused. Absent == 0.
  version?: number;
  status: ContractStatus;
  created_at: string;
};

// Mirrors server/src/types/index.ts's BriefingReminders — which content
// categories the one daily morning briefing includes.
export type BriefingReminders = {
  events: boolean;
  scripts: boolean;
  contracts: boolean;
  dms: boolean;
};

export type ConnectionStatus = {
  whatsapp: boolean;
  instagram: boolean;
  youtube: boolean;
  googleCalendar: boolean;
};

// Mirrors GET/POST /api/settings's response shape (routes/settings.ts).
export type Settings = {
  briefingTime: string;
  timezone: string;
  reminders: BriefingReminders;
  connections: ConnectionStatus;
};

export type DocType = "rate_card" | "contract";

// Mirrors server/src/rag/ingest.ts's `listDocuments()` return shape — one
// row per distinct `source` (a document is a group of chunks, not a row of
// its own), uploaded_at as a string.
export type DocumentSummary = {
  source: string;
  doc_type: DocType;
  chunk_count: number;
  uploaded_at: string;
};
