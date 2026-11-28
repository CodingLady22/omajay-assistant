import { useState } from "react";
import { API_BASE_URL, generateContractPdf, saveContractTerms } from "@/lib/api";
import type { Contract, ContractTermKey, ContractTerms } from "@/lib/types";
import { isSameNormalized, normalizeTerms } from "@/lib/normalize";
import { Chip } from "@/components/common/Chip";
import { ChipLink } from "@/components/common/ChipLink";
import { Modal } from "@/components/common/Modal";

type Props = {
  contract: Contract;
  onClose: () => void;
  onChange: () => void;
};

type TextTermKey = Exclude<ContractTermKey, "deliverables">;

// Editable form shape: every value is a plain string so an <input> can hold it
// ("" == not on file), mirroring the server's empty-string -> null rule.
type FormState = {
  deliverables: { name: string; rate: string }[];
} & Record<TextTermKey, string>;

const TEXT_FIELDS: { key: TextTermKey; label: string }[] = [
  { key: "totalFee", label: "Total fee" },
  { key: "paymentTerms", label: "Payment terms" },
  { key: "usageRights", label: "Usage rights" },
  { key: "exclusivity", label: "Exclusivity" },
  { key: "timeline", label: "Timeline" },
  { key: "revisions", label: "Revisions" },
];

const INPUT_CLASSNAME =
  "w-full rounded-md border-[0.5px] border-border bg-surface px-3 py-2 text-xs leading-[1.55] text-text-primary focus:border-pink-mid focus:outline-none";

function toForm(terms: ContractTerms): FormState {
  return {
    deliverables: terms.deliverables.map((deliverable) => ({ name: deliverable.name, rate: deliverable.rate ?? "" })),
    totalFee: terms.totalFee ?? "",
    paymentTerms: terms.paymentTerms ?? "",
    usageRights: terms.usageRights ?? "",
    exclusivity: terms.exclusivity ?? "",
    timeline: terms.timeline ?? "",
    revisions: terms.revisions ?? "",
  };
}

function toSnapshot(contract: Contract): Contract {
  return { ...contract, terms: normalizeTerms(contract.terms) };
}

function Marker({ edited, empty }: { edited: boolean; empty: boolean }) {
  // Edited wins: a hand-edited field never also claims to be grounded.
  if (edited) {
    return (
      <span className="rounded-full bg-info-bg px-1.75 py-0.5 text-[10px] font-normal text-info">Edited by you</span>
    );
  }
  return <span className="text-[10px] text-text-secondary">{empty ? "Not on file" : "From your documents"}</span>;
}

function FieldLabel({ label, edited, empty }: { label: string; edited: boolean; empty: boolean }) {
  return (
    <div className="mb-1 flex items-center justify-between gap-2">
      <div className="text-[11px] font-medium text-text-primary">{label}</div>
      <Marker edited={edited} empty={empty} />
    </div>
  );
}

