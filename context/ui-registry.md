# UI Registry

Living document. **Maintained by the `/imprint` skill** — run `/imprint` after building any UI component and it extracts the component's visual patterns into this file. Run `/imprint audit` to scan the whole codebase and establish a baseline.

Read this before building any new component — match existing patterns before inventing new ones.

---

## How to Use

Before building any component:

1. Check if a similar component already exists here.
2. If yes — match its exact classes and structure.
3. If no — build it following `ui-rules.md`, `ui-tokens.md`, and the design at `context/designs/glam-ai.html`.

After building any component — run **`/imprint`** to capture it here. Don't fill this file by hand unless `/imprint` isn't available.

---

## Components

### SettingsPage (briefing card + connected-accounts card)

File: client/src/pages/SettingsPage.tsx
Last updated: 2026-08-30

| Property         | Class                                                                 |
| ---------------- | ---------------------------------------------------------------------- |
| Background       | `bg-surface` (card)                                                    |
| Border            | `border-[0.5px] border-border` (card); `border-b-[0.5px] border-border last:border-b-0` (row divider) |
| Border radius     | `rounded-lg` (card)                                                    |
| Text — primary    | `text-text-primary` (card title `text-[13px] font-medium`, row label `text-xs`) |
| Text — secondary  | `text-text-secondary` (card description `text-xs leading-[1.6]`, "Off"/"Not connected" status) |
| Text — accent     | `text-success` + `font-medium` (an "On"/"Connected" status word)       |
| Spacing           | `px-4.5 py-4` card padding · `py-2.25` row padding · `mb-1.5`/`mb-3.5` title/description gaps · `mb-3` gap between the two cards |
| Hover state       | `hover:opacity-70` (clickable reminder-toggle rows); `hover:opacity-85` (primary Save button, matching the existing `disabled:opacity-40` pattern) |
| Shadow            | none                                                                    |
| Accent usage      | primary button: `bg-pink text-white` (matches existing chip/button primary treatment) |

**Pattern notes:**
This is the first place a status word is genuinely interactive (a click toggles it), not purely display text — the mock's `wa-row`/`wa-row-status` classes were display-only. Reused the exact same visual language (`text-success` for "On", row layout, `py-2.25`/`border-b-[0.5px]` row divider matching the mock's `padding: 9px 0; border-bottom: 0.5px solid var(--border)` precisely) rather than inventing a toggle-switch component — confirmed during `/architect` since no switch/checkbox token exists yet in `ui-tokens.md`. The whole row is a `<button>` (not just the status word) for a larger, easier-to-hit click target; `last:border-b-0` replaces the mock's `:last-child` rule. The time `<input type="time">` follows `ui-tokens.md`'s documented Input spec exactly (`rounded-md border-[0.5px] border-border bg-surface px-3 py-2 focus:border-pink-mid`) rather than `UploadDocumentForm`'s slightly looser ad hoc select styling — worth reconciling `UploadDocumentForm`'s select to the same spec in a future pass, flagged here rather than fixed in place to avoid touching an unrelated file for this feature.

---

### Sidebar

File: client/src/components/layout/Sidebar.tsx
Last updated: 2026-06-25

| Property         | Class                                                  |
| ---------------- | ------------------------------------------------------- |
| Background       | `bg-surface-secondary`                                   |
| Border            | `border-border` (right border on the rail)               |
| Border radius     | `rounded-md` (nav items)                                 |
| Text — primary    | `text-text-primary` (hover state)                        |
| Text — secondary  | `text-text-secondary` (default nav text, group labels)   |
| Spacing           | `px-2.5 py-2` item padding · `gap-[9px]` icon/label gap   |
| Hover state       | `hover:bg-surface hover:text-text-primary`               |
| Shadow            | none                                                     |
| Accent usage      | active item: `bg-pink-light text-pink font-medium`        |

**Pattern notes:**
Active state for any nav-style list is always `bg-pink-light text-pink font-medium` — reuse this exact triple, never invent a new "selected" treatment. Responsive label-hiding uses `sm:hidden lg:inline` (text) / `sm:hidden lg:block` (group labels) to collapse into an icon-only rail at tablet width and a full mobile drawer below `sm:` — reuse this exact class pair for any other responsive nav rather than a new collapse mechanism. The mobile drawer's backdrop uses `bg-backdrop/40` (the `--color-backdrop` token from `ui-tokens.md`) — reuse this for any future modal/sheet scrim instead of a one-off `bg-black/*`.

---

### Topbar

File: client/src/components/layout/Topbar.tsx
Last updated: 2026-06-25

| Property         | Class                                            |
| ---------------- | -------------------------------------------------- |
| Background       | `bg-surface`                                       |
| Border            | `border-border` (bottom border)                    |
| Border radius     | `rounded-md` (icon buttons, 30x30px)               |
| Text — primary    | `text-text-primary` (title base word)              |
| Text — secondary  | `text-text-secondary` (icon button default)        |
| Spacing           | `px-[22px] py-[14px]`                              |
| Hover state       | `hover:bg-surface-secondary hover:text-text-primary` |
| Shadow            | none                                               |
| Accent usage      | title accent word: `italic text-pink` + `font-display` |

**Pattern notes:**
Page title pattern is always `{titleBase}<span className="font-display italic text-pink">{titleAccent}</span>` — every future page heading should follow this exact two-part split (plain base word(s), italic pink accent word(s)), driven by the shared config in `client/src/lib/routes.ts`.

---

### ComingSoonPanel

