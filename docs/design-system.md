# Design System — Daily Spark

→ [CLAUDE.md](../CLAUDE.md)

Do not use Claude's default purples/ambers. Every color must come from this palette.

## Colors

Every colour comes from a variable in `style.css` `:root`, never a raw value (2026-12-10). That is what lets a theme
(dark mode) or a user's own palette change the whole app in one place.

### Colour tokens: three layers

1. **Palette:** the brand colours, as rgb channels with a solid twin built from them: `--primary` `#2D6A4F` (green),
   `--accent` `#40916C` (mint), `--secondary` `#FF9F1C` (orange, quick wins only), `--action` `#4A8C6E` (filled
   buttons), `--danger` `#C9504C`. A user palette changes only these.
2. **Derived:** worked out from the palette with `color-mix`, so a new palette brings its own pale tints and hovers:
   `--primary-light`, `--accent-light`, `--secondary-light`, `--action-hover`, `--secondary-deep` (amber text, the orange
   button) and its `-hover` / `-lift`, `--distraction-hover`. Browsers without `color-mix` get the old fixed values
   from the `@supports not` block right after `:root`.
3. **Roles:** what a colour is for. A theme re-points these.

| Role | Light value | For |
|------|-------------|-----|
| `--bg` | `#EEF2EE` | Page background, green-tinted for glass contrast |
| `--surface` | glass at 0.72 + `backdrop-filter: blur(20px) saturate(1.6)` | Cards |
| `--surface-solid` | `#FFFFFF` | Inputs, inline edit fields |
| `--glass-rgb` | white | Frosted panels, sheens, inset highlights |
| `--ink-rgb` | black | Dark washes on light surfaces: hovers, dividers |
| `--shadow-rgb` | black | Drop shadows |
| `--text` / `--text-muted` | `#1B4332` / `#6C757D` | Text |
| `--on-color` | white | Text and icons on a filled colour |
| `--grey-*-rgb`, `--placeholder` | greys | Quiet buttons, tracks, placeholders |
| `--scrim-rgb` | `20, 30, 25` | The dimmed page behind a modal |
| `--night`, `--night-deep-rgb` | `#1E2420`, `15, 22, 18` | Focus mode and the undo toast: dark in every theme |
| `--on-night-rgb`, `--night-shade-rgb` | white, black | Text, lines, glass and shadows on a night surface |
| `--accent-on-dark` | `#9FD8B8` | Mint on a night surface |
| `--success`, `--tile-*`, `--note-*-text`, `--peach-rgb` | | The done bar, icon tiles, warning-note text, the tour welcome's glow |

**Semantic ring tokens** (same token on ring, row background, badge, button): `--ring-distraction` `#F4A0A0` and
`--ring-distraction-light` (distractions), `--ring-quick` / `--ring-quick-light` (quick wins: the secondary colour).

**Content, not theme:** life-area colours are data. Users pick them, they're stored with each area, and they stay the
same in every theme: `js/core/palette.js` (with `DEFAULT_AREA_COLOR`, `ULTRA_FOCUS_COLOR`) and `--swatch-rainbow`.

**Writing a colour:**
- A solid colour is `var(--x)`.
- A translucent one is `rgba(var(--x-rgb), 0.5)`: the alpha says how see-through, and that reads the same in any theme.
- A translucent derived colour is `color-mix(in srgb, var(--x) 30%, transparent)`.
- Pick by role, not by look. White text on a green button is `--on-color`, not `--glass-rgb`, even though both are
  white today. Dark mode tells them apart.
- JavaScript uses the same variables (`'var(--text)'`, `rgba(var(--primary-rgb),0.25)`).

**Enforced:** `npm run check:colors` (`scripts/check-colors.mjs`, also in CI) fails on:
- a raw colour in `style.css` outside a `:root` rule;
- a hex or `rgb()` value in a JS string outside the life-area data files;
- any colour in `index.html`;
- a `var()` with no fallback naming a variable defined nowhere.

A theme block like `:root[data-theme="dark"]` counts as `:root`.

### Dark theme (2026-12-12)

`:root[data-theme="dark"]` in style.css, right after the colour-mix fallbacks. Palette "Evergreen night, green
halved" (the maintainer picked it from mock-ups): page `rgb(17, 21, 19)`, glass `rgb(31, 37, 34)`, text
`rgb(228, 234, 230)`, muted `#949E98`.