export function ContractModal({ contract, onClose, onChange }: Props) {
  // Snapshot taken when the modal opens — the dirty baseline. A list refetch
  // changing the `contract` prop never moves it; only this modal's own
  // successful save / PDF response replaces it.
  const [baseline, setBaseline] = useState<Contract>(() => toSnapshot(contract));
  const [form, setForm] = useState<FormState>(() => toForm(baseline.terms));
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set by a 409 and never cleared: this form is based on a version that no
  // longer exists, so nothing from it may be written. Reopening starts fresh.
  const [isOutdated, setIsOutdated] = useState(false);

  const isBusy = isSaving || isGenerating;
  const edited = new Set(baseline.edited_fields ?? []);
  const isDirty = !isSameNormalized(normalizeTerms(form), baseline.terms);
  const hasGroundedFields = baseline.sources.length > 0;

  function setTextField(key: TextTermKey, value: string): void {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function setDeliverable(index: number, field: "name" | "rate", value: string): void {
    setForm((previous) => ({
      ...previous,
      deliverables: previous.deliverables.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    }));
  }

  function showFailure(result: { error: string; status?: number }): void {
    setError(result.error);
    if (result.status === 409) {
      setIsOutdated(true);
      // Refresh the list behind the modal, so reopening shows the latest.
      onChange();
    }
  }

  async function handleSave() {
    if (!baseline._id) return;
    setIsSaving(true);
    setError(null);
    const result = await saveContractTerms(baseline._id, normalizeTerms(form), baseline.version ?? 0);
    // Always reset, success or failure (see ScriptCard.handleToggleStatus).
    setIsSaving(false);
    if (result.success) {
      const saved = toSnapshot(result.data);
      setBaseline(saved);
      setForm(toForm(saved.terms));
      onChange();
    } else {
      showFailure(result);
    }
  }

  // Renders from the stored terms server-side. Does NOT trigger a browser
  // download — the Download link just appears; fetching the file is a separate
  // deliberate step.
  async function handleGeneratePdf() {
    if (!baseline._id) return;
    setIsGenerating(true);
    setError(null);
    const result = await generateContractPdf(baseline._id, baseline.version ?? 0);
    setIsGenerating(false);
    if (result.success) {
      setBaseline(toSnapshot(result.data));
      onChange();
    } else {
      showFailure(result);
    }
  }

  const footer = (
    <>
      {/* One slot beside the buttons: an error replaces the hint. No dedicated
          error token exists yet — plain primary text keeps it from reading as a hint. */}
      {error ? (
        <span role="alert" className="mr-auto text-[11px] text-text-primary">
          {error}
        </span>
      ) : isDirty ? (
        <span className="mr-auto text-[11px] text-text-secondary">Unsaved changes — save before making a PDF.</span>
      ) : (
        !baseline.pdf_path && (
          <span className="mr-auto text-[11px] text-text-secondary">No PDF yet — Save as PDF to create one.</span>
        )
      )}
      {baseline.pdf_path && !isDirty && !isOutdated && (
        <ChipLink href={`${API_BASE_URL}/api/contracts/${baseline._id}/pdf`}>Download PDF</ChipLink>
      )}
      <Chip onClick={handleGeneratePdf} disabled={isBusy || isDirty || isOutdated}>
        {isGenerating ? "Saving PDF…" : "Save as PDF"}
      </Chip>
      <button
        type="button"
        onClick={handleSave}
        disabled={isBusy || !isDirty || isOutdated}
        className="rounded-md bg-pink px-3 py-1.5 text-[11px] text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isSaving ? "Saving…" : "Save"}
      </button>
    </>
  );

  return (
    <Modal title={`${baseline.brand} contract`} onClose={onClose} isBusy={isBusy} isDirty={isDirty} footer={footer}>
      {/* Locked while a request is in flight: the response replaces the form, so
          anything typed in the meantime would be silently overwritten. */}
      <fieldset disabled={isBusy}>
        <div className="mb-3 text-xs leading-[1.65] text-text-secondary">{baseline.deal_summary}</div>
        {hasGroundedFields && (
          <div className="mb-3.5 text-[11px] leading-[1.55] text-text-secondary">
            Original draft grounded in: {baseline.sources.join(", ")}. Fields marked “Edited by you” are your own wording
            and aren't backed by those documents.
          </div>
        )}

        <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-text-secondary">Deliverables</div>
        <div className="mb-3.5">
          <div className="mb-1 flex justify-end">
            <Marker edited={edited.has("deliverables")} empty={form.deliverables.length === 0} />
          </div>
          {form.deliverables.map((row, index) => (
            <div key={index} className="mb-1.5 flex items-center gap-1.5">
              <input
                type="text"
                aria-label={`Deliverable ${index + 1} name`}
                value={row.name}
                onChange={(event) => setDeliverable(index, "name", event.target.value)}
                className={INPUT_CLASSNAME}
              />
              <input
                type="text"
                aria-label={`Deliverable ${index + 1} rate`}
                placeholder="Rate"
                value={row.rate}
                onChange={(event) => setDeliverable(index, "rate", event.target.value)}
                className={INPUT_CLASSNAME}
              />
              <Chip
                onClick={() =>
                  setForm((previous) => ({
                    ...previous,
                    deliverables: previous.deliverables.filter((_, i) => i !== index),
                  }))
                }
                aria-label={`Remove deliverable ${index + 1}`}
              >
                ×
              </Chip>
            </div>
          ))}
          <Chip
            onClick={() =>
              setForm((previous) => ({ ...previous, deliverables: [...previous.deliverables, { name: "", rate: "" }] }))
            }
          >
            + Add deliverable
          </Chip>
        </div>

        {TEXT_FIELDS.map(({ key, label }) => (
          <div key={key} className="mb-3">
            <FieldLabel label={label} edited={edited.has(key)} empty={baseline.terms[key] === null} />
            <textarea
              rows={2}
              value={form[key]}
              onChange={(event) => setTextField(key, event.target.value)}
              className={INPUT_CLASSNAME}
            />
          </div>
        ))}
      </fieldset>
    </Modal>
  );
}
