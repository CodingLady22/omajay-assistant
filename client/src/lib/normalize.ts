import type { ContractTerms, ScriptDraft } from "@/lib/types";

// The one canonical form of an editable item: strings trimmed, blank optional
// values collapsed, blank list rows dropped, keys always in the same order.
// Edit modals run BOTH the opening snapshot and the live form through these
// before comparing, so only a real edit can make them differ — and what gets
// saved is that same canonical form.

function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

function trimmedNonEmpty(values: string[]): string[] {
  return values.map((value) => value.trim()).filter((value) => value !== "");
}

// Mirrors the server's normalizeTerms (contracts-agent.ts); the server stays
// the authority on what gets stored.
export function normalizeTerms(terms: ContractTerms): ContractTerms {
  return {
    deliverables: terms.deliverables
      .map((deliverable) => ({ name: deliverable.name.trim(), rate: emptyToNull(deliverable.rate) }))
      .filter((deliverable) => deliverable.name !== ""),
    totalFee: emptyToNull(terms.totalFee),
    paymentTerms: emptyToNull(terms.paymentTerms),
    usageRights: emptyToNull(terms.usageRights),
    exclusivity: emptyToNull(terms.exclusivity),
    timeline: emptyToNull(terms.timeline),
    revisions: emptyToNull(terms.revisions),
  };
}

// Also accepts a whole Script: only the draft fields are picked. Hashtags stay
// an array end to end — a tag is never re-split on spaces or commas.
export function normalizeScriptDraft(draft: ScriptDraft): ScriptDraft {
  const title = draft.title.trim();
  const hashtags = trimmedNonEmpty(draft.hashtags);
  if (draft.kind === "reel") {
    return {
      kind: "reel",
      title,
      hook: draft.hook.trim(),
      body: draft.body.trim(),
      cta: draft.cta.trim(),
      hashtags,
    };
  }
  return { kind: "caption", title, variants: trimmedNonEmpty(draft.variants), hashtags };
}

// Only meaningful on two normalized values (stable key order).
export function isSameNormalized<T extends ContractTerms | ScriptDraft>(a: T, b: T): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