- **Only roles move**, plus the palette greens lifted (`--primary` `rgb(104, 196, 150)`) so green text and fills read
  on charcoal. `--action` stays a deep green: white text sits on it.
- **Inverted roles:** `--ink-rgb` is white (washes and dividers go lighter), `--glass-rgb` is the dark glass, pale
  tints (`--*-light`, tiles) mix toward the page instead of white, `--secondary-deep` is plain orange.
- **Shadows** are deeper and end in a faint light top edge (`--ink-rgb` 0.06) instead of a white sheen.
- **Component touches**, all in the same section: the background shapes dimmed (the drift wrappers, so the
  good-spell glow keeps its strength), a light rim on the card chips, the empty "+ hrs" pill, and white text on a
  green fill (What's new's "New" tag) moved onto `--action`.
- **Unchanged:** the night surfaces (focus mode, the undo toast) and life-area colours.
- **Rule for new code:** white text on a fill uses `--action`, never `--primary` (light on dark), and a highlight that
  must stay light on dark uses `--ink-rgb`, not `--glass-rgb`.

## Depth & Glass System

**Background:** `#EEF2EE` base + three blob divs inside a fixed `.blob-layer` container. Blobs use `radial-gradient` + a **static** `filter: blur(60px)`. No `background-attachment: fixed`.

Motion is split across two nested elements so drift and swirl never contend for `transform` — and so the expensive blur is rasterized once instead of every frame:

| Element | Owns | Notes |
|---|---|---|
| `.blob-layer` | visibility / display | Fixed, full-viewport. Single switch — hidden via `html.focus-fullscreen-open` (visibility, keeps textures warm), and `display: none` via `html.no-blobs` when the user turns shapes off in Settings → Appearance |
| `.blob-drift` | JS drift `transform` | Zero-size, never painted. `_writeBlob` writes `translate3d()` here on each physics step |
| `.blob` | CSS swirl `transform` + `opacity` | The painted blob; static blur, resting `opacity: 0.88` |

**Performance rules (do not regress):**
- Never animate `left`/`top`/`filter` on a blob — only `transform` and `opacity` are compositor-only. Animating the blur re-rasterizes three half-viewport gaussian blurs per frame.
- The drift loop runs physics at ~24fps (`DRIFT_FPS`) inside a rAF loop, catches up by at most 2 steps after a stall, and pauses on `document.hidden`, during focus fullscreen, during a swirl, and under `prefers-reduced-motion`.
- Drift is slow, wandering arcs (an oscillating turn rate plus soft edge repulsion), never a straight-line bounce. Keep it ambient: the background should never draw the eye. The motion model is in [architecture.md](architecture.md) § Module internals → Background blobs.
- Swirl keyframes express their "brighten" beat with `opacity` (0.88 → 1), replacing the old `filter: brightness()`.
- Don't add `will-change` to the other `backdrop-filter` elements — layer promotion is deliberately limited to the blobs.

**Cards (`.card`):**
- `rgba(255,255,255,0.72)` + `backdrop-filter: blur(20px) saturate(1.6)`
- Asymmetric border: white top/left, dark bottom/right — simulates top-left light
- Three-layer shadow: contact + diffuse + colored glow + `inset 0 1px 0` highlight
- Hover: `translateY(-2px)`

**Task rows / backlog items / journal entries:**
- `rgba(255,255,255,0.82)` — more opaque so they read as floating inside cards
- Never fully transparent — double-blur looks muddy

**Card backgrounds by type:**
- Most cards: frosted glass `rgba(255,255,255,0.72)`
- Progress: `linear-gradient(160deg, rgba(232,232,232,0.75), rgba(255,255,255,0.65))`

**A card says its title and nothing else** (maintainer, 2026-12-16: "a quieter Today"). No subtitle under the
title, no banner above the cards, no explanatory sentences; titles are short (Top 5, Done today, Progress, This week,
Journal). Don't add a line that restates what the card already shows.

