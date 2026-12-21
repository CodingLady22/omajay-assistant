import { ObjectId } from "mongodb";
import { z } from "zod";
import { DEFAULT_TOPIC } from "@/agents/trends-agent";
import { collections } from "@/db/collections";
import { getProfile } from "@/db/profile";
import { assertVersion, versionFilter, VersionConflictError } from "@/db/versioning";
import { llm } from "@/lib/llm";
import { logger } from "@/lib/logger";
import { extractJson } from "@/lib/utils";
import type { AgentState } from "@/agents/state";
import type { CaptionScriptDoc, Profile, ReelScriptDoc, ScriptDoc, ScriptDraft, ScriptStatus } from "@/types";

const SCRIPT_TEMPERATURE = 0.7;

const kindSchema = z.enum(["reel", "caption"]);
type ScriptKind = z.infer<typeof kindSchema>;

const KIND_CLASSIFICATION_PROMPT = `You decide what kind of content a makeup/beauty content creator's assistant should write for her request.
Respond with exactly one word:
reel - she wants a Reel/video script, a hook, or a video idea
caption - she wants a caption, post copy, or text for a specific post/brand deal
If it's ambiguous, respond with reel.
Respond with only the single matching word - no punctuation, no explanation.`;

async function classifyKind(message: string): Promise<ScriptKind> {
  try {
    const result = await llm.invoke([
      { role: "system", content: KIND_CLASSIFICATION_PROMPT },
      { role: "user", content: message },
    ]);
    const raw = typeof result.content === "string" ? result.content : String(result.content);
    const parsed = kindSchema.safeParse(raw.trim().toLowerCase());
    return parsed.success ? parsed.data : "reel";
  } catch (error) {
    logger.error("agents/content-agent", "Kind classification failed, defaulting to reel", error);
    return "reel";
  }
}

// Gemini sometimes returns the reel body as a list of shots/steps rather than
// one string. A list of strings means the same thing, so join it; any other
// shape is left alone for validation to reject.
function joinIfStringList(value: unknown): unknown {
  return Array.isArray(value) && value.every((item) => typeof item === "string") ? value.join("\n") : value;
}

// .min(1) on every text field matches routes/scripts.ts's reelDraftSchema
// exactly — reviseScript() reuses this schema, so an empty field (e.g. she
// says "remove the CTA") is rejected here, on this turn, rather than being
// accepted into the working copy and only failing two turns later when the
// stricter request-body schema refuses it on the next revise/save call.
const reelGenerationSchema = z.object({
  title: z.string().min(1),
  hook: z.string().min(1),
  body: z.preprocess(joinIfStringList, z.string().min(1)),
  cta: z.string().min(1),
  hashtags: z.array(z.string()),
});

// The prompt asks for 3 variations — .min(2) is a safe floor, not the exact
// target: reject a degenerate single-variant response (not really "variations"
// plural) without failing the whole generation over the model returning 2
// instead of 3. `title.min(1)` mirrors routes/scripts.ts's captionDraftSchema
// for the same reason as reelGenerationSchema above.
const captionGenerationSchema = z.object({
  title: z.string().min(1),
  variants: z.array(z.string()).min(2),
  hashtags: z.array(z.string()),
});

function buildGenerationPrompt(kind: ScriptKind, message: string, profile: Profile | null): string {
  const niche = profile?.niche ?? DEFAULT_TOPIC;
  const voice = profile?.style_notes ? ` Her voice/style: ${profile.style_notes}.` : "";

  if (kind === "reel") {
    return `You write short-form video scripts for a ${niche} content creator.${voice}
Her request: "${message}"

Write a Reel script with a punchy hook (0-3s), a short body describing the shots/steps, and a call to action. Also suggest a short title for this script and 5-8 relevant hashtags (no # symbol).

Respond with ONLY a JSON object, no markdown, no explanation, in this exact shape:
{"title": "...", "hook": "...", "body": "...", "cta": "...", "hashtags": ["...", "..."]}`;
  }

  return `You write Instagram captions for a ${niche} content creator.${voice}
Her request: "${message}"

Write 3 caption variations for this post. Also suggest a short title describing what the caption is for and 5-8 relevant hashtags (no # symbol).

Respond with ONLY a JSON object, no markdown, no explanation, in this exact shape:
{"title": "...", "variants": ["...", "...", "..."], "hashtags": ["...", "..."]}`;
}

type GeneratedReel = Pick<ReelScriptDoc, "title" | "hook" | "body" | "cta" | "hashtags">;
type GeneratedCaption = Pick<CaptionScriptDoc, "title" | "variants" | "hashtags">;

