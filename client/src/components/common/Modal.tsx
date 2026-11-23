import { useEffect } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";

type Props = {
  title: string;
  onClose: () => void;
  // While a save is in flight, Escape / backdrop / close button are all
  // ignored so a request can't be dismissed mid-flight — same rule as
  // ConfirmDialog's isSubmitting.
  isBusy?: boolean;
  footer?: ReactNode;
  children: ReactNode;
};

// The one content-modal primitive (scripts view/edit, contracts view/edit).
// Rendered conditionally by its parent, so it is "open" whenever mounted.
// ConfirmDialog stays separate for destructive confirms. Same
// --color-backdrop scrim as ConfirmDialog, one z-level below it so a confirm
// opened from inside a modal would still sit on top.
export function Modal({ title, onClose, isBusy = false, footer, children }: Props) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape" && !isBusy) onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isBusy, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-backdrop/40 p-4"
      onClick={() => !isBusy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col rounded-lg border-[0.5px] border-border bg-surface shadow-shell"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b-[0.5px] border-border px-4 py-3">
          <div className="text-[13px] font-medium text-text-primary">{title}</div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Close"
            className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-secondary hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3.5">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-1.5 border-t-[0.5px] border-border px-4 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