**Folding cards** (`js/ui/card-fold.js`, style.css § Folding cards): every card folds to one **slim row**: no padding
of its own, a 36px round icon tile in the card's ink, the title at `--fs-body` 600, what's inside in a few muted words
("3 left"; `--fs-small`), and a 32px muted caret on the right (a + on an empty card, where a tap starts adding); the
whole row is the button. 5 to Avoid, Journal, Backlog and This week fold by themselves while empty; any card folds by
hand (maintainer, 2026-12-28) with the caret in its top right corner: 44px to tap, plain until hovered, in line with the
row's. Two slim rows in a column sit 16px apart (no chip sticks out above them). The card's drag handle stays, left of
the caret in both.

## Buttons — Liquid Glass Pattern

```css
background:
  linear-gradient(180deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.04) 50%, rgba(0,0,0,0.1) 100%),
  <base-color>;
```

| Variant | Base | Used for |
|---------|------|----------|
| `.btn-primary` | `#4a8c6e` | Add goal, start day, export backup |
| `.btn-secondary-orange` | `#c87d20` | Quick wins actions |
| `.btn-distraction` | `#a85058` | Add distraction |
| `.btn-ghost` | `rgba(140,148,156,0.25)` | Start fresh, Maybe Later |

- Add buttons: icon-only, 42×42px
- Hover: `translateY(-1px)`, shadow deepens
- Active: `translateY(1px)`, shadow compresses
- Small pills (promote, demote, expand): `rgba(150,155,160,0.18)` + blur, 20px radius
- Delete (`.task-delete`): fades in on row hover, red tint on hover

## Glass Text

No longer used on Today (2026-12-23): the clock is plain `--text` on the garden's sky, and the app title is for screen
readers only. Requires `font-weight: 800`.

```css
background: linear-gradient(160deg, rgba(27,67,50,0.9), rgba(45,106,79,0.65), rgba(64,145,108,0.5));
-webkit-background-clip: text;
background-clip: text;
-webkit-text-fill-color: transparent;
filter: drop-shadow(0 1px 0 rgba(255,255,255,0.7)) drop-shadow(0 2px 6px rgba(45,106,79,0.18));
```

Never combine with `text-shadow` — incompatible with `background-clip: text`.

## Type scale (2026-12-08)

**Four text sizes, on every screen.** Each is a variable in `:root` (style.css). Pick one, never a raw value:

| Variable | Size | For |
|---|---|---|
| `--fs-label` | 12px (0.75rem) | labels, counts, captions, section headers |
| `--fs-small` | 14px (0.875rem) | secondary text, buttons, meta, life-area names |
| `--fs-body` | 15px (0.9375rem) | task names, body text |
| `--fs-title` | 18px (1.125rem) | card titles |

**Display text is the only exception:** the clock, focus-mode timers, big stat numbers and emoji icons are
set where they're used, at 1.3rem (about 21px) and up.

**Why:** by December 2026 the stylesheet had 43 font sizes, some only 0.3px apart, down to 9px. Life-area names in the
sidebar were 12px beside 15px task names, and their task counts were 9.9px, too small to read on a
phone. All 200 text declarations were mapped onto the scale (under 0.79rem → label, under 0.91rem → small, under
1.06rem → body, under 1.3rem → title). Two of the sidebar's sizes were also bumped by hand: names went up a step.