async function generateReel(message: string, profile: Profile | null): Promise<GeneratedReel> {
  const prompt = buildGenerationPrompt("reel", message, profile);
  const result = await llm.invoke([{ role: "user", content: prompt }], { temperature: SCRIPT_TEMPERATURE });
  const raw = typeof result.content === "string" ? result.content : String(result.content);
  return reelGenerationSchema.parse(JSON.parse(extractJson(raw)));
}

async function generateCaption(message: string, profile: Profile | null): Promise<GeneratedCaption> {
  const prompt = buildGenerationPrompt("caption", message, profile);
  const result = await llm.invoke([{ role: "user", content: prompt }], { temperature: SCRIPT_TEMPERATURE });
  const raw = typeof result.content === "string" ? result.content : String(result.content);
  return captionGenerationSchema.parse(JSON.parse(extractJson(raw)));
}

function buildRevisePrompt(draft: ScriptDraft, instruction: string, profile: Profile | null): string {
  const niche = profile?.niche ?? DEFAULT_TOPIC;
  const voice = profile?.style_notes ? ` Her voice/style: ${profile.style_notes}.` : "";

  if (draft.kind === "reel") {
    return `You are revising an existing Reel script for a ${niche} content creator.${voice}
Current script:
Title: ${draft.title}
Hook (0-3s): ${draft.hook}
Body: ${draft.body}
CTA: ${draft.cta}
Hashtags: ${draft.hashtags.join(", ")}

Her instruction: "${instruction}"

Apply her instruction and return the FULL revised script, not just the changed part. Keep everything else as close to the original as her instruction allows.

Respond with ONLY a JSON object, no markdown, no explanation, in this exact shape:
{"title": "...", "hook": "...", "body": "...", "cta": "...", "hashtags": ["...", "..."]}`;
  }

  return `You are revising an existing set of Instagram caption variations for a ${niche} content creator.${voice}
Current captions:
Title: ${draft.title}
${draft.variants.map((variant, index) => `Option ${index + 1}: ${variant}`).join("\n")}
Hashtags: ${draft.hashtags.join(", ")}

Her instruction: "${instruction}"

Apply her instruction to every variation and return the FULL revised set — the same number of variants, not just the changed part.

Respond with ONLY a JSON object, no markdown, no explanation, in this exact shape:
{"title": "...", "variants": ["...", "...", "..."], "hashtags": ["...", "..."]}`;
}

// Bypasses the orchestrator/graph entirely — the client already knows it's
// mid-edit-session for a specific script (see ChatPanel.tsx), so there's
// nothing to classify. No AgentState involvement, no new intent. The route
// (routes/scripts.ts) wraps this in its own try/catch, same as
// generateReel/generateCaption rely on contentAgent()'s catch.
export async function reviseScript(draft: ScriptDraft, instruction: string): Promise<ScriptDraft> {
  const profile = await getProfile();
  const prompt = buildRevisePrompt(draft, instruction, profile);
  try {
    return await requestRevision(draft.kind, prompt);
  } catch (error) {
    // Retry once, and only for a reply that is still unusable after
    // normalizing (not valid JSON, or the wrong shape). A failed call to the
    // model itself isn't retried here.
    if (!(error instanceof z.ZodError || error instanceof SyntaxError)) throw error;
    logger.warn("agents/content-agent", "Unusable revision reply — retrying once", error);
    return requestRevision(draft.kind, prompt);
  }
}

async function requestRevision(kind: ScriptDraft["kind"], prompt: string): Promise<ScriptDraft> {
  const result = await llm.invoke([{ role: "user", content: prompt }], { temperature: SCRIPT_TEMPERATURE });
  const raw = typeof result.content === "string" ? result.content : String(result.content);
  const parsed: unknown = JSON.parse(extractJson(raw));

  if (kind === "reel") {
    return { kind: "reel", ...reelGenerationSchema.parse(parsed) };
  }
  return { kind: "caption", ...captionGenerationSchema.parse(parsed) };
}

function buildConfirmation(kind: ScriptKind, title: string): string {
  const label = kind === "reel" ? "Reel script" : "caption";
  return `Here's your ${label}: "${title}" — saved to your scripts library. ✨`;
}

// Kept behind this one function (mirroring getStoredTrends() in trends-agent.ts)
// so both routes/scripts.ts and any future caller (e.g. a briefing agent) read
// scripts through one place instead of scattering raw collections.scripts() reads.
export async function getStoredScripts(): Promise<ScriptDoc[]> {
  return collections.scripts().find({}).sort({ created_at: -1 }).toArray();
}