File: client/src/components/layout/ComingSoonPanel.tsx
Last updated: 2026-06-25

| Property         | Class                                  |
| ---------------- | ----------------------------------------- |
| Background       | none (transparent, inherits page surface)  |
| Border            | none                                       |
| Border radius     | none                                       |
| Text — primary    | `text-text-primary` (13px medium heading)  |
| Text — secondary  | `text-text-secondary` (icon + 12px body)   |
| Spacing           | `gap-3` · `px-[22px] py-[18px]`             |
| Hover state       | none (static)                              |
| Shadow            | none                                       |
| Accent usage      | none                                       |

**Pattern notes:**
`px-[22px] py-[18px]` is the standard panel-body padding — every future real panel (Trends, Scripts, Calendar, DMs, Contracts, Settings) should open its content area with this exact padding so the layout doesn't shift when a placeholder gets replaced with real content.

---

### MessageBubble

File: client/src/components/chat/MessageBubble.tsx
Last updated: 2026-06-25

| Property         | Class                                                          |
| ---------------- | ---------------------------------------------------------------- |
| Background       | AI: `bg-surface-secondary` · User: `bg-pink-light`                |
| Border            | none                                                              |
| Border radius     | `rounded-[14px]` with one corner flipped to `rounded-bl-[4px]` (AI) or `rounded-br-[4px]` (user) |
| Text — primary    | AI: `text-text-primary`                                           |
| Text — secondary  | User: `text-pink-dark`                                            |
| Spacing           | `gap-2.5` avatar/bubble gap · `px-3.5 py-2.5` bubble padding       |
| Hover state       | none                                                              |
| Shadow            | none                                                              |
| Accent usage      | AI avatar: `bg-pink-light text-pink` · User avatar: `bg-coral-light text-coral` |

**Pattern notes:**
The asymmetric "tail" corner (one corner at 4px, the rest at 14px, mirrored by role) is the canonical chat-bubble shape — reuse for any future bubble-style UI. The AI/user avatar color pairing (pink vs coral) is fixed and shouldn't be swapped or reused for other meanings.

---

### QuickChips

File: client/src/components/chat/QuickChips.tsx
Last updated: 2026-06-25

| Property         | Class                                                  |
| ---------------- | --------------------------------------------------------- |
| Background       | transparent default → `bg-pink-light` on hover              |
| Border            | `border-border` default → `border-pink-mid` on hover        |
| Border radius     | `rounded-full`                                             |
| Text — primary    | n/a                                                        |
| Text — secondary  | `text-text-secondary` default → `text-pink` on hover        |
| Spacing           | `px-[11px] py-1` chip padding · `gap-1.5` between chips      |
| Hover state       | `hover:border-pink-mid hover:bg-pink-light hover:text-pink`  |
| Shadow            | none                                                       |
| Accent usage      | pink on hover                                              |

**Pattern notes:**
This is the canonical "chip" pattern — a transparent pill that fills `pink-light` on hover. Reuse it for any other quick-action/secondary button (e.g. a future "+ Add event" or "Expand script" action) instead of styling a new pill button from scratch.

---

### ChatPanel (input row)

File: client/src/components/chat/ChatPanel.tsx
Last updated: 2026-06-25

| Property         | Class                                          |
| ---------------- | ------------------------------------------------ |
| Background       | textarea: `bg-surface` · send button: `bg-pink`    |
| Border            | `border-border` default → `focus:border-pink-mid` |
| Border radius     | `rounded-md` (both textarea and send button)       |
| Text — primary    | `text-text-primary` (textarea)                    |
| Text — secondary  | n/a                                                |
| Spacing           | `px-[22px] py-3` input area · `gap-2` row          |
| Hover state       | send button: `hover:opacity-85`                    |
| Shadow            | none                                               |
| Accent usage      | send button: `bg-pink` + white icon                |

**Pattern notes:**
`bg-pink` + white icon/text + `hover:opacity-85` + `rounded-md` is the canonical primary-button treatment per `ui-tokens.md` — reuse it for every other primary action (e.g. a future "Approve & send" DM button) instead of introducing a new button style.

---

### TrendCard

File: client/src/components/trends/TrendCard.tsx
Last updated: 2026-08-08

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | card: `bg-surface` · thumbnail block: real `<img>` (object-cover) when `thumbnail` is present, else a per-platform fallback token (`bg-ig-bg` / `bg-yt-bg` / `bg-tt-bg`) |
| Border            | `border-[0.5px] border-border` default → `hover:border-pink-mid`   |
| Border radius     | `rounded-lg` (card) · `rounded-full` (platform badge)               |
| Text — primary    | `text-text-primary` (title, 12px medium, `line-clamp-2`)            |
| Text — secondary  | `text-text-secondary` (platform label, 10px uppercase, `tracking-[0.08em]`) |
| Spacing           | `px-2.75 py-2.25` meta padding · `mb-0.75` / `mb-1.25` between meta lines |
| Hover state       | `hover:border-pink-mid hover:shadow-card-hover`                     |
| Shadow            | none at rest → `shadow-card-hover` on hover                         |
| Accent usage      | metric line: `text-pink` · platform badge: `bg-ig-bg text-ig` (Instagram) / `bg-yt-bg text-yt` (YouTube) / `bg-tt-bg text-tt` (TikTok), absolute `top-2 right-2` on the thumbnail |

