import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";

type Props = {
  title: string;
  onClose: () => void;
  // While a save is in flight, Escape / backdrop / close button are all
  // ignored so a request can't be dismissed mid-flight — same rule as
  // ConfirmDialog's isSubmitting.
  isBusy?: boolean;
  // With unsaved changes, Escape and a backdrop click ask before discarding.
  // The close button and any Cancel in the footer are deliberate, so they don't.
  isDirty?: boolean;
  footer?: ReactNode;
  children: ReactNode;
};

const FOCUSABLE_SELECTOR = "a[href], button, input, textarea, select, [tabindex]:not([tabindex='-1'])";

// :disabled (not the [disabled] attribute) so controls inside a disabled
// <fieldset> are excluded too.
function focusableWithin(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => !element.matches(":disabled")
  );
}

// The one content-modal primitive (scripts view/edit, contracts view/edit).
// Rendered conditionally by its parent, so it is "open" whenever mounted.
// Portalled to <body> so no ancestor can clip or re-anchor the overlay. Focus
// moves in on open, Tab stays inside, and focus returns to whatever opened it.
// ConfirmDialog stays separate for destructive confirms. Same
// --color-backdrop scrim as ConfirmDialog, one z-level below it so a confirm
// opened from inside a modal would still sit on top.
export function Modal({ title, onClose, isBusy = false, isDirty = false, footer, children }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);
  // Where a press started and ended: a text selection dragged out of the panel
  // still fires a click on the backdrop, and must not count as one.
  const pressRef = useRef({ downOnBackdrop: false, upOnBackdrop: false });

  // Escape / backdrop — the two ways of closing that can happen by accident.
  function requestClose(): void {
    if (isBusy) return;
    if (isDirty) setIsConfirmingDiscard(true);
    else onClose();
  }

  // Latest values for the once-per-mount key listener — callers pass inline
  // onClose lambdas, which would otherwise re-subscribe it on every render.
  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  });

  // While the discard confirm is up it takes focus (on Cancel, its first and
  // safe control) and hands it back if she keeps editing. Declared before the
  // mount effect so that on discard the trigger restore below runs last.
  useEffect(() => {
    if (!isConfirmingDiscard) return;
    const previous = document.activeElement;
    if (confirmRef.current) focusableWithin(confirmRef.current)[0]?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [isConfirmingDiscard]);

  // Mount only: first field in the body if there is one (edit), otherwise the
  // dialog itself (read-only view); back to the trigger on close.
  useEffect(() => {
    const trigger = document.activeElement;
    const firstField = bodyRef.current ? focusableWithin(bodyRef.current)[0] : undefined;
    (firstField ?? panelRef.current)?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      // The confirm, when open, is the dialog on top: it owns Escape and Tab.
      const confirm = confirmRef.current;
      if (event.key === "Escape") {
        if (confirm) setIsConfirmingDiscard(false);
        else requestCloseRef.current();
        return;
      }
      const panel = confirm ?? panelRef.current;
      if (event.key !== "Tab" || !panel) return;

      const focusable = focusableWithin(panel);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        panel.focus();
        return;
      }
      // Focus can fall to <body> (a focused control gets disabled or removed),
      // so "not on a control in the list" is handled as well as the two ends.
      const active = document.activeElement;
      const isOnControl = focusable.some((element) => element === active);
      if (event.shiftKey && (!isOnControl || active === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!isOnControl || active === last)) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  return createPortal(
    <>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-backdrop/40 p-4"
      onMouseDown={(event) => {
        pressRef.current = { downOnBackdrop: event.target === event.currentTarget, upOnBackdrop: false };
      }}
      onMouseUp={(event) => {
        pressRef.current.upOnBackdrop = event.target === event.currentTarget;
      }}
      // React events bubble through portals to the React parent, so clicks are
      // stopped here as well as portalling the DOM.
      onClick={(event) => {
        event.stopPropagation();
        const { downOnBackdrop, upOnBackdrop } = pressRef.current;
        pressRef.current = { downOnBackdrop: false, upOnBackdrop: false };
        if (downOnBackdrop && upOnBackdrop) requestClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="flex max-h-[85vh] w-full max-w-[560px] flex-col rounded-lg border-[0.5px] border-border bg-surface shadow-shell focus:outline-none"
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
        <div ref={bodyRef} className="flex-1 overflow-y-auto px-4 py-3.5">
          {children}
        </div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-1.5 border-t-[0.5px] border-border px-4 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
    {isConfirmingDiscard && (
      // A sibling of the backdrop, so its clicks never reach the handlers above.
      <div ref={confirmRef} onClick={(event) => event.stopPropagation()}>
        <ConfirmDialog
          open
          title="Discard unsaved changes?"
          message="Your edits haven't been saved and will be lost."
          confirmLabel="Discard"
          onConfirm={onClose}
          onCancel={() => setIsConfirmingDiscard(false)}
        />
      </div>
    )}
    </>,
    document.body
  );
}
