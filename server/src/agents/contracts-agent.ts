import { ObjectId } from "mongodb";
import type { Filter, WithId } from "mongodb";
import { z } from "zod";
import { collections } from "@/db/collections";
import { deletePdf, downloadPdf, uploadPdf } from "@/db/gridfs";
import { llm } from "@/lib/llm";
import { logger } from "@/lib/logger";
import { extractJson } from "@/lib/utils";
import { retrieveContext } from "@/rag/retrieve";
import { renderContractPdf } from "@/services/pdf";
import type { AgentState } from "@/agents/state";
import type { ContractDoc, ContractStatus, ContractTermKey, ContractTerms } from "@/types";

const RETRIEVAL_K = 6;

// --- Deal extraction (chat path only — POST /api/contracts/draft skips this,
// same relationship calendar-agent.ts's proposeEvent has to confirmProposedEvent) ---

const DEAL_EXTRACTION_PROMPT = `You extract contract-drafting details from a message asking to draft, review, or send a contract, for a makeup/beauty content creator's assistant.

Extract:
- brand: the brand or company name the contract is with
- dealSummary: a short description of the deal in her own words (deliverables, campaign name, or any specifics she mentioned) — do NOT invent deliverables, numbers, or terms she didn't mention; if she only names the brand with no other detail, a generic phrase like "collaboration" is fine

If you cannot confidently determine the brand name, respond with null for brand.

Respond with ONLY a JSON object, no markdown, no explanation, in this exact shape:
{"brand": "..." or null, "dealSummary": "..." or null}`;

const dealExtractionSchema = z.object({
  brand: z.string().nullable(),
  dealSummary: z.string().nullable(),
});

type DealExtraction = z.infer<typeof dealExtractionSchema>;

async function extractDealDetails(message: string): Promise<DealExtraction> {
  const result = await llm.invoke([
    { role: "system", content: DEAL_EXTRACTION_PROMPT },
    { role: "user", content: message },
  ]);
  const raw = typeof result.content === "string" ? result.content : String(result.content);
  return dealExtractionSchema.parse(JSON.parse(extractJson(raw)));
}

const CLARIFICATION_MESSAGE =
  "I couldn't tell which brand this contract is for — try again naming the brand and what the deal includes.";

// --- Drafting (grounded-only) ---

const DRAFT_SYSTEM_PROMPT = `You are Sofia's contracts drafting assistant for her makeup/beauty influencer business.

You are given the brand, a description of the deal, and reference material retrieved from her own rate card and past contracts. This reference material is the ONLY source of truth for rates and terms — you must NEVER invent, guess, average, or estimate a number, rate, or clause that isn't stated in it.

Some reference chunks are her general rate card (applies to any brand). Others are a PAST CONTRACT WITH A SPECIFIC BRAND (look for a "Brand:" line) — only use a past contract's figures if its brand matches the brand given for THIS deal. If a reference chunk is a past contract for a different brand, ignore its figures entirely, even if nothing else covers that field.

For each field below, find the matching rate/term in the reference material and use it VERBATIM (the same wording and figures, not paraphrased or recalculated). If the reference material does not cover a field, respond with null for that field.

Fields:
- deliverables: an array of {"name": ..., "rate": ... or null} — one entry per deliverable mentioned in the deal description, with "rate" being the matching per-deliverable rate from the reference material, or null if no matching rate is stated
- totalFee: the overall contract fee, ONLY if a total figure is explicitly stated in the reference material — otherwise null
- paymentTerms: the payment schedule (deposit / net terms), or null
- usageRights: usage rights terms, or null
- exclusivity: exclusivity terms, or null
- timeline: delivery/posting timeline, or null
- revisions: revision terms, or null

Respond with ONLY a JSON object, no markdown, no explanation, in this exact shape:
{"deliverables": [{"name": "...", "rate": "..." or null}], "totalFee": "..." or null, "paymentTerms": "..." or null, "usageRights": "..." or null, "exclusivity": "..." or null, "timeline": "..." or null, "revisions": "..." or null}`;

// Mirrors the ContractTerms type in types/index.ts — same convention as
// calendar-agent.ts's eventExtractionSchema/EventExtraction pair.
const contractTermsSchema = z.object({
  deliverables: z.array(z.object({ name: z.string(), rate: z.string().nullable() })),
  totalFee: z.string().nullable(),
  paymentTerms: z.string().nullable(),
  usageRights: z.string().nullable(),
  exclusivity: z.string().nullable(),
  timeline: z.string().nullable(),
  revisions: z.string().nullable(),
});

function buildDraftPrompt(brand: string, dealSummary: string, chunks: string[]): string {
  const reference = chunks.map((chunk, index) => `--- Reference ${index + 1} ---\n${chunk}`).join("\n\n");
  return `Brand: ${brand}\nDeal description: ${dealSummary}\n\nReference material:\n${reference}`;
}

