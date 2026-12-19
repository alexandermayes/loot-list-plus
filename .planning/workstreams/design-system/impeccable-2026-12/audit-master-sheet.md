# Impeccable audit: Master Sheet

Route: `/master-sheet` (Rankings view, Raid mode, candidate dialog, award form)
Date: 2026-12-16 · Impeccable 4.13.16 · branch `ux/overhaul-2026-12`
Method: measured in a real browser against the local stand-in database (seeded guild, 238 items), at 1440 and 390 wide, light and dark. Each claim is marked **O** (observed in the browser), **C** (read in the code) or **I** (inferred).

"Before" is the branch at `a25aab1b`, when the Impeccable step started. "After" is `36ab51ae`, with the three Master Sheet fix commits.

## Audit Health Score

| # | Dimension | Before | After | Key finding |
|---|-----------|--------|-------|-------------|
| 1 | Accessibility | 2 | 2 | Every Raid mode row nests a link inside a button (238 rows). The score popover opens on hover only |
| 2 | Performance | 2 | 2 | Raid mode renders all 238 item cards at once: about 4,000 nodes and 486 controls on a phone |
| 3 | Theming | 3 | 3 | Tokens throughout. Three text styles fall under 4.5:1 |
| 4 | Responsive Design | 1 | 3 | Raid mode was 420px wide on a 390px phone with every row overlapping. Now 390px, no overlap |
| 5 | Implementation Integrity | 2 | 3 | Detector clean on this route. One 2,134-line component carries the whole page |
| **Total** | | **10/20** | **13/20** | **Acceptable (significant work needed)**, up from the bottom of the same band |

## Implementation Integrity Verdict

**Pass, with one structural debt.** The Master Sheet reads as this product and no other: bracket scores, tie marks, trial marks, kill order and Wowhead links are all specific to a loot list. The bundled detector reports 0 findings on `app/(app)/master-sheet` before and after (O). The colours come from DESIGN.md tokens; the only two literal colours in the folder are a grey fallback for a missing class colour (C).

The debt is `MasterSheetContent.tsx`: 2,134 lines, 29 state values and 10 effects in one component (C). Loading, filtering, export, the award flow and the layout all live there. This is why a failed load can still show as "No rankings yet" (finding 4): the error state and the empty state share one branch.

## Executive Summary

- Audit Health Score: **13/20** (Acceptable), from 10/20.
- Open issues: **0 P0, 5 P1, 5 P2, 2 P3**. Fixed in this pass: 1 P0, 4 P1, 3 P2.
- Most important open issues:
  1. Raid mode rows nest a link inside a button, 238 times (P1).
  2. The score popover and its "Why?" entry work with a mouse only (P1).
  3. A failed load is shown as an empty sheet (P1).
  4. Raid mode renders every card at once (P1).
  5. White text on the orange accent fill is 2.5:1. This pairing is set in DESIGN.md (P1, owner).
- Next steps: `/impeccable harden` for the load error, then `/impeccable adapt` for the hover-only popover and small targets, then `/impeccable optimize` for Raid mode.

## Detailed Findings by Severity

### Fixed in this pass

- **[P0] Raid mode could not be read on a phone.** `RaidModeView.tsx`. The page was 420px wide on a 390px screen and all 238 rows overlapped their own text (O). Now a stacked card per item below `sm`: 390px wide, 0 of 238 overlap, in both themes (O). Commit `7d861ad2`.
- **[P1] Award was hover-only and off-screen on a phone.** `ItemCandidateModal.tsx`. The button appeared on row hover and sat 390px to the right of a 372px view (O). Now always visible and pinned to the right edge; the table still scrolls sideways under it, 376px (O). Commit `769ffee6`.
- **[P1] Edit priority covered Close on a phone.** Same file. The two controls overlapped by 15px (O). Edit priority now sits under the title, 210px clear (O). Commit `769ffee6`.
- **[P1] The award prompt had no Cancel on touch.** Same file. Escape was the only way out (C). A Cancel button now sits beside Confirm award (O). Commit `769ffee6`.
- **[P1] A page 2,411px wide at 1440.** `TrialMark`. The mark's hidden text was positioned against an ancestor outside the sideways scroller (O). This was introduced earlier in this same session by `5437bef2` and is fixed by `e1876ca8`; it never left the branch.
- **[P2] Ties were not marked in Raid mode.** Raiders sharing the top score looked like first and second (O). Both now carry a filled "tied" mark, 10.02:1 in both themes (O). Commit `7d861ad2`.
- **[P2] Rows nobody ranked used the error red.** `BossSection.tsx`. Now a neutral tint; muted text on it measures 4.70:1 to 4.87:1 (O). Commit `36ab51ae`.
- **[P2] Collapse state was not announced; the phone header took half the screen.** `BossSection.tsx`, `RaidTierHeader.tsx`, `MasterSheetContent.tsx`. `aria-expanded` added, decorative icons hidden, phone title shortened (C, O). Commit `36ab51ae`.

