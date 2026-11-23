import type { AnchorHTMLAttributes } from "react";

// Chip's visual treatment on a real <a> — a file download needs an anchor so
// Content-Disposition: attachment triggers a browser download. Extracted on the
// third chip-styled-anchor occurrence (ContractCard's inline literal, then the
// contract modal's), the threshold ui-registry.md set for it.
export function ChipLink({ className, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      {...rest}
      className={`rounded-full border border-border px-2.75 py-1 text-[11px] text-text-secondary transition-colors hover:border-pink-mid hover:bg-pink-light hover:text-pink ${className ?? ""}`}
    >
      {children}
    </a>
  );
}