// Reversible on purpose (draft <-> posted) — an explicit developer decision
// during feature 23's /architect, diverging from build-plan.md's original
// one-way spec: a mis-click otherwise needs manual Mongo surgery to undo.
export async function setScriptStatus(id: string, status: ScriptStatus): Promise<ScriptDoc | null> {
  const updated = await collections
    .scripts()
    .findOneAndUpdate({ _id: new ObjectId(id) }, { $set: { status } }, { returnDocument: "after" });
  return updated ?? null;
}

// Commits an edit session's final working copy — called only from the Save
// button (PUT /api/scripts/:id), never inferred from chat text, mirroring the
// calendar's propose-then-confirm split (the revise loop never has commit
// authority on its own). Updates the original document in place; `kind` isn't
// part of the $set, so the stored doc's kind can never drift even if a stale
// draft were somehow submitted. `expectedVersion` is the one the editor (modal
// or chat session) opened on: if the script has moved on, the save is refused,
// so an out-of-date copy can't replace a newer one. Marking posted/draft
// doesn't bump the version — it doesn't touch what an editor holds.
export async function updateScript(id: string, draft: ScriptDraft, expectedVersion: number): Promise<ScriptDoc | null> {
  const existing = await collections.scripts().findOne({ _id: new ObjectId(id) });
  if (!existing) return null;
  assertVersion(existing, expectedVersion);

  const fields =
    draft.kind === "reel"
      ? { title: draft.title, hook: draft.hook, body: draft.body, cta: draft.cta, hashtags: draft.hashtags }
      : { title: draft.title, variants: draft.variants, hashtags: draft.hashtags };

  // A save that changes nothing writes nothing, as with contracts — otherwise
  // it would make every other open editor look out of date.
  const isUnchanged = Object.entries(fields).every(
    ([key, value]) => JSON.stringify(Reflect.get(existing, key)) === JSON.stringify(value)
  );
  if (isUnchanged) return existing;

  const updated = await collections
    .scripts()
    .findOneAndUpdate(versionFilter(existing), { $set: fields, $inc: { version: 1 } }, { returnDocument: "after" });
  if (!updated) throw new VersionConflictError();
  return updated;
}

const SMALLTALK_SYSTEM_PROMPT = `You are Sofia's warm, concise AI assistant for her makeup/beauty content business.
Reply in 1-2 short sentences. If her message is a greeting or casual chat, reply warmly.
If it's unclear what she's asking for, gently ask her to clarify and mention you can help with trends, scripts, her calendar, brand DMs, or contracts.`;

async function smalltalkReply(message: string): Promise<string> {
  try {
    const result = await llm.invoke([
      { role: "system", content: SMALLTALK_SYSTEM_PROMPT },
      { role: "user", content: message },
    ]);
    const raw = typeof result.content === "string" ? result.content : String(result.content);
    return raw.trim();
  } catch (error) {
    logger.error("agents/content-agent", "Smalltalk reply failed", error);
    return "Hi! I can help with trends, scripts, your calendar, brand DMs, or contracts — what do you need?";
  }
}

export async function contentAgent(state: AgentState): Promise<Partial<AgentState>> {
  // "smalltalk" also routes here (see graph.ts) — only a genuine "content" intent
  // should attempt script generation, otherwise a greeting like "good morning"
  // would be sent through the generation prompt as if it were a content request.
  if (state.intent !== "content") {
    return { response: await smalltalkReply(state.input) };
  }

  try {
    const profile = await getProfile();
    const kind = await classifyKind(state.input);
    const now = new Date();

    if (kind === "reel") {
      const generated = await generateReel(state.input, profile);
      await collections.scripts().insertOne({
        kind: "reel",
        title: generated.title,
        hook: generated.hook,
        body: generated.body,
        cta: generated.cta,
        hashtags: generated.hashtags,
        status: "draft",
        created_at: now,
      });
      return { response: buildConfirmation("reel", generated.title) };
    }

    const generated = await generateCaption(state.input, profile);
    await collections.scripts().insertOne({
      kind: "caption",
      title: generated.title,
      variants: generated.variants,
      hashtags: generated.hashtags,
      status: "draft",
      created_at: now,
    });
    return { response: buildConfirmation("caption", generated.title) };
  } catch (error) {
    logger.error("agents/content-agent", "Failed to generate script", error);
    return { response: "Couldn't write that script right now — try again in a moment." };
  }
}