### Open

- **[P1] Link nested inside a button in every Raid mode row**
  - **Location**: `RaidModeView.tsx:119` (`role="button"` row containing the Wowhead item link)
  - **Category**: Accessibility
  - **Impact**: A screen reader announces one control and may hide the other. axe reports `nested-interactive` on 238 rows and `target-size` on 238 item links (O).
  - **WCAG/Standard**: 4.1.2 Name, Role, Value; 2.5.8 Target Size (Minimum)
  - **Recommendation**: Make the row a plain container. Put the "open candidates" action on a real button that covers the row's text area, and leave the item link as a sibling.
  - **Suggested command**: `/impeccable harden`

- **[P1] Score popover and "Why?" are mouse-only**
  - **Location**: `BossSection.tsx:484` (`onMouseEnter` opens the popover), `BossSection.tsx:336` and `:530` ("Why?" is a 30x17px span)
  - **Category**: Accessibility / Responsive
  - **Impact**: On touch and by keyboard nobody can see how a score was made up, which is the page's main explanation.
  - **WCAG/Standard**: 2.1.1 Keyboard; 1.4.13 Content on Hover or Focus; 2.5.8 Target Size
  - **Recommendation**: Open on focus and on tap as well, close on Escape, and make "Why?" a button of at least 24px.
  - **Suggested command**: `/impeccable adapt`

- **[P1] A failed load shows "No rankings yet"**
  - **Location**: `MasterSheetContent.tsx:2044`
  - **Category**: Implementation Integrity
  - **Impact**: An officer on a bad connection is told the guild has no rankings (C). The project rule is "failed is not empty".
  - **Recommendation**: Give the load its own error state with a retry. It touches data loading, so it wants its own tested change.
  - **Suggested command**: `/impeccable harden`

- **[P1] Raid mode renders every card at once**
  - **Location**: `RaidModeView.tsx:90` (`filteredItems.map`, no windowing)
  - **Category**: Performance
  - **Impact**: About 4,000 nodes and 486 controls on a phone for 238 items (O). The Rankings view already windows its sections (`VirtualizedMasterSheet.tsx`, from 10 sections up), Raid mode does not (C). Slower first paint and scrolling on a mid-range phone is inferred, not measured (I).
  - **Recommendation**: Window the list, or render one boss at a time behind the boss picker.
  - **Suggested command**: `/impeccable optimize`

- **[P1] White on the orange accent fill is 2.5:1**
  - **Location**: the Export button and every other `bg-accent` control; tokens `--accent` and `--accent-foreground` in DESIGN.md
  - **Category**: Accessibility / Theming
  - **Impact**: 14px white text on `#ff8000` measures 2.51:1 in the dark theme (O).
  - **WCAG/Standard**: 1.4.3 Contrast (Minimum)
  - **Recommendation**: None applied. The pairing is a DESIGN.md decision and is protected in this work. The owner decides whether accent controls get a dark label or a darker fill.
  - **Suggested command**: `/impeccable colorize`

- **[P2] Two faded text styles under 4.5:1**
  - **Location**: `BossSection.tsx:331` and `:509` (`text-muted-foreground/70`, the lead "+1.75": 3.65:1), `BossSection.tsx:248` (`text-muted-foreground/60`, the boss quote: 2.89:1)
  - **Category**: Theming
  - **Impact**: The lead margin is real information at 11px (O).
  - **WCAG/Standard**: 1.4.3
  - **Recommendation**: Use `text-muted-foreground` at full strength for the lead. The quote is decoration and can stay or go.
  - **Suggested command**: `/impeccable polish`

