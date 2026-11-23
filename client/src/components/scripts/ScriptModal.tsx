import { useState } from "react";
import type { ReactNode } from "react";
import { saveScript } from "@/lib/api";
import type { CaptionScript, ReelScript, ScriptDraft } from "@/lib/types";
import { Chip } from "@/components/common/Chip";
import { Modal } from "@/components/common/Modal";

type Props = {
  // Carousel is never generated (feature 11) and gets no modal.
  script: ReelScript | CaptionScript;
  mode: "view" | "edit";
  onClose: () => void;
  onSaved: () => void;
  onEditWithAi: () => void;
};

const INPUT_CLASSNAME =
  "w-full rounded-md border-[0.5px] border-border bg-surface px-3 py-2 text-xs leading-[1.55] text-text-primary focus:border-pink-mid focus:outline-none";

function toDraft(script: ReelScript | CaptionScript): ScriptDraft {
  if (script.kind === "reel") {
    return { kind: "reel", title: script.title, hook: script.hook, body: script.body, cta: script.cta, hashtags: script.hashtags };
  }
  return { kind: "caption", title: script.title, variants: script.variants, hashtags: script.hashtags };
}

function parseHashtags(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((tag) => tag.trim())
    .filter((tag) => tag !== "");
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-3">
      <div className="mb-1 text-[11px] font-medium text-text-primary">{label}</div>
      {children}
    </div>
  );
}

function ReadOnlyText({ children }: { children: ReactNode }) {
  return <div className="whitespace-pre-line text-xs leading-[1.65] text-text-secondary">{children}</div>;
}

export function ScriptModal({ script, mode, onClose, onSaved, onEditWithAi }: Props) {
  const isEdit = mode === "edit";
  const original = toDraft(script);
  const [draft, setDraft] = useState<ScriptDraft>(original);
  const [hashtagsText, setHashtagsText] = useState(original.hashtags.join(" "));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const workingDraft: ScriptDraft = { ...draft, hashtags: parseHashtags(hashtagsText) };
  const isDirty = JSON.stringify(workingDraft) !== JSON.stringify(original);

  function setReelField(field: "hook" | "body" | "cta", value: string): void {
    setDraft((previous) => (previous.kind === "reel" ? { ...previous, [field]: value } : previous));
  }

  function setVariant(index: number, value: string): void {
    setDraft((previous) =>
      previous.kind === "caption"
        ? { ...previous, variants: previous.variants.map((variant, i) => (i === index ? value : variant)) }
        : previous
    );
  }

  // Validated client-side to the same bounds routes/scripts.ts enforces
  // (non-empty reel fields, at least 2 caption variants) so a doomed save
  // never leaves the modal — the server stays the authority.
  function validate(next: ScriptDraft): string | null {
    if (next.kind === "reel") {
      return next.hook.trim() && next.body.trim() && next.cta.trim() ? null : "Hook, body and CTA can't be empty.";
    }
    return next.variants.filter((variant) => variant.trim() !== "").length >= 2
      ? null
      : "Keep at least two caption options.";
  }

  async function handleSave() {
    if (!script._id) return;
    const next: ScriptDraft =
      workingDraft.kind === "caption"
        ? { ...workingDraft, variants: workingDraft.variants.filter((variant) => variant.trim() !== "") }
        : workingDraft;
    const problem = validate(next);
    if (problem) {
      setError(problem);
      return;
    }
    setIsSubmitting(true);
    setError(null);
    // Same PUT /api/scripts/:id the chat-edit Save uses — one save route and
    // one zod schema, whichever UI triggers it.
    const result = await saveScript(script._id, next);
    // Always reset, success or failure (see ScriptCard.handleToggleStatus).
    setIsSubmitting(false);
    if (result.success) {
      onSaved();
      onClose();
    } else {
      setError(result.error);
    }
  }

  const footer = isEdit ? (
    <>
      {isDirty && <span className="mr-auto text-[11px] text-text-secondary">Save before editing with AI.</span>}
      <Chip onClick={onEditWithAi} disabled={isSubmitting || isDirty}>
        Edit with AI ✦
      </Chip>
      <Chip onClick={onClose} disabled={isSubmitting}>
        Cancel
      </Chip>
      <button
        type="button"
        onClick={handleSave}
        disabled={isSubmitting || !isDirty}
        className="rounded-md bg-pink px-3 py-1.5 text-[11px] text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Save
      </button>
    </>
  ) : (
    <Chip onClick={onClose}>Close</Chip>
  );

  return (
    <Modal title={script.title} onClose={onClose} isBusy={isSubmitting} footer={footer}>
      {draft.kind === "reel" && (
        <>
          <Field label="Hook (0–3s)">
            {isEdit ? (
              <textarea
                rows={2}
                value={draft.hook}
                onChange={(event) => setReelField("hook", event.target.value)}
                className={INPUT_CLASSNAME}
              />
            ) : (
              <ReadOnlyText>{draft.hook}</ReadOnlyText>
            )}
          </Field>
          <Field label="Body">
            {isEdit ? (
              <textarea
                rows={6}
                value={draft.body}
                onChange={(event) => setReelField("body", event.target.value)}
                className={INPUT_CLASSNAME}
              />
            ) : (
              <ReadOnlyText>{draft.body}</ReadOnlyText>
            )}
          </Field>
          <Field label="CTA">
            {isEdit ? (
              <textarea
                rows={2}
                value={draft.cta}
                onChange={(event) => setReelField("cta", event.target.value)}
                className={INPUT_CLASSNAME}
              />
            ) : (
              <ReadOnlyText>{draft.cta}</ReadOnlyText>
            )}
          </Field>
        </>
      )}

      {draft.kind === "caption" &&
        draft.variants.map((variant, index) => (
          <Field key={index} label={`Option ${index + 1}`}>
            {isEdit ? (
              <textarea
                rows={3}
                value={variant}
                onChange={(event) => setVariant(index, event.target.value)}
                className={INPUT_CLASSNAME}
              />
            ) : (
              <ReadOnlyText>{variant}</ReadOnlyText>
            )}
          </Field>
        ))}

      <Field label="Hashtags">
        {isEdit ? (
          <input
            type="text"
            value={hashtagsText}
            onChange={(event) => setHashtagsText(event.target.value)}
            placeholder="#glassskin #grwm"
            className={INPUT_CLASSNAME}
          />
        ) : (
          <ReadOnlyText>{draft.hashtags.length > 0 ? draft.hashtags.join(" ") : "None"}</ReadOnlyText>
        )}
      </Field>

      {/* No dedicated error/danger token exists yet — plain-secondary-text convention. */}
      {error && <div className="text-[11px] text-text-secondary">{error}</div>}
    </Modal>
  );
}
