import { useState } from "react";
import type { ReactNode } from "react";
import { saveScript } from "@/lib/api";
import { isSameNormalized, normalizeScriptDraft } from "@/lib/normalize";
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

const INPUT_BASE_CLASSNAME =
  "rounded-md border-[0.5px] border-border bg-surface px-3 py-2 text-xs leading-[1.55] text-text-primary focus:border-pink-mid focus:outline-none";
const INPUT_CLASSNAME = `w-full ${INPUT_BASE_CLASSNAME}`;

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
  // Snapshot taken when the modal opens — the dirty baseline. A refetch
  // changing the `script` prop never moves it; only a successful save does.
  const [baseline, setBaseline] = useState<ScriptDraft>(() => normalizeScriptDraft(script));
  const [draft, setDraft] = useState<ScriptDraft>(baseline);
  // The version that snapshot belongs to — what a save is checked against.
  const [openedVersion] = useState(() => script.version ?? 0);
  // Set by a 409 and never cleared: nothing from this form may be written now.
  const [isOutdated, setIsOutdated] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isDirty = !isSameNormalized(normalizeScriptDraft(draft), baseline);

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

  function setHashtags(update: (hashtags: string[]) => string[]): void {
    setDraft((previous) => ({ ...previous, hashtags: update(previous.hashtags) }));
  }

  // Validated client-side to the same bounds routes/scripts.ts enforces
  // (non-empty reel fields, at least 2 caption variants) so a doomed save
  // never leaves the modal — the server stays the authority.
  function validate(next: ScriptDraft): string | null {
    if (next.kind === "reel") {
      return next.hook && next.body && next.cta ? null : "Hook, body and CTA can't be empty.";
    }
    return next.variants.length >= 2 ? null : "Keep at least two caption options.";
  }

  async function handleSave() {
    if (!script._id) return;
    const next = normalizeScriptDraft(draft);
    const problem = validate(next);
    if (problem) {
      setError(problem);
      return;
    }
    setIsSubmitting(true);
    setError(null);
    // Same PUT /api/scripts/:id the chat-edit Save uses — one save route and
    // one zod schema, whichever UI triggers it.
    const result = await saveScript(script._id, next, openedVersion);
    // Always reset, success or failure (see ScriptCard.handleToggleStatus).
    setIsSubmitting(false);
    if (result.success) {
      // The saved value is the new baseline.
      setBaseline(next);
      setDraft(next);
      onSaved();
      onClose();
    } else {
      setError(result.error);
      if (result.status === 409) {
        setIsOutdated(true);
        // Refresh the list behind the modal, so reopening shows the latest.
        onSaved();
      }
    }
  }

  const footer = isEdit ? (
    <>
      {error ? (
        <span role="alert" className="mr-auto text-[11px] text-text-primary">
          {error}
        </span>
      ) : (
        isDirty && <span className="mr-auto text-[11px] text-text-secondary">Save before editing with AI.</span>
      )}
      <Chip onClick={onEditWithAi} disabled={isSubmitting || isDirty || isOutdated}>
        Edit with AI ✦
      </Chip>
      <Chip onClick={onClose} disabled={isSubmitting}>
        Cancel
      </Chip>
      <button
        type="button"
        onClick={handleSave}
        disabled={isSubmitting || !isDirty || isOutdated}
        className="rounded-md bg-pink px-3 py-1.5 text-[11px] text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Save
      </button>
    </>
  ) : (
    <Chip onClick={onClose}>Close</Chip>
  );

  return (
    <Modal title={baseline.title} onClose={onClose} isBusy={isSubmitting} isDirty={isDirty} footer={footer}>
      {/* Locked while saving, so nothing typed mid-request is silently lost. */}
      <fieldset disabled={isSubmitting}>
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
            // One input per tag, so the stored array round-trips untouched.
            <div className="flex flex-wrap items-center gap-1.5">
              {draft.hashtags.map((tag, index) => (
                <div key={index} className="flex items-center gap-1">
                  <input
                    type="text"
                    aria-label={`Hashtag ${index + 1}`}
                    value={tag}
                    onChange={(event) =>
                      setHashtags((tags) => tags.map((value, i) => (i === index ? event.target.value : value)))
                    }
                    className={`w-32 ${INPUT_BASE_CLASSNAME}`}
                  />
                  <Chip
                    onClick={() => setHashtags((tags) => tags.filter((_, i) => i !== index))}
                    aria-label={`Remove hashtag ${index + 1}`}
                  >
                    ×
                  </Chip>
                </div>
              ))}
              <Chip onClick={() => setHashtags((tags) => [...tags, ""])}>+ Add hashtag</Chip>
            </div>
          ) : (
            <ReadOnlyText>{draft.hashtags.length > 0 ? draft.hashtags.join(" ") : "None"}</ReadOnlyText>
          )}
        </Field>
      </fieldset>
    </Modal>
  );
}