async function draftTerms(brand: string, dealSummary: string, chunks: string[]): Promise<ContractTerms> {
  const result = await llm.invoke([
    { role: "system", content: DRAFT_SYSTEM_PROMPT },
    { role: "user", content: buildDraftPrompt(brand, dealSummary, chunks) },
  ]);
  const raw = typeof result.content === "string" ? result.content : String(result.content);
  return contractTermsSchema.parse(JSON.parse(extractJson(raw)));
}

// --- Draft, store, and read back ---

export type DraftContractResult =
  | { status: "ok"; contract: ContractDoc }
  | { status: "empty" }
  | { status: "index_missing" };

// Shared by the chat node (after extraction) and POST /api/contracts/draft
// (structured body, no extraction) — same split as calendar-agent.ts's
// proposeEvent vs. confirmProposedEvent being independently callable.
export async function draftContract(brand: string, dealSummary: string): Promise<DraftContractResult> {
  const retrieval = await retrieveContext(`${brand} ${dealSummary}`, RETRIEVAL_K);
  if (retrieval.status !== "ok") {
    return retrieval;
  }

  // Normalized on the way in, so stored terms have one shape from the start.
  const terms = normalizeTerms(await draftTerms(brand, dealSummary, retrieval.chunks));

  // No PDF yet on purpose (feature 28): the terms are the source of truth and
  // she may edit them before committing to a PDF via generateContractPdf.
  const now = new Date();
  const doc: ContractDoc = {
    brand,
    deal_summary: dealSummary,
    terms,
    pdf_path: null,
    sources: retrieval.sources,
    edited_fields: [],
    version: 0,
    status: "draft",
    created_at: now,
  };

  const inserted = await collections.contracts().insertOne(doc);
  return { status: "ok", contract: { ...doc, _id: inserted.insertedId } };
}

export async function getStoredContracts(): Promise<ContractDoc[]> {
  return collections.contracts().find({}).sort({ created_at: -1 }).toArray();
}

// null covers both "no such contract" and "no current PDF" — a stale PDF is
// never served because editing terms clears pdf_path (see updateContractTerms).
export async function getContractPdf(contractId: string): Promise<{ buffer: Buffer; filename: string } | null> {
  const contract = await collections.contracts().findOne({ _id: new ObjectId(contractId) });
  if (!contract?.pdf_path) return null;
  const buffer = await downloadPdf(contract.pdf_path);
  return { buffer, filename: `${contract.brand}-contract.pdf` };
}

// --- Manual terms edit + on-demand PDF (feature 28) ---

// Exported so routes/contracts.ts validates a manual edit against the exact
// shape the draft LLM output is held to — one schema, not a second that can
// drift (the generation-vs-save mismatch feature 27 already hit once).
export { contractTermsSchema };