**Enforced:** `npm run check:type-scale` (`scripts/check-type-scale.mjs`, also in CI) fails on any raw `font-size`
below 1.3rem. The only allowed raw value is the 16px `!important` on text fields for touch screens (see § Touch). The
phone suite (`test-touch.mjs`) also fails if any text on the page or in the sidebar renders below 12px. Sizes set from
JavaScript (the drag ghost, the confirm dialog's buttons) use the same variables.

**Adding text:** use the smallest step that reads comfortably. If nothing fits, that's a design question for the
maintainer, not a new raw size.

## Guardrails

- **Typography:** Plus Jakarta Sans → system-ui fallback. Sizes come from the type scale (above), never raw values.
- **Radii:** 16px cards · 12px buttons/inner · 8px small · 20px pills
- **Shadows:** always 2–3 layers + `inset 0 1px 0` highlight. Never a single flat shadow.
- **Icons:** Phosphor, every one from the sprite `icons.svg` (§ Icons). **No emojis anywhere** (maintainer, 2026-12-15), life areas included; the ones left are being replaced (NEXT.md). Drag handles use `DotsSixVertical`.
- **No Apple SDK** — glass is pure CSS (`backdrop-filter` + gradient sheen). No external libs.
- **Colours:** from a token (§ Colour tokens), never a raw value. A new colour is a new role in `:root` first.

## Touch

**Decide layout by screen width, interaction by input.** `@media (max-width: 800px)` for layout; `@media (hover: none)` for anything that depends on hovering. Never hide an action behind hover without a touch path: on touch screens row actions live in the ⋯ menu (`js/ui/row-menu.js`, a bottom sheet following the modal rules below). Touch targets are at least 36px, ideally 40px or more.

**Button sizes in modals on touch screens: three, no more.** Actions (what the modal is for: Save, Begin, Skip, Start my day, Export): **48px** tall. Chips and in-card buttons (time chips, focus-tool buttons, shared-task chips, hour steppers): **40px**. Close ✕: **40px**. One rule in style.css § "One button size in every modal" enforces it across `.btn` and focus mode's own pill classes; a new modal button class must be added to that list. The ⋯ menu's rows (52px) are list rows, like an iOS action sheet, and keep their size. Found 2026-12 on a real phone: the modals had grown six heights (24–64px) for the same job. Desktop sizing is unchanged.

**Phones are dense, desktop is spacious** (2026-12-08). On a computer (≥801px) a Top 5 task is **one line**: name, hours,
slider, %, life area; the play button in front, the drag handle in the row's left padding, the hover buttons floating on the gap above the row
(`.task-row-tools`, a solid pill) so they take no room. On ≤800px: cards are padded 22px (top, for the floating chip)
× 14px × 16px; cards and columns are 30px apart; a task row is 12px × 14px. A task is two lines: the name (with ⋯),
then hours chip + slider + % + life area on **one** line. There is no "Progress" word (the slider has an
`aria-label`; gone everywhere since 2026-12-16), and Done Today's Reopen is icon-only (↻, `aria-label`), so names keep their width. A phone rule once
stacked a task's controls in a column, 214px+ per task. `test-touch.mjs` § density guards all of this.

**Text fields are 16px on touch screens** (one `!important` rule in style.css § PHONE & TOUCH). iPhone Safari zooms the whole page into any field smaller than that the moment it's tapped.

**Swipe for the sidebar drawer** (`js/ui/swipe.js`). Phones only: the ≤800px layout and `(hover: none)`. Swipe right to open, left to close.

- **Where:** a swipe-open may start anywhere in the **left 40%** of the screen. Not edge-only: iPhone Safari takes a swipe from the very left edge for "back" and a page can't stop it, so an edge swipe would fight the browser. A swipe-close starts anywhere on the open drawer or the scrim.
- **Direction is decided after 10px.** If it's vertical (|dy| > |dx|), or the wrong way, the whole gesture is ignored, so page and drawer scrolling are untouched. All listeners are passive; nothing can delay a scroll.
- **It follows the finger:** the drawer tracks with `translateX` and the scrim fades in proportionally (`.sidebar-swiping` turns the transition off meanwhile). On release it settles open past **35%** of its width, or on a **flick** (over 0.5 px/ms, measured over the last 100ms, so a finger that stopped before lifting isn't a flick); otherwise it snaps back. A flick the other way cancels even past 35%.
- **Never starts on:** range sliders (`.progress-slider`, any `input`), text fields, selects, contenteditable, drag handles, the drawer's draggable backlog rows, the dock bar (`#dock-bar`: a swipe there belongs to its buttons), anything that scrolls sideways, anything in a `.modal-overlay` (the ⋯ sheet, focus mode), or while any modal is open.
- **During the tour** it only opens, and only on the step that highlights `#dock-areas-btn` (the dock bar's Areas); it never closes the drawer, so a stray swipe can't send the life-areas step back to "open it".
- **Reduced motion:** no tracking; the swipe is judged on release and the drawer opens or closes.

**A full-screen overlay with text fields must fit above the keyboard.** iOS doesn't shrink `position: fixed` elements when the keyboard opens, so their lower part hides behind it. Call `fitToVisibleViewport(overlay)` (`js/ui/keyboard-fit.js`): it sizes the overlay to `window.visualViewport` and scrolls the focused field into view. The overlay must be its own scroll area (`overflow-y: auto`; the base `.modal-overlay` is `overflow: hidden`), and anything pinned inside it with `position: fixed` breaks if an ancestor keeps a `transform`. Focus mode is the one user today.

## Dock (2026-12-10)

The way around the app: Today, History, Garden, and + to add anything (`js/ui/views.js`, `js/ui/add-sheet.js`; features.md §
Today, History and the dock).

**Desktop: the rail is the dock.** Its width stays `--sidebar-rail-w` (52px). From the top: Today, History, Garden (36px
`.dock-btn`, icon only, tooltip like the area icons), **+** (the same size, the one filled button on the rail: the
liquid-glass `--action`), a 22px hairline, then the rail as it was (sidebar toggle, area icons, Settings pinned to the
bottom). The view you're on is a quiet glass tile (`aria-current="page"`), not a loud fill.

**Phones (≤800px): a bar along the bottom** (`#dock-bar`), replacing the round drawer button: **Today · History · + ·
Garden · Areas**, each a column of icon and `--fs-label` label, at least 44px each way. **The + is the phone's way
to add** (2026-12-12; the cards' `.add-task-row` is hidden at the same width): a softly rounded square in the middle
(`--dock-add-size` 60px, `--dock-add-radius` 22px) standing about 12px above the bar, no visible label
(`aria-label="Add"`). History: a 58px circle rising half out of the bar (too round, too much), then a 52px square
with 16px corners (too small and sharp; maintainer, 2026-12-14/15). Five items keep it centred. **Height:** a row
of buttons (`--dock-bar-h`, 72px) and under it a foot (`--dock-bar-foot`: the safe area where the browser gives
one, never under 22px) so the labels stay clear of the iPhone's swipe-up bar; the sides are padded clear of the
rounded corners. `--dock-bar-total` is both, and the page's bottom padding and the phone undo toast clear it.
Solid `--surface-solid` with a hairline on top. The current view gets a 60×32 pill behind its icon, the label
under it. **The page is never under it:** `#main-content` has a bottom padding of the bar's height + the safe
area + 20px (test-dock.mjs checks the last card and the footer end above the bar). z-index 98: under the drawer's
scrim (99) and the drawer (100), so an open drawer covers it, and under every modal. The undo toast
clears it (keep its `bottom` above `--dock-bar-h`).

**The + sheet.** A `.modal-overlay` (§ Modals) at z-index 2100. Desktop: a 420px panel beside the rail, level with the +
(`--add-sheet-top` from JS), on a light scrim. Phones: a bottom sheet (20px top corners, safe-area padding), like the ⋯
menu. Six tiles in two columns, each an icon tile in its card's tint, a label and a one-line hint. Escape or the ✕
closes it and returns focus to the +. **Opened from the phone's dock** (2026-12-12): the sheet covers the bar, so a
collapse button (`.add-sheet-collapse`, the + turned to ✕) sits exactly where the + was, and the header's ✕ goes; an
accidental open closes with a second tap in the same place. The sheet leaves room for it under the tiles.

**Motion:** the sheet slides in (0.18–0.22s) and the hover lifts are off under `prefers-reduced-motion`; a view switch
has no animation at all.

## Modals

**Design rule: while a modal is open, the page behind it is inert.** No background
scrolling, no background clicks, no global shortcuts mutating background state.
A modal asks for the user's full attention — the calm way to do that is to quiet
everything else, not compete with it.

How it's enforced (every new modal must follow this):

1. Give the overlay the shared class **plus** its own: `overlay.className = 'modal-overlay my-new-overlay'`.
2. Append the overlay directly to `document.body`; close it by removing the overlay element.
3. That's it — a `MutationObserver` in app.js pins the page (`js/ui/scroll-lock.js`: `body` goes `position: fixed` at the current scroll offset, restored on close, because iPhone Safari ignores `overflow: hidden` for touch scrolling) and toggles `modal-open` on `<html>`
   (`overflow: hidden` on the root kills page scroll; on `body` alone Chromium
   still wheel-scrolls the viewport) whenever any `.modal-overlay` enters or
   leaves the DOM, so every open/close path is covered automatically.
4. The base `.modal-overlay` rule supplies `position: fixed; inset: 0` (backdrop
   swallows clicks) plus `overflow: hidden; overscroll-behavior: contain` so
   wheel/touch over the modal never chains to the page. Overlays still declare
   their own backdrop tint/blur/z-index. A modal taller than the viewport needs
   its own `max-height` + `overflow-y: auto` — all current modals have this.
5. Auto-focusing an input inside a modal must use
   `input.focus({ preventScroll: true })` — programmatic focus scrolling bypasses
   `overflow: hidden` and would jump the page behind the modal.
6. Global keyboard shortcuts (e.g. Cmd+Z undo) must bail early via `isModalOpen()`.

Scrolling *inside* a modal (e.g. day-transition checklist) is unaffected — only the
page behind it locks.

**Sub-dialogs inside a fullscreen overlay** (e.g. the focus-mode idle check): render
them as an absolutely-positioned scrim *inside* the existing `.modal-overlay`
(`position: absolute; inset: 0` + blur), not as a second body-level overlay — they
inherit the modal lock automatically and stack correctly. See `.focus-idle-scrim`.
The one exception is the **shared task modal** (`openTaskDetailModal`), reused
from focus mode's "Remembered something?" card: it is a general-purpose dialog,
so it stays body-level and stacks above the focus screen by z-index (9500 vs
1200) rather than being rebuilt inside it.

**One task modal, themed — not copied.** `openTaskDetailModal(initial, onConfirm)`
serves Top 5's +, the backlog's + and focus mode. Callers vary it through
`initial`: `title` (e.g. "Add to Backlog"), `theme: { accent, dark }`, and (2026-12-10, for 5 to Avoid)
`placeholder`, `confirmLabel` and `hideRepeatable`.
`accent` is any CSS colour and sets `--modal-accent` (primary button, toggle,
focus ring); `dark` adds `.task-modal--dark`, the same modal recoloured for dark
surroundings and tinted with the accent. Focus mode passes `dark` plus its live
session colour (so Ultra Focus's gold carries through). With no `theme` the
modal looks exactly as before. Add a new look as another `theme` field, never a
second modal.

## Tour (first run, 2026-12)

`js/ui/tour.js`, style.css § TOUR.
- **Layering:** the step layer sits at z-index 9800 and the welcome/finish at 9801. That's above every modal (they reach 9600) so a step can point into one, and below the one-active-tab overlay (10000). A new modal above 9600 would hide the tour's card: keep modals below 9800.
- **Spotlight:** the target gets a 2px mint outline (`.tour-target`, offset 4px), and a borderless ring around it casts a 9999px shadow that dims the rest at `rgba(20,30,25,0.45)`. Four transparent `.tour-blocker`s around the target take every other tap. The ring sits outside the layer at z-index 9799 (just under the card), absolute for on-page targets and fixed for targets in fixed windows, and is never transitioned: animating its position made it trail and stretch during a scroll. While typing, the dimming and blockers drop away (`.tour-typing`).
- **Coach card:** solid white, 18px radius. On a phone, pinned to the top or bottom edge of the *visible* screen (above the iOS keyboard), whichever side of the target has more room. Above 800px wide, 360px and floating 18px beside the target (`.tour-card-float`), or beside the pop-up window that contains it. A highlighted task row shows its hover-only buttons. Progress is a slim bar, not "4 / 22". On explain-only steps the ring takes the tap and moves on. Its text is **one short sentence** (aim for 80 characters, 2026-12-15). In a tall window (the task window, the time window) point at a part of it, never the whole: on a phone the card then covers the window's buttons.
- **Welcome/finish:** full screen, the app's soft green-and-amber wash at 96%, centred text, a 48px primary button and a quiet text button. Copy is calm and philosophical, never salesy.

## Settings window

A window with pages (maintainer, 2026-12-15; option A of the mock-ups, like iPhone and Mac Settings). A computer:
880×620 at most, a 230px panel on the left (`.settings-nav`, a faint ink wash) with the pages, the current one a
`--primary` pill (`aria-current="page"`), and the version at its foot; the page on the right (`.settings-body`),
its settings in **grouped cards** (`.settings-card`, `--surface-solid`, 16px corners, hairlines between rows) under
small uppercase group labels. A setting's name is `--fs-body` 600, its hint `--fs-small` muted; the control sits
on the right. A phone (≤800px): full screen on `--bg`; the panel becomes a list in one card (tinted icon tiles,
chevrons), and a page opens over it with a `--primary` "‹ Settings" back link; the theme switch and button rows
put their controls under their words, full width.

**A search picker** (Your city, 2026-12-16): the card's row shows the current choice as a `.settings-value` beside a
ghost button; under it, in the same card, a `.cat-modal-input` search and its results **in place** below (not a
floating popup, so nothing hangs off a phone's screen): a `--surface-solid` list, rows with the name in `--fs-body` 600
and a muted detail on the right, the marked one in a `--primary` tint (`aria-selected`, `aria-activedescendant` on the
input). Escape clears the search before it closes the window.

## Icons

Every icon is a `<symbol>` in **`icons.svg`** at the root (maintainer, 2026-12-15; before, ~60 were pasted inline
per use and the dock's were hand-drawn). Symbols are **Phosphor Icons v2.1.1** (MIT), copied verbatim from
`@phosphor-icons/core` `assets/<weight>/<name>.svg`, and named after the file: `x`, `caret-left`, `sun-bold`,
`gear-six-fill`. There are no exceptions (the last, the nudge banner's drawing, went with the banner on
2026-12-16).

- **In JS:** `icon(name, size)` from `js/ui/icons.js` returns the markup (`fill: currentColor`, `aria-hidden`; the
  button around it carries the name).
- **In HTML:** `<svg class="icon" width="20" height="20" fill="currentColor" aria-hidden="true"><use
  href="icons.svg#sun-bold"/></svg>`.
- **Weights:** regular for small inline actions (close, carets, trash, drag handles); **bold** for the dock and
  the + sheet (they match the old 1.8px lines at 20px); **fill** for Settings' page icons.
- **The dock:** Today `sun-bold`, History `calendar-blank-bold`, Garden `flower-lotus-bold`, + `plus-bold`, Areas `plant-bold`, Settings
  `gear-six-bold`. **The + sheet:** Start focus `play-fill`, Task `target`, Done `check-circle`, Distraction `prohibit`, Backlog `archive`,
  Win `sparkle`, Lesson `lightbulb` (all bold), each in its tile's ink (`--tile-blue-ink`, `--tile-lilac-ink`, or
  the card's role colour). **The cards' badges** (`.card-chip`) use the same icons and inks (except Top 5's target, red like the dart
  it replaced: `--danger`), plus `chart-bar` for
  Progress, `calendar-blank` for the week, `notebook` for the journal. **Focus mode:** the moods and the
  how-did-it-go choices (hourglass, brain, mountains, phone, battery, sparkle / target, waves, wall, spiral; a
  pencil for "Something else"), the tools (lightbulb, wind, leaf, note-pencil, link), the phone boxes
  (note-pencil, flower-lotus) and Ultra Focus's `fire-fill`. **The journal:** trophy / book-open per session,
  fire for ultra, moon for an overnight session.
- **Life areas** (2026-12-15): each area wears one of 48 curated icons (`AREA_ICONS` in `js/core/area-icons.js`),
  always in **duotone** (`AREA_ICON_WEIGHT`: an outline over a 20% tint) and in the area's own colour, via
  `areaIcon(cat, size)` / `areaLabel(cat, text)` in `js/ui/area-icon.js` (`.area-icon`; on dark, 22% of `--text`
  is mixed in so deep colours like Career's green still read). Duotone was picked from a side-by-side of all four
  weights at 14–26px: fill read heavy, regular thin beside text. The pickers (new area, the pencil's inline edit)
  share `buildIconGrid`: every icon in its suggested colour, the current one on a soft ringed tile, a radio group.
- **The app's mark** (`day-by-day-mark`, 2026-12-22) is the sprite's one drawing that isn't Phosphor: a D on its flat side
  is a sun on the horizon, with a leaf in it. It sits at the sidebar's foot (the rail; beside the name in the phone drawer).
- **Adding one:** copy its `<path>` from phosphoricons.com (or the package) into a new `<symbol id="name"
  viewBox="0 0 256 256">`. `npm run check:icons` fails on an inline icon, on a name the sprite lacks, on a
  symbol nothing uses, and on any emoji in the app's code (comments aside; a line marked `emoji-ok:` is let through: the
  old-emoji map in `js/core/area-icons.js`, which reads old data).
  The progress rings and the favicon are drawings, not icons, and stay inline.

