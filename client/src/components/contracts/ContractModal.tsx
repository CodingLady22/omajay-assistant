import { useState } from "react";
import { API_BASE_URL, generateContractPdf, saveContractTerms } from "@/lib/api";
import type { Contract, ContractTermKey, ContractTerms } from "@/lib/types";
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

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

// Mirrors the server's normalizeTerms (contracts-agent.ts): trim, "" -> null,
// blank deliverable rows dropped. Used for the dirty check; the server stays
// the authority on what actually gets stored.
function toTerms(form: FormState): ContractTerms {
  return {
    deliverables: form.deliverables
      .map((deliverable) => ({ name: deliverable.name.trim(), rate: emptyToNull(deliverable.rate) }))
      .filter((deliverable) => deliverable.name !== ""),
    totalFee: emptyToNull(form.totalFee),
    paymentTerms: emptyToNull(form.paymentTerms),
    usageRights: emptyToNull(form.usageRights),
    exclusivity: emptyToNull(form.exclusivity),
    timeline: emptyToNull(form.timeline),
    revisions: emptyToNull(form.revisions),
  };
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
  // Local copy, replaced from each save/PDF response, so the modal reflects the
  // saved state immediately instead of waiting on the list refetch.
  const [current, setCurrent] = useState<Contract>(contract);
  const [form, setForm] = useState<FormState>(toForm(contract.terms));
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBusy = isSaving || isGenerating;
  const edited = new Set(current.edited_fields ?? []);
  const isDirty = JSON.stringify(toTerms(form)) !== JSON.stringify(current.terms);
  const hasGroundedFields = current.sources.length > 0;

  function setTextField(key: TextTermKey, value: string): void {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function setDeliverable(index: number, field: "name" | "rate", value: string): void {
    setForm((previous) => ({
      ...previous,
      deliverables: previous.deliverables.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    }));
  }

  async function handleSave() {
    if (!current._id) return;
    setIsSaving(true);
    setError(null);
    const result = await saveContractTerms(current._id, toTerms(form));
    // Always reset, success or failure (see ScriptCard.handleToggleStatus).
    setIsSaving(false);
    if (result.success) {
      setCurrent(result.data);
      setForm(toForm(result.data.terms));
      onChange();
    } else {
      setError(result.error);
    }
  }

  // Renders from the stored terms server-side. Does NOT trigger a browser
  // download — the Download link just appears; fetching the file is a separate
  // deliberate step.
  async function handleGeneratePdf() {
    if (!current._id) return;
    setIsGenerating(true);
    setError(null);
    const result = await generateContractPdf(current._id);
    setIsGenerating(false);
    if (result.success) {
      setCurrent(result.data);
      onChange();
    } else {
      setError(result.error);
    }
  }

  const footer = (
    <>
      {isDirty && <span className="mr-auto text-[11px] text-text-secondary">Unsaved changes — save before making a PDF.</span>}
      {!isDirty && !current.pdf_path && (
        <span className="mr-auto text-[11px] text-text-secondary">No PDF yet — Save as PDF to create one.</span>
      )}
      {current.pdf_path && !isDirty && (
        <ChipLink href={`${API_BASE_URL}/api/contracts/${current._id}/pdf`}>Download PDF</ChipLink>
      )}
      <Chip onClick={handleGeneratePdf} disabled={isBusy || isDirty}>
        {isGenerating ? "Saving PDF…" : "Save as PDF"}
      </Chip>
      <button
        type="button"
        onClick={handleSave}
        disabled={isBusy || !isDirty}
        className="rounded-md bg-pink px-3 py-1.5 text-[11px] text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isSaving ? "Saving…" : "Save"}
      </button>
    </>
  );

  return (
    <Modal title={`${current.brand} contract`} onClose={onClose} isBusy={isBusy} footer={footer}>
      <div className="mb-3 text-xs leading-[1.65] text-text-secondary">{current.deal_summary}</div>
      {hasGroundedFields && (
        <div className="mb-3.5 text-[11px] leading-[1.55] text-text-secondary">
          Original draft grounded in: {current.sources.join(", ")}. Fields marked “Edited by you” are your own wording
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
          <FieldLabel label={label} edited={edited.has(key)} empty={current.terms[key] === null} />
          <textarea
            rows={2}
            value={form[key]}
            onChange={(event) => setTextField(key, event.target.value)}
            className={INPUT_CLASSNAME}
          />
        </div>
      ))}

      {/* No dedicated error/danger token exists yet — plain-secondary-text convention. */}
      {error && <div className="text-[11px] text-text-secondary">{error}</div>}
    </Modal>
  );
}