**Pattern notes:**
This is the canonical "clickable card" pattern — a whole-card `<button>` (not a wrapped div+onClick) with `hover:border-pink-mid hover:shadow-card-hover` as the interactive cue instead of a background-color change, since cards stay white per `ui-tokens.md`. `shadow-card-hover` (`--shadow-card-hover`) is the reusable hover-shadow token — any future clickable card (Scripts, Contracts) should reuse this exact hover pair rather than inventing a new one. The platform badge colors are fixed per platform (`ig`/`yt`/`tt` tokens) and must never swap, matching `ui-tokens.md`'s "Platform badge colours are fixed" invariant.

**2026-08-08 — real data replaces the emoji-block thumbnail.** Feature 08 wired real trend data in; the decorative emoji + colored-block thumbnail (mock-only) was replaced with the actual platform thumbnail image (`object-cover`, fills the `h-22` block). The per-platform colored block is now a *fallback only* — shown when `trend.thumbnail` is empty, not the default treatment. The sub-format label ("Instagram · Reel") was also dropped to platform-name-only ("Instagram" / "YouTube") since real API data doesn't carry that granularity — confirmed against `context/designs/glam-ai.html`'s `.trend-platform` CSS (`font-size:10px; text-transform:uppercase; letter-spacing:0.08em`), which is plain single-line text with no length assumption baked in, so this drops into the same slot cleanly. **`line-clamp-2` added to the title** — real titles (raw YouTube titles, often long/hashtag-heavy) made card heights ragged compared to the mock's curated short titles; any future card showing unbounded external text should clamp similarly rather than let row heights drift.

---

### ScriptCard

File: client/src/components/scripts/ScriptCard.tsx
Last updated: 2026-08-30

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | `bg-surface`                                                        |
| Border            | `border-[0.5px] border-border` (static — no hover state)            |
| Border radius     | `rounded-lg` (card) · `rounded-full` (kind badge, status badge, action/toggle chips) |
| Text — primary    | `text-text-primary` (title, 13px medium · inline field labels "Hook:"/"Body:"/"CTA:", medium weight) |
| Text — secondary  | `text-text-secondary` (12px body copy, `leading-[1.65]`; also the toggle-failure error line, see below) |
| Spacing           | `px-4 py-3.5` card padding · `mb-2` header-to-body gap · `mt-1` between body lines · `mt-2.5` body-to-chip-row gap · `gap-1.5` between chips in the row · `gap-1` between the two header badges · `mt-1.5` chip-row-to-error gap |
| Hover state       | none on the card itself; chips use the standard chip hover (see QuickChips) |
| Shadow            | none                                                                 |
| Accent usage      | kind badge + status badge: both `bg-info-bg text-info` (`px-1.75 py-0.5 text-[10px] font-normal rounded-full`) |

**Pattern notes:**
This is a deliberate divergence from `TrendCard`'s "whole card is a clickable button" pattern — the mock renders `script-card` as a static, non-interactive container with only its inner chip(s) as click targets, and there's no single obvious "go to chat" action for a whole script card the way there is for a trend. Do not wrap future ScriptCard-like containers in a button unless the design shows the whole card as one action.

The kind badge deliberately does **not** reuse the DM-classification pink/`success` pair (`bg-pink-light text-pink` / `bg-success-bg text-success`) even though the design mock's raw HTML reuses those same CSS classes for its badges. That reuse was judged to be a coincidence of the static mock, not an intended shared meaning — pink/green stay reserved for DM classification only (per `ui-tokens.md`'s "never reversed" invariant), so any future "kind"/"type"/"format" badge unrelated to DM classification should use `bg-info-bg text-info` instead, matching this component. The badge's pill shape (`px-1.75 py-0.5 text-[10px] rounded-full`) is reused verbatim from `TrendCard`'s platform badge — same shape, different color pair.

The action chip button reuses `QuickChips`' exact canonical chip classes unchanged (`rounded-full border border-border px-[11px] py-1 text-[11px] text-text-secondary hover:border-pink-mid hover:bg-pink-light hover:text-pink`) plus a `mt-2.5` top margin for placement under the card body — no new chip variant was introduced.

**2026-08-13 — extracted into `<Chip>`, real data wired in (feature 11).** The action chip now renders via `client/src/components/common/Chip.tsx` instead of a copy-pasted `<button>` (see `Chip` entry below) — same classes, same placement. The kind badge label switched from a per-mock-item `badgeLabel` string to a fixed `KIND_LABEL` map keyed on `script.kind` (`reel: "Reel"`, `caption: "IG Post"`, `carousel: "Carousel"`) since real generated scripts don't carry a bespoke label the way curated mock entries did. Caption rendering changed from a single paragraph to a numbered `Option 1/2/3:` list, because the server now generates real caption **variants** (plural) rather than one mock `text` string — reuses the same `text-xs leading-[1.65] text-text-secondary` styling per line. Navigation now goes through `useChatPrompt()` instead of an inline `navigate("/", { state: { prompt } })` call.