- **[P2] Small targets across the sheet**
  - **Location**: item links (18 to 20px tall), remove buttons (22px), checkboxes (16px)
  - **Category**: Responsive
  - **Impact**: 82 to 84 targets under 24px in Rankings, about 240 in Raid mode (O).
  - **WCAG/Standard**: 2.5.8
  - **Recommendation**: A density decision. Padding the link's hit area without changing the row height would clear most of them.
  - **Suggested command**: `/impeccable adapt`

- **[P2] Each boss table is its own scroll box**
  - **Location**: `BossSection.tsx:349` (`overflow-x-auto max-h-[70vh] overflow-y-auto`)
  - **Category**: Responsive
  - **Impact**: A scroll inside a scroll. The wheel gets caught by whichever table the pointer is over (C for the nested scroll; the wheel behaviour is inferred).
  - **Recommendation**: Let the page scroll and keep only the sideways scroll on the table.
  - **Suggested command**: `/impeccable layout`

- **[P2] No way to find one raider or one item**
  - **Location**: Rankings toolbar
  - **Category**: Implementation Integrity
  - **Impact**: A raider ranked 7th or lower scrolls sideways through every table to find themselves (O, in the design review).
  - **Recommendation**: Search, and a "my items" filter. Structural, so it wants a design first.
  - **Suggested command**: `/impeccable shape`

- **[P2] The candidate table still scrolls sideways on a phone**
  - **Location**: `ItemCandidateModal.tsx:721`
  - **Category**: Responsive
  - **Impact**: 748px of table in a 372px view (O). Award is pinned, so the task can be finished, but five columns sit off-screen.
  - **Recommendation**: A stacked row per raider below `sm`, as in Raid mode.
  - **Suggested command**: `/impeccable adapt`

- **[P3] One component carries the page**
  - **Location**: `MasterSheetContent.tsx` (2,134 lines)
  - **Category**: Implementation Integrity
  - **Recommendation**: Split loading, export and the award flow into their own modules when one of them is next changed.
  - **Suggested command**: `/impeccable distill`

- **[P3] No skip link**
  - **Location**: app shell
  - **Category**: Accessibility
  - **Impact**: 40 Tab stops before the sheet (O).
  - **WCAG/Standard**: 2.4.1 Bypass Blocks
  - **Suggested command**: `/impeccable harden`

## Patterns & Systemic Issues

- **Hover as the only way in.** The score popover here, `InfoTooltip` on Overview, Attendance and Loot Lists. One shared fix would cover all of them (DS-08 in the audit file). `InfoTooltip` is fixed since (DS-08); the score popover is still open (MS-18).
- **Opacity used to make text quieter.** `text-muted-foreground/60` and `/70` drop under 4.5:1 wherever they appear. The token itself passes.
- **Density paid for with target size.** Links, remove buttons and checkboxes are under 24px across the dense tables.

## Positive Findings

- The keyboard pass is clean on this route: every stop has a visible focus style and a name (O, 24 page-states at 1440 and 390).
- Trial, tied and "Has item" marks are fills with their own text colour, as DESIGN.md asks: 10.02:1 in both themes (O).
- The Rankings view windows its sections and jumps to a boss or an item without losing the sticky header (C).
- No literal colours and no detector findings in the route folder (O, C).
- The candidate dialog and the award form have no axe findings at either width in either theme (O).

## Recommended Actions

1. **[P1] `/impeccable harden`**: give the sheet a load error state with retry; un-nest the Raid mode row link; add a skip link.
2. **[P1] `/impeccable adapt`**: open the score popover on focus and tap; stack the candidate table on a phone; pad the small targets.
3. **[P1] `/impeccable optimize`**: window Raid mode or show one boss at a time.
4. **[P1] `/impeccable colorize`**: only after the owner decides on the accent pairing in DESIGN.md.
5. **[P2] `/impeccable layout`**: remove the nested scroll boxes.
6. **[P2] `/impeccable shape`**: search and "my items".
7. **`/impeccable polish`**: the faded text styles, then a final pass.

## Run Notes

- Evidence files are outside the repo and are not kept: the before and after measurements, 80 "before" screenshots and the "after" set.
- The report was not saved with the skill's storage helper. That helper can also save to an Impeccable account, and this run is local only. This file is the saved copy.
- Not measured: a real screen reader, a real phone, and frame rate while scrolling. Load time was compared on local production builds; the result is in the audit file's verification table.
- The first "before" contrast counts for Rankings were taken while the page was still fading in and are not comparable; the settled page shows the three styles listed above.