function emptyToNull(value: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

// A cleared form field arrives as "" — stored as null so "not on file" stays
// one representation. Blank deliverable rows are dropped.
function normalizeTerms(terms: ContractTerms): ContractTerms {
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

const TERM_KEYS: ContractTermKey[] = [
  "deliverables",
  "totalFee",
  "paymentTerms",
  "usageRights",
  "exclusivity",
  "timeline",
  "revisions",
];

function changedTermKeys(before: ContractTerms, after: ContractTerms): ContractTermKey[] {
  return TERM_KEYS.filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
}

// A failed delete leaves an orphaned file behind. It never fails the request;
// the id is logged so it can be removed later (periodic GridFS cleanup is a
// deferred follow-up, see progress-tracker.md).
async function deletePdfQuietly(fileId: string): Promise<void> {
  await deletePdf(fileId).catch((error: unknown) => {
    logger.error("agents/contracts-agent", `Orphaned contract PDF — GridFS delete failed for file ${fileId}`, error);
  });
}

// Thrown when the contract is no longer at the version the caller was working
// from. Nothing was stored; routes map it to 409.
export class ContractConflictError extends Error {
  constructor() {
    super("This was changed elsewhere — reopen to see the latest version");
    this.name = "ContractConflictError";
  }
}

// A contract with no `version` field is at version 0.
function versionOf(contract: ContractDoc): number {
  return contract.version ?? 0;
}

// Matches the contract only while its version is still the one that was read.
// A missing field counts as version 0, so contracts stored before `version`
// existed need no migration ($inc creates it at 1 on their first write).
function versionFilter(contract: WithId<ContractDoc>): Filter<ContractDoc> {
  const version = versionOf(contract);
  if (version !== 0) return { _id: contract._id, version };
  return { _id: contract._id, $or: [{ version: 0 }, { version: { $exists: false } }] };
}

// Terms only — never renders a PDF. A save that changes nothing leaves the
// stored PDF alone; one that changes anything invalidates it, so a PDF that
// doesn't match the current terms can never be downloaded. edited_fields is
// diffed here server-side (never trusted from the client) and is a running
// union: an edited field stays marked as no longer grounded in `sources`.
// `expectedVersion` is what the editor was opened on: if the contract has moved
// on, the save is refused even when nothing overlapped in time, so an
// out-of-date form can't replace newer terms. The write itself is filtered on
// that same version, which covers requests that do overlap.
export async function updateContractTerms(
  id: string,
  incoming: ContractTerms,
  expectedVersion: number
): Promise<ContractDoc | null> {
  const existing = await collections.contracts().findOne({ _id: new ObjectId(id) });
  if (!existing) return null;
  if (versionOf(existing) !== expectedVersion) throw new ContractConflictError();

  const terms = normalizeTerms(incoming);
  // Both sides normalized: stray whitespace or key order in an older stored
  // document must not count as her having edited a field.
  const changed = changedTermKeys(normalizeTerms(existing.terms), terms);
  if (changed.length === 0) return existing;

  const editedFields = [...new Set([...(existing.edited_fields ?? []), ...changed])];
  const updated = await collections
    .contracts()
    .findOneAndUpdate(
      versionFilter(existing),
      { $set: { terms, edited_fields: editedFields, pdf_path: null }, $inc: { version: 1 } },
      { returnDocument: "after" }
    );

  if (!updated) throw new ContractConflictError();
  // Only after winning: `existing.pdf_path` is exactly the file this write
  // replaced, because no other versioned write happened in between.
  if (existing.pdf_path) {
    await deletePdfQuietly(existing.pdf_path);
  }
  return updated;
}

// An errored write may still have been applied (the reply got lost), so the
// contract is detached from the file BEFORE it is deleted; otherwise it could
// be left pointing at nothing. If even the detach fails, the file is kept and
// logged: an orphan is harmless, a dangling pdf_path is not.
async function discardUpload(contractId: ObjectId, pdfFileId: string): Promise<void> {
  try {
    await collections
      .contracts()
      .updateOne({ _id: contractId, pdf_path: pdfFileId }, { $set: { pdf_path: null }, $inc: { version: 1 } });
  } catch (error) {
    logger.error(
      "agents/contracts-agent",
      `Possible orphaned contract PDF — couldn't confirm file ${pdfFileId} is unreferenced, so it was kept`,
      error
    );
    return;
  }
  await deletePdfQuietly(pdfFileId);
}

// Points the contract at a freshly uploaded file. Any failure from here on
// removes that upload, whether the write lost the version check or errored.
async function attachPdf(contract: WithId<ContractDoc>, pdfFileId: string): Promise<ContractDoc> {
  try {
    const updated = await collections
      .contracts()
      .findOneAndUpdate(
        versionFilter(contract),
        { $set: { pdf_path: pdfFileId }, $inc: { version: 1 } },
        { returnDocument: "after" }
      );
    if (!updated) throw new ContractConflictError();
    return updated;
  } catch (error) {
    await discardUpload(contract._id, pdfFileId);
    throw error;
  }
}

// Renders from the STORED terms (not form state), so the PDF is always exactly
// what is saved. If anything else wrote to the contract since it was read (a
// terms edit, or another PDF request), this one loses and discards its upload.
export async function generateContractPdf(id: string, expectedVersion: number): Promise<ContractDoc | null> {
  const contract = await collections.contracts().findOne({ _id: new ObjectId(id) });
  if (!contract) return null;
  if (versionOf(contract) !== expectedVersion) throw new ContractConflictError();

  const pdfBuffer = await renderContractPdf({
    brand: contract.brand,
    dealSummary: contract.deal_summary,
    terms: contract.terms,
  });
  const pdfFileId = await uploadPdf(`${contract.brand}-${Date.now()}.pdf`, pdfBuffer);

  const updated = await attachPdf(contract, pdfFileId);
  if (contract.pdf_path) {
    await deletePdfQuietly(contract.pdf_path);
  }
  return updated;
}

// Reversible on purpose (draft <-> sent) — same feature-23 /architect
// decision as content-agent.ts's setScriptStatus, diverging from
// build-plan.md's original one-way spec for the same undo-without-Mongo-
// surgery reason.
export async function setContractStatus(id: string, status: ContractStatus): Promise<ContractDoc | null> {
  const updated = await collections
    .contracts()
    .findOneAndUpdate({ _id: new ObjectId(id) }, { $set: { status } }, { returnDocument: "after" });
  return updated ?? null;
}

// --- Chat node ---

export async function contractsAgent(state: AgentState): Promise<Partial<AgentState>> {
  try {
    const extraction = await extractDealDetails(state.input);
    if (!extraction.brand || !extraction.dealSummary) {
      return { response: CLARIFICATION_MESSAGE };
    }

    const result = await draftContract(extraction.brand, extraction.dealSummary);

    if (result.status === "index_missing") {
      logger.error("agents/contracts-agent", "Vector search index missing during contract draft");
      return {
        response:
          "I can't reach your rate card right now — the document index may be missing. Ask your developer to run `db:setup-search-index`.",
      };
    }

    if (result.status === "empty") {
      return {
        response: `I don't have any rate card or past contract info on file for ${extraction.brand} yet, so there's nothing to ground a draft in.`,
      };
    }

    return {
      response: `Drafted a contract for ${extraction.brand} — grounded in your rate card and past deals. Open it from the Contracts tab to review and edit the terms, then save it as a PDF when it's ready to download.`,
    };
  } catch (error) {
    logger.error("agents/contracts-agent", "Failed to draft contract", error);
    return { response: "Couldn't draft that contract right now — try again in a moment." };
  }
}