**2026-08-30 — first-ever status badge + reversible toggle chip added (feature 23).** `script.status` was carried in the type since feature 11 but never rendered — a second badge (`Draft`/`Posted`) now sits next to the kind badge in the header, wrapped in a `flex items-center gap-1` container, using the exact same `bg-info-bg text-info` pill as the kind badge (deliberately *not* the DM pink/green pair, matching this card's existing precedent). The chip row below the body gained a second `<Chip>` — "Mark posted"/"Mark as draft" (label flips with current status) — reversible, not one-way; matches `contracts-agent.ts`'s twin decision, see `progress-tracker.md`'s feature 23 entry for the full reasoning. The row wrapper changed from a single bare `<Chip className="mt-2.5">` to a `<div className="mt-2.5 flex flex-wrap items-center gap-1.5">` holding both chips — any future card needing more than one action chip should use this exact wrapper rather than stacking chips with individual margins. Failure renders a `mt-1.5 text-[11px] text-text-secondary` line below the chip row, matching `EventItem`'s existing plain-secondary-text error convention (no dedicated error/danger token exists yet — deferred to feature 25). **Bug caught only by live double-click testing:** the toggle's `isSubmitting` reset must happen unconditionally (both success and failure), not only on failure — this card keeps the same component instance across a refetch (same `key`), unlike `EventItem`'s Confirm/Discard whose parent block unmounts once `isProposed` flips false, so a success-only reset left the button disabled forever after one click.

---

### Chip

File: client/src/components/common/Chip.tsx
Last updated: 2026-08-19

| Property         | Class                                                                      |
| ---------------- | ----------------------------------------------------------------------------- |
| Background       | transparent default → `bg-pink-light` on hover                              |
| Border            | `border-border` default → `border-pink-mid` on hover                        |
| Border radius     | `rounded-full`                                                              |
| Text — primary    | n/a                                                                          |
| Text — secondary  | `text-text-secondary` default → `text-pink` on hover                        |
| Spacing           | `px-[11px] py-1`; extra margin (e.g. `mt-2.5`) passed in via `className`     |
| Hover state       | `hover:border-pink-mid hover:bg-pink-light hover:text-pink` (suppressed when disabled — see below) |
| Shadow            | none                                                                         |
| Accent usage      | pink on hover                                                               |

**Pattern notes:**
This is the extracted canonical chip button — `QuickChips.tsx`, `TrendsPage.tsx`'s empty state, and `ScriptCard.tsx`/`ScriptsPage.tsx`'s action chips all previously copy-pasted this exact className 4×; feature 11 consolidated them into this one component (flagged for extraction back in feature 10's `/code-review`, deliberately deferred to this feature per `build-plan.md`). It's a thin wrapper around a native `<button type="button">` — accepts all standard button props plus `children`, and merges an optional `className` onto the base classes (so call sites can add spacing like `mt-2.5` without forking the component). Any future quick-action/secondary button should use `<Chip>` directly instead of re-typing the className.

**2026-08-19 — disabled-state classes added (feature 14).** `disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border disabled:hover:bg-transparent disabled:hover:text-text-secondary` added to the base className — a plain `disabled` HTML attribute alone left the hover treatment still visually "live" on a disabled Chip. Added to the shared component (not a one-off override) since every existing call site passes no `disabled` prop today and is unaffected; any future Chip usage that needs an in-flight/disabled state (like `EventItem`'s Discard button) gets this for free rather than re-deriving it.

`useChatPrompt()` (`client/src/lib/useChatPrompt.ts`) was extracted alongside it — a one-line hook wrapping `navigate("/", { state: { prompt } })`, replacing the same 4 duplicated call sites (`TrendCard.tsx`, `TrendsPage.tsx`, `ScriptCard.tsx`, `ScriptsPage.tsx`). Not a visual pattern, so it has no table entry here, but any future "go to chat with a prefilled prompt" action should use this hook rather than calling `navigate` directly.

---

### CalendarGrid

File: client/src/components/calendar/CalendarGrid.tsx
Last updated: 2026-08-15

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | none on the grid itself (inherits page `bg-surface`) · today cell: `bg-pink-light` |
| Border            | `border-[0.5px] border-border` (nav chevron buttons only)          |
| Border radius     | `rounded-md` (day cells, chevron buttons)                           |
| Text — primary    | `text-text-primary` (default day number) · month label: `font-display text-[15px] text-text-primary` |
| Text — secondary  | `text-text-secondary` (weekday labels, 10px uppercase `tracking-[0.05em]`) |
| Spacing           | `gap-0.5` grid gap · `py-1.5` day-cell padding · `p-1` weekday-label padding |
| Hover state       | day cell: `hover:bg-surface-secondary` (non-today only)             |
| Shadow            | none                                                                 |
| Accent usage      | today cell: `bg-pink-light text-pink font-semibold` · event dot: `bg-pink` absolute-positioned `bottom-0.5`, centered |

**Pattern notes:**
Today's highlight reuses the exact `bg-pink-light text-pink font-medium`-family active-state triple from `Sidebar.tsx` (here `font-semibold` instead of `font-medium` to read as a day number, not a nav label) — confirms the project's one canonical "selected/current" treatment extends to calendar cells too. The event-dot indicator is always `bg-pink` regardless of the underlying event's own color (see `EventItem`) — the grid only signals "something is on this day," not what kind; color-coding is reserved for the event list. Month/today are computed from the real current date (`new Date()`), never hardcoded — this diverges from the static "June 2026" in `glam-ai.html`'s mock deliberately (confirmed during `/architect`). The prev/next chevrons render in the design's exact position and sizing but are `disabled` with `opacity-40` and no handler — real month navigation is deferred to feature 13; any future date-range feature should replace this rather than layering new state on top.

---

### EventItem

File: client/src/components/calendar/EventItem.tsx
Last updated: 2026-08-19

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | `bg-surface`                                                        |
| Border            | `border-[0.5px] border-border`                                      |
| Border radius     | `rounded-md`                                                         |
| Text — primary    | `text-text-primary` (title, 13px medium)                            |
| Text — secondary  | `text-text-secondary` (meta line, 11px — weekday/date/time/location; also the failed-action error line, see below) |
| Spacing           | `gap-2.5` dot/text gap · `px-3 py-2.5` card padding · `mt-0.5` title-to-meta gap · `mt-2` actions-row gap · `gap-1.5` between Confirm/Discard |
| Hover state       | none on the row itself; Confirm/Discard use their own button patterns (see below) |
| Shadow            | none                                                                 |
| Accent usage      | dot: `bg-pink` / `bg-coral` / `bg-success` / `bg-info` per event's `color` field, `h-2 w-2 rounded-full` · Pending badge: `bg-info-bg text-info` |

**Pattern notes:**
The four dot colors are drawn from the existing closed palette (`pink`, `coral`, `success`, `info`) rather than adding two new near-duplicate green/blue tokens to match the design mock's raw `#639922`/`#378ADD` — confirmed during `/architect` as a deliberate divergence from the mock's exact hex, keeping `ui-tokens.md`'s token set closed. `color` is a client-only mock field (the server `events` schema has no category/color column yet); feature 13 will need to decide how a real Google Calendar read maps to one of these four before this can go further than mock data. The meta line's "All day" vs. time-range formatting is derived (start at 00:00 + end at 23:59 → "All day"), not a stored flag — matches the mock's `.event-time` text exactly for both cases.

`rounded-md` (10px) here vs. `rounded-lg` (14px) on `TrendCard`/`ScriptCard` is **not** drift — it matches `glam-ai.html`'s own CSS exactly (`.event-item`/`.cal-day`/`.cal-nav button` all specify `var(--radius-md)`, while `.trend-card`/`.script-card` specify `var(--radius-lg)`). The design intentionally uses the smaller radius for list-row-style items and the larger one for grid-tile cards — any future list-row component (e.g. a DM row) should default to `rounded-md` unless the mock shows otherwise.

**2026-08-19 — Pending badge + inline Confirm/Discard actions added (feature 14).** When `event.status === "proposed"`, the title row gains a `bg-info-bg px-1.75 py-0.5 text-[10px] font-normal text-info rounded-full` badge reading "Pending" — this reuses `ScriptCard`'s neutral kind-badge shape/color verbatim, **not** the DM pink/green classification pair, since "pending" isn't a DM-classification meaning and `ui-tokens.md` reserves that pair. Below the meta line, a Confirm button (`rounded-md bg-pink px-3 py-1 text-[11px] text-white hover:opacity-85` — the canonical primary-button treatment, same family as `ChatPanel`'s send button) sits next to a `<Chip>` "Discard". Both disable (`disabled:cursor-not-allowed disabled:opacity-40`) while their own request is in flight — clicking either locks both buttons, since only one action should be possible on a given proposal at a time. On failure, a plain `text-[11px] text-text-secondary` line renders the server's error message beneath the buttons (no dedicated error/danger token exists yet — this matches the plain-secondary-text convention every other panel's "error" load-state already uses, ahead of feature 25's unified error-styling pass, rather than inventing a one-off color here). Any future inline-approval-on-a-list-row pattern (e.g. a future DM "Approve & send") should reuse this exact shape: badge + primary/secondary button pair + in-flight disable + plain-text failure line.

---

### ContractCard

File: client/src/components/contracts/ContractCard.tsx
Last updated: 2026-08-30

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | `bg-surface`                                                        |
| Border            | `border-[0.5px] border-border` (static — no hover state)            |
| Border radius     | `rounded-lg` (card) · `rounded-full` (status badge, action/toggle chips) |
| Text — primary    | `text-text-primary` (brand name, 13px medium)                       |
| Text — secondary  | `text-text-secondary` (12px deal-summary body, `leading-[1.65]`; also the toggle-failure error line, see below) |
| Spacing           | `px-4 py-3.5` card padding · `mb-2` header-to-body gap · `mt-2.5` body-to-actions gap · `gap-1.5` between the action/toggle chips · `mt-1.5` chip-row-to-error gap |
| Hover state       | none on the card itself; chips use the standard `Chip` hover, except the disabled "Download PDF" chip which suppresses hover entirely |
| Shadow            | none                                                                 |
| Accent usage      | status badge: `bg-info-bg text-info` (`px-1.75 py-0.5 text-[10px] font-normal rounded-full`), same label for both `draft`/`sent` values — colour does not vary by status |

**Pattern notes:**
This is a direct structural copy of `ScriptCard`'s shape — static (non-button) card, header row with a neutral badge on the right, body text, then a chip row — reused because a contract card has the same "no single obvious whole-card action" property `ScriptCard` was built around. The status badge deliberately does **not** distinguish `draft` from `sent` by colour (both use `bg-info-bg text-info`, differing only by label text) — confirmed during `/architect`, extending `ScriptCard`'s existing reasoning that the DM pink/green pair is reserved for DM classification only and every other panel's badge needs stays on the neutral `info` token rather than inventing a second meaning for `success`/`pink`.

The two action chips diverge from each other on purpose: **"Edit terms ↗"** is a normal `<Chip>` wired through `useChatPrompt()`, matching every other mock-era action chip in the app (`TrendCard`, `ScriptCard`) — it prefills chat with a bespoke per-contract prompt. **"Download PDF"** is the same `<Chip>` component but rendered `disabled` with no `onClick` and no tooltip — there is no real PDF to download until feature 20 builds `services/pdf.ts`, so this follows `CalendarGrid`'s prev/next-chevron precedent exactly (bare `disabled`, no explanatory `title`) rather than omitting the button, faking a download, or inventing a one-off self-explaining-disabled-control pattern. `Chip`'s existing `disabled:*` classes (added in feature 14) already cover this with no component changes needed.

**2026-08-22 — `/review` caught two precedent deviations, both fixed.** (1) `ContractsPage.tsx` originally had an empty-state branch guarding `MOCK_CONTRACTS.length === 0` — unreachable dead code against a fixed 3-item array, and a direct contradiction of the project's own settled precedent: `TrendsPage.tsx` shipped with no empty check in its mock-only feature (06), and feature 10's `/code-review` explicitly ruled that an empty-state branch belongs with real fetching, not mock-only UI. Removed; will be added back in feature 20 alongside the real fetch, same as trends/scripts. (2) The disabled "Download PDF" chip originally carried a `title` tooltip explaining why it's disabled — no other disabled control in the app (`CalendarGrid`'s chevrons) does this. Dropped to match `CalendarGrid` exactly; a self-explaining-disabled-control pattern, if wanted, is a deliberate app-wide decision for later, not a one-off addition here.

**2026-08-23 — real data wired in (feature 20); "Download PDF" un-disabled into a real link.** `contract.dealSummary`/`contract.editPrompt` (mock-only fields) are gone — the card now reads `contract.deal_summary` (real `ContractDoc` field) and derives the Edit-terms prompt from `contract.brand` instead of a bespoke per-item string, same pattern `TrendCard`/`ScriptCard` already use for real data. "Download PDF" is no longer `disabled` — it's now a real `<a href="/api/contracts/:id/pdf">`, since the PDF genuinely exists once feature 20's `services/pdf.ts` + GridFS landed. **New pattern, not yet a shared component:** because `Chip` only renders a `<button>` and a real file download needs an actual `<a>` (so `Content-Disposition: attachment` triggers a browser download instead of a client-side-router click), the anchor is styled with a literal `DOWNLOAD_LINK_CLASSNAME` string that duplicates `Chip`'s classes verbatim rather than extending `Chip` itself to polymorphically render as either tag. This is the second place in the codebase a chip-styled className exists outside `Chip` (the first being the 4 sites `Chip` itself was extracted from in feature 11) — if a third "chip-styled but must be a real `<a>`" case appears, that's the trigger to extract a shared link-chip variant, same threshold feature 11 used.

**2026-08-30 — reversible status toggle chip added (feature 23).** A third chip — "Mark sent"/"Mark as draft" (label flips with current status) — joins "Download PDF" and "Edit terms ↗" in the actions row; the row's className changed from a plain `flex gap-1.5` to `flex flex-wrap items-center gap-1.5` to hold three items cleanly (same wrapper `ScriptCard` adopted this feature for its own two-chip row). Reversible, not one-way — see `progress-tracker.md`'s feature 23 entry. Failure renders a `mt-1.5 text-[11px] text-text-secondary` line below the row, matching `EventItem`'s plain-secondary-text error convention. Shares the exact same `isSubmitting`-must-reset-unconditionally fix as `ScriptCard` (see its entry above) — same bug, same root cause, both cards fixed together.

---

### ConfirmDialog

File: client/src/components/common/ConfirmDialog.tsx
Last updated: 2026-08-23

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | scrim: `bg-backdrop/40` · dialog card: `bg-surface`                 |
| Border            | `border-[0.5px] border-border` (dialog card)                        |
| Border radius     | `rounded-lg` (dialog card)                                          |
| Text — primary    | `text-text-primary` (title, 13px medium)                            |
| Text — secondary  | `text-text-secondary` (message body, 12px, `leading-[1.55]`; also the failure-message line) |
| Spacing           | `p-4` dialog padding · `p-4` scrim padding (so the card never touches the viewport edge on small screens) · `mt-1.5` title-to-message · `mt-3.5` message-to-actions · `gap-1.5` between Cancel/Confirm |
| Hover state       | Confirm: `hover:opacity-85` (see Accent usage) · Cancel: standard `Chip` hover |
| Shadow            | `shadow-shell` (the same floating-card shadow the app shell itself uses) |
| Accent usage      | Confirm button: `bg-pink px-3 py-1.5 text-[11px] text-white rounded-md hover:opacity-85` — the canonical primary-button treatment, same family as `ChatPanel`'s send button and `EventItem`'s Confirm |

**Pattern notes:**
First real use of `--color-backdrop` for a confirm modal — the token was added in feature 04 specifically flagging "future confirm/approve modals (calendar add, DM send approval, contract review)" as its intended use, and this is that first modal. Built generically (`title`/`message`/`confirmLabel`/`onConfirm`/`onCancel`/`isSubmitting`/`error` props) so calendar-add and DM-send-approval can reuse it directly later instead of each inventing their own. No dedicated danger/destructive-action color was introduced for the Confirm button — it reuses the standard `bg-pink` primary treatment, consistent with `ui-tokens.md`'s closed palette and the same reasoning `EventItem`'s plain-secondary-text error line already established (no red/danger token exists yet, deferred to feature 25's unified error-styling pass). Carries `role="alertdialog"` + `aria-modal` (feature 28, where it can stack on a `Modal`). Clicking the backdrop closes the dialog (same as `Sidebar`'s mobile drawer) unless `isSubmitting` is true, in which case backdrop clicks are ignored so an in-flight request can't be dismissed mid-request.

---

### DocumentRow

File: client/src/components/documents/DocumentRow.tsx
Last updated: 2026-08-23

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | `bg-surface`                                                        |
| Border            | `border-[0.5px] border-border`                                      |
| Border radius     | `rounded-md`                                                         |
| Text — primary    | `text-text-primary` (source filename, 13px medium, `truncate`)      |
| Text — secondary  | `text-text-secondary` (meta line, 11px — upload date + chunk count) |
| Spacing           | `gap-2.5` row gap · `px-3 py-2.5` card padding · `mt-0.5` title-to-meta gap |
| Hover state       | none on the row itself; Delete uses the standard `Chip` hover        |
| Shadow            | none                                                                 |
| Accent usage      | doc-type badge: `bg-info-bg text-info` (`px-1.75 py-0.5 text-[10px] font-normal rounded-full`) |

**Pattern notes:**
A `rounded-md` list row, matching `EventItem`'s precedent (list rows use the design's smaller radius; grid tiles like `TrendCard`/`ScriptCard`/`ContractCard` use `rounded-lg`) — not drift. The doc-type badge reuses the same neutral `bg-info-bg text-info` pill every other non-DM badge in the app uses (`ScriptCard`'s kind badge, `ContractCard`'s status badge, `EventItem`'s Pending badge) — the DM pink/green pair stays reserved for DM classification only. Delete opens `ConfirmDialog` rather than acting immediately — this is the first destructive (hard-to-reverse) row-level action in the app, distinct from `EventItem`'s Discard (which only drops an unconfirmed proposal, not real stored data), so it does not reuse the bare inline-Chip-click pattern.

---

### UploadDocumentForm

File: client/src/components/documents/UploadDocumentForm.tsx
Last updated: 2026-08-23

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | form container: none (transparent) · file-input trigger: `file:bg-pink-light` · select: `bg-surface` |
| Border            | form container: `border-[0.5px] border-dashed border-border` · select: `border-[0.5px] border-border` |
| Border radius     | `rounded-md` (form container, file-input trigger, select, submit button) |
| Text — primary    | `text-text-primary` (select text)                                   |
| Text — secondary  | `text-text-secondary` (file-input placeholder text; also the failure-message line, same plain-secondary-text convention as every other panel's error state) |
| Spacing           | `px-3 py-2.5` form padding · `gap-2` row gap · `mr-2` file-trigger-to-filename gap |
| Hover state       | none on the file input/select; submit button: `hover:opacity-85`     |
| Shadow            | none                                                                 |
| Accent usage      | file-input trigger pseudo-button: `file:bg-pink-light file:text-pink` (mirrors the pink-light/pink pairing used elsewhere for a "soft" brand accent) · submit button: `bg-pink` white text, the canonical primary-button treatment |

**Pattern notes:**
The dashed border (`border-dashed`) is a new motif — no other container in the app uses it — chosen deliberately to read as a drop-zone/upload affordance since there's no existing "file upload" pattern to match and no design-HTML mock for this panel (same situation `ContractCard`/`ScriptCard` were already in). Any future upload control should reuse this dashed-border treatment rather than inventing a third variant. The native `<input type="file">` is styled via Tailwind's `file:` pseudo-element classes rather than a custom-styled trigger button + hidden input, since the plan didn't call for a bespoke drag-and-drop widget — the browser's own file picker is used, only re-skinned.

**2026-09-01 — `<select>` reconciled to `ui-tokens.md`'s documented Input spec (feature 25).** Was `px-2 py-1.5` with no focus state; now `px-3 py-2 focus:border-pink-mid`, matching `SettingsPage`'s `<input type="time">` exactly. This was the one concrete UI gap found during feature 25's audit — no other component's select existed to reconcile against when this was first flagged (feature 21), and none has been added since, so this closes that gap rather than deferring it further.

---

### Modal

File: client/src/components/common/Modal.tsx
Last updated: 2026-11-12

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | scrim: `bg-backdrop/40` · panel: `bg-surface`                       |
| Border            | `border-[0.5px] border-border` (panel); `border-b-[0.5px]` header / `border-t-[0.5px]` footer dividers |
| Border radius     | `rounded-lg` (panel) · `rounded-md` (close button)                  |
| Text — primary    | `text-text-primary` (title, 13px medium)                            |
| Text — secondary  | `text-text-secondary` (close icon default)                          |
| Spacing           | `p-4` scrim · `px-4 py-3` header/footer · `px-4 py-3.5` body · `gap-1.5` footer actions |
| Hover state       | close button: `hover:bg-surface-secondary hover:text-text-primary` (same as Topbar icon buttons) |
| Shadow            | `shadow-shell`                                                       |
| Accent usage      | none                                                                 |

**Pattern notes:**
The one content-modal primitive — scripts and contracts each compose their own body/footer inside it; do not build a per-panel overlay. Sits at `z-50`, one level under `ConfirmDialog`'s `z-[60]`, so a destructive confirm opened from inside a modal still stacks on top. Shares `ConfirmDialog`'s scrim and its `isBusy` rule: Escape, backdrop click and the close button are all ignored while a save is in flight. Rendered conditionally by its parent (open == mounted). Panel is `max-h-[85vh]` with a scrolling body so header/footer stay pinned. Behaviour is owned here, so no consumer re-implements it: portalled to `<body>` (backdrop clicks also `stopPropagation`, since React events bubble through portals); on open, focus goes to the first field in the body, else the panel (`focus:outline-none`); Tab/Shift+Tab are trapped; focus returns to the trigger on close; the key listener subscribes once and reads the latest close logic through a ref. The backdrop closes only when mousedown AND mouseup both land on it, so a text selection dragged out of the panel doesn't. With `isDirty`, Escape and a backdrop click open `ConfirmDialog` ("Discard unsaved changes?") instead of closing; while it's open it owns Escape and Tab and focus starts on Cancel. The close button and a footer Cancel are deliberate, so they close without asking. Errors go in the footer's `mr-auto` slot, replacing the hint: `role="alert"`, `text-[11px] text-text-primary`, so they stay visible however far the body is scrolled. Footer layout convention: a left-pushed (`mr-auto`) plain-secondary-text hint explaining a disabled action, then secondary `<Chip>`s, then the primary `bg-pink` Save button last.

---

### ScriptModal

File: client/src/components/scripts/ScriptModal.tsx
Last updated: 2026-11-12

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | inputs: `bg-surface`                                                 |
| Border            | `border-[0.5px] border-border` → `focus:border-pink-mid`            |
| Border radius     | `rounded-md`                                                         |
| Text — primary    | `text-text-primary` (field labels 11px medium; input text `text-xs`) |
| Text — secondary  | `text-text-secondary` (read-only values, `leading-[1.65]`, `whitespace-pre-line`; hint/error lines 11px) |
| Spacing           | `mb-3` between fields · `mb-1` label-to-field · `px-3 py-2` inputs  |
| Hover state       | Save: `hover:opacity-85`; chips use the standard `Chip` hover        |
| Shadow            | none                                                                 |
| Accent usage      | Save button: `bg-pink` white text (canonical primary button)         |

**Pattern notes:**
The input/textarea class string matches `ui-tokens.md`'s Input spec exactly (same as `SettingsPage`'s time input). View and Edit share one component (`mode` prop), so read-only values and editable fields line up. Manual Save reuses the existing `PUT /api/scripts/:id`. "Edit with AI" is disabled while there are unsaved changes, with a visible secondary-text reason beside it (per `ui-rules.md`'s disabled-controls rule — no tooltip), because the chat hand-off carries the saved script, not the form state. Hashtags are one `w-32` input per tag with a `×` chip and a "+ Add hashtag" chip (the deliverable-row pattern in a wrapping row), never a single string that gets re-split. A 409 disables Save and Edit with AI for the life of the modal. The chat edit session does the same through `ScriptEditBanner` (`isOutdated`): Save stays off until Discard, and the notice is kept apart from the per-message error; the banner's error line is `role="alert"`, `text-[11px] text-text-primary`, matching the modal footer. Edit-modal rules shared with ContractModal: snapshot the item on open as the dirty baseline (refetches don't move it), compare both sides through `lib/normalize.ts`, and wrap the fields in `<fieldset disabled>` while a request is in flight.

---

### ContractModal

File: client/src/components/contracts/ContractModal.tsx
Last updated: 2026-11-12

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | inputs: `bg-surface` · "Edited by you" badge: `bg-info-bg`          |
| Border            | `border-[0.5px] border-border` → `focus:border-pink-mid` (inputs)   |
| Border radius     | `rounded-md` (inputs, Save) · `rounded-full` (badge, chips)         |
| Text — primary    | `text-text-primary` (field labels 11px medium)                       |
| Text — secondary  | `text-text-secondary` (deal summary, grounding note, "From your documents"/"Not on file" markers, hints, errors) |
| Spacing           | `mb-3` between fields · `mb-1.5` between deliverable rows · `gap-1.5` row inputs |
| Hover state       | Save: `hover:opacity-85`; chips standard                             |
| Shadow            | none                                                                 |
| Accent usage      | "Edited by you" badge: `bg-info-bg text-info` `px-1.75 py-0.5 text-[10px] font-normal rounded-full` (neutral info pill — DM pink/green stays reserved); Save: `bg-pink` |

**Pattern notes:**
Per-field provenance marker: a hand-edited field shows the info badge and never also claims to be grounded ("edited wins"); an untouched field shows plain-secondary "From your documents" or "Not on file". Two separate actions on purpose — Save (terms only) and Save as PDF (disabled while terms are unsaved, with a visible hint) — and Save as PDF does not auto-download: the Download link just appears once `pdf_path` is set.

---

### ChipLink

File: client/src/components/common/ChipLink.tsx
Last updated: 2026-11-12

| Property         | Class                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Background       | transparent → `bg-pink-light` on hover                              |
| Border            | `border border-border` → `hover:border-pink-mid`                    |
| Border radius     | `rounded-full`                                                       |
| Text — secondary  | `text-text-secondary` → `hover:text-pink`                           |
| Spacing           | `px-2.75 py-1 text-[11px]`                                           |
| Shadow / Accent   | none / pink on hover                                                 |

**Pattern notes:**
`Chip`'s visual treatment on a real `<a>` (needed so `Content-Disposition: attachment` triggers a download). Extracted on the third chip-styled-anchor occurrence — the threshold `ContractCard`'s earlier note set — replacing its inline `DOWNLOAD_LINK_CLASSNAME` literal. Has no `disabled:*` classes (an anchor can't be disabled) — render it conditionally instead, as both call sites do when no current PDF exists.

---

**2026-11-12 — feature 28 changes to existing cards.** `ScriptCard`: the single "Edit ✎" chip that jumped to chat was replaced by **View** and **Edit ✎** chips that open `ScriptModal` (carousel gets neither); chat editing is now reached only through the modal's "Edit with AI". `ContractCard`: the "Edit terms ↗" chat-prefill chip is removed; a **View** chip opens `ContractModal`; "Download PDF" is now a `ChipLink` rendered only when `contract.pdf_path` is non-null (a terms edit clears it, so a stale PDF is never linkable). The status toggle chip and badge are unchanged.
