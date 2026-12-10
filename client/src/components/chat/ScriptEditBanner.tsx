import { Chip } from "@/components/common/Chip";

type Props = {
  title: string;
  onSave: () => void;
  onDiscard: () => void;
  busy: boolean;
  // The script was changed elsewhere: Save stays off, Discard ends the session.
  isOutdated: boolean;
  error: string | null;
};

export function ScriptEditBanner({ title, onSave, onDiscard, busy, isOutdated, error }: Props) {
  return (
    <div className="mb-2 rounded-md border-[0.5px] border-border bg-surface-secondary px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-text-primary">Editing: {title}</div>
          <div className="text-[11px] text-text-secondary">
            {isOutdated ? "Reopen the script to continue." : "Tell me what to change — I'll revise it each turn."}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onSave}
            disabled={busy || isOutdated}
            className="rounded-md bg-pink px-3 py-1 text-[11px] text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Save
          </button>
          <Chip onClick={onDiscard} disabled={busy}>
            Discard
          </Chip>
        </div>
      </div>
      {/* No dedicated error/danger token exists yet — plain text-primary, matching the
          modal footers' error line (role="alert", text-[11px]). */}
      {error && (
        <div role="alert" className="mt-1.5 text-[11px] text-text-primary">
          {error}
        </div>
      )}
    </div>
  );
}
