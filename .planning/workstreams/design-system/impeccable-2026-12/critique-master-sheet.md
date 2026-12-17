Method: dual-agent (A: a5cafb7a24f522f09 · B: a7dcbe268760e3dc6)

# Impeccable critique: Master Sheet (Rankings, Raid mode, candidate dialog)

Impeccable 4.13.16, run 2026-12-16 on branch `ux/overhaul-2026-12` at `a25aab1b`, against the local app with synthetic data. Viewports 1440x900 and 390x844, light and dark. Assessment A is an isolated design review; Assessment B is the detector. Each finding says whether it was observed, read or inferred in the full review below.

The scores describe the page **before** this session's fixes. The "After this session" column says what changed.

## Design health score

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 2 | An awarded drop has no state anywhere; Raid mode on a phone hid who is number 1 |
| 2 | Match between system and real world | 3 | Raid mode listed bosses alphabetically; "Export" with an out-arrow is a clipboard copy |
| 3 | User control and freedom | 3 | On a phone the award prompt had no Cancel and Edit priority covered Close |
| 4 | Consistency and standards | 2 | A tie is a pill in Rankings, was absent in Raid mode, and is ranked 1 and 2 in the dialog |
| 5 | Error prevention | 2 | Raid mode hid ties; a tie award defaults to "No reason (score winner)" |
| 6 | Recognition rather than recall | 2 | Award was invisible until hover; the legend is 10,899px down the page |
| 7 | Flexibility and efficiency of use | 2 | Rankings has no search and no "my items"; 40 Tab stops before the sheet |
| 8 | Aesthetic and minimalist design | 2 | Error-red tint on every unranked row; half a phone screen was controls |
| 9 | Recognise, diagnose, recover from errors | 2 | A failed load shows "No rankings yet"; award failures show raw strings |
| 10 | Help and documentation | 3 | Column terms are explained only in hover titles |
| **Total** | | **23/40** | **Acceptable, with significant issues** |

Cognitive load: 5 of 8 checklist items fail (high).

## Design specificity verdict

- **Design review:** the content is specific and the shell is generic. Class-coloured names, item-quality link colours, the tie and close-contest banner, the BLP sentence in the award prompt and the Gargul export could only belong to a WoW loot tool. The composition around them (page title with a loud button, a chip row, stacked cards of tables) could be any admin page.
- **Deterministic scan:** `detect --json` returned 0 findings on `app/(app)/master-sheet`, `loot-list`, `loot-submissions`, `overview` and `attendance`. `app/components` returned 26 advisories, all `design-system-color` (colours outside DESIGN.md in the create-guild modal, the Konami easter egg, landing effects, the Sidebar and Upgrade orange, two greys). None is on this page. Nothing the detector caught was missed by the review, and nothing it flagged here is a false positive.
- **Visual overlays:** none. The app's Content Security Policy blocks the overlay script (`script-src` allows only the app, Wowhead, PostHog and Vercel). No reliable overlay is available; the fallback signal is the source scan above.

## Overall impression

The raid-night answer is in the product (who leads, who is tied, why) but the page made officers work to reach it, and on a phone Raid mode could not be read at all. The single biggest opportunity was the phone: Raid mode, the candidate dialog and the header. Those are fixed in this session. What remains is mostly structural: no state for an awarded drop, no search in Rankings, nested scroll boxes, and tie wording that waits on the owner.

## What is working

1. **The contest banner in the candidate dialog.** It names the tie, the score and the tied raiders, and for a close contest the one component that decides it.
2. **The award flow's safety.** One intended award makes one request, Escape closes only the top layer, an override needs a note, Undo names the item and raider.
3. **Raid mode search on desktop.** Typing the boss that just died gives its loot with the top three inline.

## Priority issues

- **[F1 · P0] Raid mode was unreadable on a phone.** The page was 420px wide on a 390px screen and all 238 rows overlapped. Fixed: stacked cards below the `sm` breakpoint [`7d861ad2`]. Command: `/impeccable adapt`.
- **[F2 · P1] Raid mode hid ties.** Two raiders at 54.00 read as number 1 and number 2. Fixed: both carry a filled "tied" mark [`7d861ad2`]. The wording is in the sign-off table.
- **[F3, F4, F5, F6 · P1] The candidate dialog's actions were out of reach.** Award showed only on hover, sat off-screen on a phone, the prompt had no Cancel on touch, and Edit priority covered Close. Fixed [`769ffee6`]. Command: `/impeccable adapt`.
- **[F8 · P1] An awarded drop has no state on the sheet or in Raid mode.** Open. It needs a design for "awarded tonight", not a small fix. Command: `/impeccable shape`.
- **[F7, F18, F39 · P1/P2] Tie handling.** A tie award defaults to "No reason (score winner)", the dialog ranks tied raiders 1 and 2, and two reasons mean the same thing. Changed after the owner's decision on MS-09 [`88308a54`]; what is left is in the table below.

## Persona red flags

- **Officer mid-raid on a phone:** could not read Raid mode (fixed), could not see Award (fixed), cannot tell which drops are already awarded (F8, open).
- **Raider on a phone:** no way to show only their items (F11, open); their own name is a dotted underline (F13, open); "Why?" is a 30x17px word (F22, open).
- **Keyboard and screen-reader user:** 40 Tab stops before the sheet and no skip link (F24, open); the score popover is hover-only (F21, open); collapse state was not announced (fixed).

## Questions to consider

1. Should Rankings and Raid mode be one view with a density switch, rather than two views that disagreed about ties and order?
2. What should an awarded drop look like for the rest of the night: struck through, moved, or badged?
3. Is "Export to Gargul" really the page's primary action, or is it a once-a-night step that belongs in a menu?

## All findings: status after this session

43 findings: 1 P0, 10 P1, 18 P2, 14 P3. The full text of each is in the review below.

| Id | P | After this session |
|---|---|---|
| F1 | P0 | Fixed [`7d861ad2`] (O: 0 of 238 rows overlap at 390) |
| F2 | P1 | Fixed [`7d861ad2`] (O, unit test) |
| F3 | P1 | Fixed [`769ffee6`] (O, unit test) |
| F4 | P1 | Fixed [`769ffee6`]: action column pinned (O) |
| F5 | P1 | Fixed [`769ffee6`] (unit tests) |
| F6 | P1 | Fixed [`769ffee6`] (O) |
| F7 | P1 | Partly: the default reason no longer claims a score win [`88308a54`] (O, unit test). The award prompt itself still does not mention the tie; the banner above the table does |
| F8 | P1 | Open, not small |
| F9 | P1 | Open: needs the sheet's sticky columns reworked |
| F10 | P1 | Open: failed load shown as empty. Touches data loading, wants its own tested change |
| F11 | P1 | Open, not small |
| F12 | P2 | Open |
| F13 | P2 | Open |
| F14 | P2 | Fixed [`7d861ad2`] (unit test) |
| F15, F16, F17 | P2 | Open |
| F18 | P2 | Fixed [`88308a54`] (O, unit test) |
| F19 | P2 | Fixed [`36ab51ae`] (O) |
| F20 | P2 | Partly: the rows are no longer red [`36ab51ae`]. No empty state yet |
| F21, F22, F23, F24 | P2 | Open |
| F25 | P2 | Fixed [`36ab51ae`] (O) |
| F26 | P2 | Open, owner: which action is primary |
| F27 | P2 | Open: could not be reproduced locally; same root as DS-07 |
| F28 | P2 | Partly: "Has item" is a fill [`769ffee6`]. "Ineligible" left: a red fill computed under 4.5:1 for 11px text (inferred) |
| F29, F30 | P2/P3 | Open |
| F31, F32 | P3 | Fixed [`36ab51ae`] |
| F33 | P3 | Fixed [`7d861ad2`], [`36ab51ae`] |
| F34 | P3 | Open: the Wowhead tooltip needs the link; recorded as KB-03 |
| F35 | P3 | Open |
| F36 | P3 | Partly: on a phone the count sits beside the slot [`7d861ad2`] |
| F37, F38 | P3 | Open |
| F39 | P3 | Partly: the two labels now say different things [`88308a54`]. Both still save the outcome `score`, left as is on purpose |
| F40 | P3 | Open |
| F41 | P3 | Fixed [`769ffee6`] |
| F42 | P3 | Open, copy |
| F43 | P3 | Fixed [`36ab51ae`] |

## Run notes

- The overlay step was blocked by the app's CSP on the first page tried, so the remaining pages were skipped for that step, as the playbook says.
- The snapshot was not written with `critique-storage`. That helper can also save to an Impeccable account, and this run is local only, so the report is kept here instead. No trend exists yet: first run for this target.
- No PRODUCT.md exists, so no project personas were added. `/impeccable init` needs the owner.

Questions skipped: delegated run

---

# Appendix A: the design review in full (Assessment A)

Screenshot and script names in this appendix refer to working files that were kept outside the repo.


Evidence: all 28 `ms-*` captures in `crit/shots/`, the source listed below, and extra captures and measurements I took against the local app (scripts `probe1.mjs`, `probe2.mjs`; images `hover-popover-dark-1440.png`, `mobile-dialog-scrolled-right-dark-390.png`, `raidmode-lootofficer-dark-390.png`, `raider-flamewaker-light-390.png`, `raider-why-light-390.png`, `raider-scrolled-right-dark-1440.png`, all in `crit/A-ms/`). Nothing was awarded, saved or submitted.

## 1. Design specificity verdict

The content is specific and the shell is generic. Class-coloured names (with a light-theme lightness clamp), item-quality link colours, boss icons and quotes, the tie and close-contest banner, the BLP reset sentence in the award prompt and the Gargul export could only belong to a WoW loot tool. The composition around them could not tell you that: a page title with a loud CTA, a chip row, stacked collapsible cards, a wide table, a modal holding another wide table. Rename the bosses to warehouses and the raiders to customers and it is an inventory allocation screen, unchanged. More importantly, the layout is not shaped by the scene it exists for. Nothing is organised around "the boss that just died" or "drops waiting for a call". An awarded drop has no visual state at all (the winner silently disappears and the next raider becomes #1). The dialog's primary action is invisible until hover. Raid mode, the view built for calling loot, drops the tie marker the Rankings view shows and lists bosses alphabetically instead of in kill order. On a 390 px phone Raid mode does not render candidate names at all. The vocabulary speaks raid; the structure speaks admin table.

## 2. Heuristic scores

| # | Heuristic | Score | Key issue | Fixes that earn the next point |
|---|---|---|---|---|
| 1 | Visibility of system status | 2 | An awarded drop has no state anywhere on the sheet or in Raid mode; Raid mode on a phone hides who is #1; the empty guild shows 220 red rows instead of a status. | F1, F8, F20 -> 3 |
| 2 | Match between system and real world | 3 | Raid mode orders bosses alphabetically (Baron Geddon first), not in kill order; "Export ↗" is a clipboard copy; title-only jargon columns. | F14, F26, F38, F42 -> 4 |
| 3 | User control and freedom | 3 | Escape layering and Undo are good, but on a phone the award prompt has no Cancel and the close X is half covered by Edit priority. | F5, F6 -> 4 |
| 4 | Consistency and standards | 2 | A tie is a pill in Rankings, absent in Raid mode, ranked 1 and 2 in the dialog; a column appears late; raw palette banners and status-as-text badges break DESIGN.md. | F18, F17, F27, F28 -> 3; F32, F37, F39, F43 -> 4 |
| 5 | Error prevention | 2 | Strong double-submit guards, but Raid mode hides ties, a tie award defaults to "score winner", and on a phone the Award button is only reachable once the candidate's name has scrolled off. | F2, F4, F7 -> 3; F8 -> 4 |
| 6 | Recognition rather than recall | 2 | The dialog's Award buttons are invisible at rest; the prompt opens far below the clicked row with the column labels scrolled away; the legend sits 10,899 px down the page. | F3, F15, F16, F13 -> 3; F9, F23, F41 -> 4 |
| 7 | Flexibility and efficiency of use | 2 | Raid mode search is fast on desktop, but Rankings has no search (and virtualisation defeats Ctrl+F), no skip link (40 Tab stops before the first item), no "my items" filter. | F11, F24, F22 -> 3; F34, F35, F40, F21 -> 4 |
| 8 | Aesthetic and minimalist design | 2 | 16 rank columns of "·", error-red tint on unranked rows, Standing and Interest stated twice per top row, "Not synced" x15, half the phone viewport spent on chrome. | F19, F25, F12, F30, F31 -> 3; F36 -> 4 |
| 9 | Recognise, diagnose, recover from errors | 2 | A failed sheet load renders "No rankings yet"; award failures surface raw strings ("Failed to award: duplicate"). | F10, F29 -> 3 |
| 10 | Help and documentation | 3 | "How scores work", plain-language score sentences and the raider "Why?" sheet are good; the legend is unreachable in practice and column terms are defined only in `title`. | F23, F38 -> 4 |

Total: 23 / 40.

## 3. Cognitive load

Checklist failures: 5 of 8, high load.

- Single focus: FAIL. In Rankings the loudest element is the orange "Export to Gargul" (`shadow-lg`), and about 23 controls (2 header buttons, phase pill, 3-way view switch, 15 boss chips, Expand all, Collapse all) stand before the first item row.
- Chunking: FAIL. Each sheet row lays out 16 rank cells; the candidate table runs 9 to 13 columns (Equipped, Score, Standing, Interest, Attend, Rank mod, Role, Prio, BLP, Trial, Raids).
- Grouping: pass. Items group under bosses, bosses under tiers (though the tier/boss hierarchy is visually flat, F32).
- Visual hierarchy: FAIL. Red-tinted empty rows and the Export CTA outrank the data; in the dialog the primary action (Award) is literally invisible.
- One thing at a time: pass. The award prompt is its own step.
- Minimal choices: FAIL. See the decision points below.
- Working memory: FAIL. After Award on row 1 the prompt appears under row 15 with the column header and tie banner scrolled away; a raider scrolling right inside a boss table loses the Item column; T and ⊘ are explained only at the bottom of an 11,000 px page; Raid mode omits the tie, so the officer must carry it over from another view.
- Progressive disclosure: pass, partly. The dialog hides all-zero bonus columns (good), but the sheet always lays out every rank column for every item.

Decision points over four options:
- Award reason select: 6 options, two of which mean the same thing ("No reason (score winner)" and "Score winner", F39).
- Candidate dialog on touch: up to 15 identical white "Award" pills of equal weight (`mobile-dialog-scrolled-right-dark-390.png`); on desktop, zero visible.
- Rankings toolbar: 15 boss chips plus Expand all, Collapse all, the 3-way view switch, the phase pill, How scores work and Export: about 23 options before content.
- Candidate table: 9 to 13 data columns per row.

## 4. Emotional journey

Officer, mid-raid. Entry is confident: a big title, a bright Export button, a familiar loot table. Raid mode on desktop is the high point of the flow: the search box is focused, typing a boss name gives that boss's loot, and the top three per item are inline. The peak of the whole surface is the tie banner in the dialog: "2-WAY TIE AT 54.00 PTS, Corvane · Ashbeck" answers the question everyone in voice is asking. Then the valley, exactly at the high-stakes moment. There is no visible Award button until the pointer happens to cross a row. Clicking it throws the view to the bottom of the list, where the prompt appears with the column headers gone. The prompt pre-selects "No reason (score winner)" for a tied raider, so the record says something untrue while 20 people wait. The end is flat and uncertain: a toast, the winner's row vanishes, a new name becomes #1, and back in Raid mode the item looks exactly as it did before, unawarded. By the peak-end rule, officers will remember hunting for the button and the "did that go through?" feeling, not the banner. On a phone the journey breaks earlier: Raid mode shows "#1 42.00" with no name and overprinted text, and the Award button lives off-screen to the right.

Raider on a phone. Entry is a wall: a two-line 42 px title, a Scores button, two selects, then 200+ cards, many tinted red. There is no way to show only their items. Their own name is a dotted underline among up to 15 names. The genuine peak is the "Why?" sheet (standing and interest side by side against the leader), but its trigger is a 30x17 px word, and its title, "Why didn't I get this item?", presupposes a loss that has not happened. On desktop, a raider ranked #7 or lower is not on screen at all without horizontal scrolling inside a nested scroll box.

## 5. Strengths

1. The contest banner in the candidate dialog. It names the tie, the score and the tied raiders; for a close contest it names the gap and the single component that decides it ("Key difference: ..."). That is the raid-night question answered in one glance, and it belongs to this product and no other.
2. The award flow's safety engineering. One intended award makes one request (the `awardInFlight` ref and the `e.repeat` guard), Escape closes the prompt before the dialog, an override requires a note, a second copy on the same night is asked for by name, Undo names item and raider and states the consequence, and the BLP line ("Corvane's BLP (+x) will reset. Other candidates' BLP will increase.") states the consequence before the officer confirms. The bones of a trustworthy award are here; the surface hides them.
3. Raid mode's search on desktop: autofocused, matching item, boss and slot, so typing the boss that just died yields its loot table with the top three inline. That is the right shape for the scene, and the starting point for fixing the rest.

## 6. Findings

### P0

**F1. Raid mode is unreadable on a phone.** P0 · H1 · `ms-raidmode-dark-390.png`, `ms-raidmode-light-390.png`, `raidmode-lootofficer-dark-390.png`; `RaidModeView.tsx:120-166`. Each row is a fixed `w-[260px]` item column plus a fixed `w-[60px]` count column plus gaps and padding, about 384 px, inside a card about 358 px wide. The candidate column gets negative width: names `truncate` to nothing ("#1 42.00"), "#1 #2 #3" and scores overprint "1 total", "No candidates" wraps and is clipped at the edge, and the document widens to 420 px on a 390 px viewport (measured). A loot officer on a phone cannot see who is #1 for any item. Fix: stack below `sm` (`flex-col sm:flex-row`, `w-full sm:w-[260px]`), let candidates wrap (`flex-wrap`, drop `truncate` on the name), move the count under the item meta on mobile. Evidence: observed. small-fix: yes.

### P1

**F2. Raid mode hides ties.** P1 · H5 · `ms-raidmode-dark-1440.png` (Bindings of the Windseeker: "#1 Odrin 54.00 #2 Vesperine 54.00"); `RaidModeView.tsx:144-158`. Raid mode numbers the top three by array index and shows no tie marker, while the Rankings view puts a `tied` pill on both. The view built for calling drops is the one that presents a tie as a clear #1. Fix: reuse the `isTiedAtTop` check from `BossSection.tsx` and render the same warning-fill `tied` pill, and give tied entries the same rank number. Evidence: observed. small-fix: yes.

**F3. The dialog's primary action is invisible at rest.** P1 · H6 · `ms-candidates-tied-dark-1440.png`, `ms-candidates-tied-light-1440.png` (no Award button anywhere); `ItemCandidateModal.tsx:842`. Award buttons are `opacity-0 group-hover:opacity-100`, so an officer sees a table and has to discover the action by sweeping the pointer across rows. Project rule: "Actions are never hover-only". Fix: always render Award; primary fill on the top candidate (and on every tied-at-top candidate), outline on the rest. Evidence: observed. small-fix: yes.

**F4. On a phone the Award button is off-screen, and reaching it hides the name.** P1 · H5 · `ms-candidates-tied-dark-390.png`, `mobile-dialog-scrolled-right-dark-390.png`; `ItemCandidateModal.tsx:720`, `832-855`. The candidate table is 762 px wide in a 372 px container (measured); Award sits at x 695 to 755. Scrolling right reveals a column of identical Award pills with the Candidate column scrolled away, so the officer taps Award on a row whose name is not on screen. Fix: below `sm`, render the Award button inside the Candidate cell under the name (and hide the trailing column), or make the `#`, Candidate and action columns sticky. Evidence: observed. small-fix: yes.

**F5. The award prompt has no Cancel on touch.** P1 · H3 · `ms-award-form-dark-390.png`, `ms-award-form-light-390.png`; `ItemCandidateModal.tsx:860-929`. Cancel is the row's own button toggled to "Cancel" (off-screen on a phone, F4) or Escape (no key on a phone; the hint is hidden below `sm`). The only visible exit is the dialog X, which discards the whole dialog. Fix: an outline "Cancel" button beside "Confirm award" that calls `selectCandidate(null)`. Evidence: observed. small-fix: yes.

**F6. "Edit priority" overlaps the close X on a phone.** P1 · H3 · `ms-candidates-tied-dark-390.png`, `ms-candidates-light-390.png`; `ItemCandidateModal.tsx:606-626`. Measured: the link spans x 250 to 352, the X spans 337 to 369. A thumb aimed at the X can land on a link that closes the dialog and navigates to /loot-management mid-raid. Fix: move "Edit priority" out of the header (into the priority summary strip or a footer), or reserve `pr-12` in the header so nothing reaches the X. Evidence: observed. small-fix: yes.

**F7. A tie award defaults to "No reason (score winner)".** P1 · H5 · `ms-award-form-dark-1440.png`; `ItemCandidateModal.tsx:55-56`, `905-918`. Awarding Corvane, who is tied with Ashbeck, opens with "No reason (score winner)" selected; Enter records outcome `score`. At the most scrutinised moment the default claims something false, and the prompt itself never mentions the tie. Fix: when the chosen raider is in `contestInfo.tiedAtTop`, add a line to the prompt ("Tied with Ashbeck at 54.00") and drop "(score winner)" from the default label. Preselecting "Won roll (tied scores)" is an owner call because it changes the recorded reason. This concerns the prompt's default, not the tie-rule wording already with the owner. Evidence: observed. small-fix: yes.

**F8. An awarded drop has no state on the sheet or in Raid mode.** P1 · H1 · `MasterSheetContent.tsx:1020-1025` (received entries are removed from the rankings), `ItemCandidateModal.tsx:932-985` (Recent awards at the bottom of the dialog). After an award the winner disappears, the next raider becomes #1, and the item row looks identical to an open one. "Was it already awarded?" is answered only at the bottom of the dialog, below every candidate. With two officers, or one officer coming back to an item, the same drop can be called twice. Fix: an "Awarded tonight to Corvane" chip on the item row in Rankings and Raid mode (needs a dated read from the existing loot-history API), and the latest award line moved under the dialog title. Evidence: read. small-fix: no.

**F9. On desktop, a raider ranked #7 or lower cannot see themselves.** P1 · H6 · `raider-scrolled-right-dark-1440.png`; `BossSection.tsx:347-351`. Every boss table is laid out for the global maximum of 16 rank columns: 2300 px of content in a 1144 px box (measured). Mirelle's #7 entry on Flamewaker Legplates sits at x 1435, outside the box's right edge at 1397. Raider rows are not clickable, so the candidate dialog is not an alternative. Fix: when the active character's entry is beyond the visible columns, add a "You: #7 · 46.40" line under the item name (and make the Item column `sticky left-0`, F12). Evidence: observed. small-fix: yes.

**F10. A failed sheet load looks like an empty sheet.** P1 · H9 · `MasterSheetContent.tsx:1104-1110`, `2039-2052`. On a load error the code sets the rankings to `[]`, which renders the "No rankings yet / Rankings show up once raiders submit their Loot Lists..." empty state with a "View submissions" button; the only error signal is a transient toast. Mid-raid on a bad connection this reads as "all the lists are gone". Project rule: "Failed is not empty". Fix: keep a `loadError` state and render an error card with Retry instead of the empty state. Evidence: read. small-fix: yes.

**F11. There is no way to find an item, or your own items, in Rankings.** P1 · H7 · `MasterSheetContent.tsx:2028-2033` (Raid mode, the only view with search, is gated on `canManageLoot`); `VirtualizedMasterSheet.tsx:46`, `169-180`. Raiders get no search and no "only items I ranked" filter, and the list is virtualised from 10 sections up, so the browser's Find misses every boss that is not mounted. A raider on a phone scrolls a 200+ card list to find one item. Fix: a search field and an "Only my items" toggle in the Rankings toolbar, filtering `allItemRankings` client-side by name and by `activeCharacter.id`. Evidence: read. small-fix: no.

### P2

**F12. Each boss table is a nested scroll box.** P2 · H8 · `raider-scrolled-right-dark-1440.png`; `BossSection.tsx:347`. `max-h-[70vh] overflow-y-auto` makes a 629 px box around 991 to 1362 px of rows (measured) inside a page that already scrolls: the wheel scrolls the table, then the page; the horizontal scrollbar sits at the bottom of the inner box; scrolling right drops the Item and Slot columns, leaving names with no item. Fix: remove `max-h-[70vh]` (the page virtualiser already handles length) and make the Item cell `sticky left-0` with a background. Evidence: observed. small-fix: yes.

**F13. Your own name is marked only by a dotted underline.** P2 · H6 · `ms-rankings-raider-*-1440.png`, `raider-flamewaker-light-390.png`; `BossSection.tsx:311`, `486`. In a 15-name wrap or a 16-column grid the dotted underline does not stand out, and a screen reader gets nothing. Fix: a filled "You" treatment on the raider's own entry (for example a `bg-accent/15` pill with a ring) plus `<span className="sr-only">(you)</span>`. Evidence: observed. small-fix: yes.

**F14. Raid mode lists bosses alphabetically, not in kill order.** P2 · H2 · `ms-raidmode-dark-1440.png` (Baron Geddon first); `MasterSheetContent.tsx:759-760` (`order('boss_name')`), `RaidModeView.tsx:33-41`. Rankings sorts bosses by `getBossOrder`; Raid mode flattens the database order, so during progression the list starts with the sixth boss. Fix: sort the flattened list by `getBossOrder(boss_name)`, then item name, inside `RaidModeView`. Evidence: observed. small-fix: yes.

**F15. The award prompt opens far from the row that started it.** P2 · H6 · `ms-award-form-dark-1440.png`; `ItemCandidateModal.tsx:859-930`. The prompt renders after the last candidate; with 15 candidates, Award on row 1 scrolls the dialog to the bottom, losing the tie banner and the column labels. `ModalFooter` is imported (line 5) and unused. Fix: render the prompt in `ModalFooter` so it is pinned to the bottom of the dialog while the table stays in view. Evidence: observed. small-fix: yes.

**F16. The candidate table header does not stick.** P2 · H6 · `ms-award-form-*-1440.png` (rows of "3.75 44 3.75" with no labels); `ItemCandidateModal.tsx:722`. Fix: `sticky top-0 z-10` on the `thead`, with the subtle background. Evidence: observed. small-fix: yes.

**F17. The Equipped column pops in late and is mostly noise.** P2 · H4 · `ms-candidates-tied-dark-1440.png` (no column) against `ms-candidates-tied-light-1440.png` (column present); `ItemCandidateModal.tsx:331-349`, `726-728`. The column appears when an async read lands, shifting every column right while the officer is reading or aiming; when no candidate has synced it prints "Not synced" 15 times and pushes every name sentence to four lines in light mode. Fix: no column when every requested row is not-synced; when it will render, reserve its width while loading. Evidence: observed. small-fix: yes.

**F18. Tied candidates are ranked 1 and 2 in the dialog.** P2 · H4 · `ms-candidates-tied-*-1440.png`; `ItemCandidateModal.tsx:755`. The banner says "2-way tie", the Rankings view tags both `tied`, and the rank column says Corvane 1, Ashbeck 2, which reads as an order. Fix: give tied rows the same rank number (both "1"). Evidence: observed. small-fix: yes.

**F19. Unranked items wear error red.** P2 · H8 · `ms-rankings-*`, `ms-empty-*`; `BossSection.tsx:275`, `431`. `bg-destructive/10` marks "nobody ranked this", a neutral fact, with the error colour, and an empty guild's whole sheet turns red. In light mode the purple item names on that pink measure about 4.1:1 (computed from `--destructive` at 10% over white and `quality-epic` #a335ee), under AA for 13 px text. Fix: drop the tint; mute the item name and put one "Not ranked" cell spanning the rank columns (as Loot Council rows already do). Evidence: observed. small-fix: yes.

**F20. A guild with no approved lists gets 220 red rows, not an empty state.** P2 · H1 · `ms-empty-*-1440.png`, `ms-empty-*-390.png`; `MasterSheetContent.tsx:2039`. The existing EmptyState renders only when there are no items at all. Fix: when every item has zero rankings, show the existing EmptyState (with its "View submissions" action) instead of the sheet. Evidence: observed. small-fix: yes.

**F21. The score breakdown popover is hover-only.** P2 · H7 · `hover-popover-dark-1440.png`; `BossSection.tsx:482-483`. It opens on `onMouseEnter` only; keyboard and touch users never see it. Fix: open it on focus as well, from the raider's own entry (made a button, F22); officers already have the dialog. Evidence: observed. small-fix: yes.

**F22. "Why?" is not a button and is a 30x17 px target.** P2 · H7 · `raider-flamewaker-light-390.png`; `BossSection.tsx:296-303`, `334`, `476-480`, `528`. The comparison, the raider's best explanation, sits on a `div` with `onClick` (tabIndex -1, no role, measured) behind an 11 px word. Fix: a real `<button>` with padding to a 44 px hit area and an accessible name ("Why is Corvane ahead of me?"). Evidence: observed. small-fix: yes.

**F23. The legend is at the bottom of an 11,000 px page.** P2 · H10 · `MasterSheetContent.tsx:2078-2093` (measured at y 10,899 of 10,959). The only explanation of the yellow T, ⊘ and the score formula is below the last boss. Fix: put the legend under the toolbar (or inside "How scores work") and keep the TrialMark `title`. Evidence: observed. small-fix: yes.

**F24. No skip link; 40 Tab stops before the sheet.** P2 · H7 · measured with `probe1.mjs`: 19 sidebar stops, 2 header buttons, the phase pill, 3 view buttons and 15 boss chips; stop 40 is "Expand all", still before the first item. Fix: a "Skip to the sheet" link as the first focusable element, targeting the first boss header. Evidence: observed. small-fix: yes.

**F25. On a phone, half the first screen is chrome.** P2 · H8 · `ms-rankings-*-390.png`; `MasterSheetContent.tsx:1683-1730`. A two-line 42 px title (line 2 opens with an orphaned "· P1 MC, Onyxia" that repeats the phase select below), a full-width Scores button, a full-width orange Export, then two rows of selects: content starts at about y 437 of 844. Once scrolled, three sticky bars take about 170 px. Fix: below `sm`, drop the phase suffix from the H1, put Scores and Export on one row (or Export into an overflow), and step the H1 down. Evidence: observed. small-fix: yes.

**F26. "Export to Gargul" is the loudest thing on the page and its icon misleads.** P2 · H2 · `ms-rankings-*`; `MasterSheetContent.tsx:1716-1728`, `1650-1665`. The orange fill with `shadow-lg` outranks the data on a page used mid-raid, it is full width on a phone, and the ↗ icon promises a link while the action copies a string to the clipboard for an in-game addon on a PC. Fix: outline variant, a copy icon, label "Copy for Gargul" (owner signs off copy), hidden or demoted below `sm`. Evidence: observed. small-fix: yes.

**F27. Banners break DESIGN.md with raw palette colours and emoji.** P2 · H4 · `MasterSheetContent.tsx:1991-2016`. "Hidden sheet preview" (`bg-blue-950/50`, `text-blue-200`, 👁️) and "Some raid tiers disabled" (`bg-amber-950/50`, `text-amber-200`, ⚠️) use dark-only colours; in light mode light text sits on a translucent dark band. DESIGN.md requires semantic tokens and status as fills. Fix: the shared alert with `info` and `standby` fills and their foregrounds, icons instead of emoji. Evidence: read. small-fix: yes.

**F28. "Has item" and "Ineligible" render status colour as text.** P2 · H4 · `ItemCandidateModal.tsx:765`, `768`. They use `bg-success/20 text-success` and `bg-destructive/20 text-destructive`; DESIGN.md says status renders as fills with `-foreground` text, and records success as text at 2.3:1 on light. Fix: `bg-success text-success-foreground`, `bg-destructive text-destructive-foreground`. Evidence: read. small-fix: yes.

**F29. Award failures show raw strings.** P2 · H9 · `ItemCandidateModal.tsx:444`, `463`. The toast reads "Failed to award: duplicate" or "Failed to award: HTTP 500". Fix: "Couldn't record the award. Nothing was saved. Try again.", with the raw detail kept for the console. Evidence: read. small-fix: yes.

### P3

**F30. The top three rows state Standing and Interest twice.** P3 · H8 · `ms-candidates-tied-*-1440.png`; `ItemCandidateModal.tsx:771-790`. "Standing 4: attendance 4 of 4. Interest 50: their number 1 pick." sits beside the Standing and Interest columns, tripling row height (four lines each in light with Equipped present). Fix: at `sm` and up, show the sentences only on the #1 row or behind a disclosure; keep them on phones, where those columns are scrolled off. Evidence: observed. small-fix: yes.

**F31. Every empty rank cell prints a dot.** P3 · H8 · `ms-rankings-*-1440.png`; `BossSection.tsx:532`. Up to 16 dots per row across 238 rows, read aloud as "dot". Fix: leave the cell empty (or `aria-hidden` the dot). Evidence: observed. small-fix: yes.

**F32. Collapse state is not exposed and the hierarchy is flat.** P3 · H4 · `ms-rankings-*-1440.png`; `BossSection.tsx:229-260`, `RaidTierHeader.tsx:29-31`. Tier and boss headers look like sibling cards with the same chevron, and neither button has `aria-expanded`. Fix: `aria-expanded` on both; render the tier as a section heading rather than a card. Evidence: read. small-fix: yes.

**F33. Ineligible ⊘ has no name in Raid mode; the legend uses a raw colour.** P3 · H6 · `RaidModeView.tsx:157`; `MasterSheetContent.tsx:2082` (`text-red-400`). Fix: a `title` plus `<span className="sr-only">ineligible</span>`; `text-destructive` in the legend. Evidence: read. small-fix: yes.

**F34. Raid mode rows nest a link inside a button.** P3 · H7 · `RaidModeView.tsx:111-129`; `app/components/ItemLink.tsx:109`. `ItemLink` with `clickable={false}` still renders `<a href="#">` inside a `role="button"` card: two Tab stops per row (476 for 238 items) and a nested interactive control. Fix: render a `span` when `clickable` is false. Evidence: read. small-fix: yes.

**F35. Raid mode search autofocuses on a phone and has no clear.** P3 · H7 · `RaidModeView.tsx:64-72` (focus confirmed at 390 px). On Android the keyboard opens over half the list the moment Raid mode is chosen; after each call the officer must select-all to clear. Fix: autofocus only on `(pointer: fine)`; add a clear button and Escape-to-clear. Evidence: observed. small-fix: yes.

**F36. "13 total" floats 800 px away from the names it counts.** P3 · H8 · `ms-raidmode-*-1440.png`; `RaidModeView.tsx:163-166`. Fix: "+10 more" directly after #3. Evidence: observed. small-fix: yes.

**F37. The page has two names.** P3 · H4 · `ms-rankings-*`; `MasterSheetContent.tsx:1690`. The nav says "Master Sheet", the H1 says "Loot Rankings". Fix: one name (owner signs off copy). Evidence: observed. small-fix: yes.

**F38. Column terms are defined only in `title`.** P3 · H2 · `ItemCandidateModal.tsx:729-739`. "Attend", "Rank mod", "Prio", "BLP" and "Standing" explain themselves only on mouse hover; touch and most screen-reader users never get the definition. Fix: spell out "Attendance", and put the definitions in the score legend or an `abbr` with an accessible description. Evidence: read. small-fix: yes.

**F39. Two award reasons mean the same thing.** P3 · H4 · `ItemCandidateModal.tsx:54-61`. "No reason (score winner)" and "Score winner" both resolve to outcome `score`, padding the select to 6 options. Fix: keep one. Owner call, since it changes the `reason` value sent. Evidence: read. small-fix: yes.

**F40. The dialog opens with focus on the Wowhead link.** P3 · H7 · `ms-candidates-*-1440.png`, `ms-candidates-tied-*-1440.png` (orange ring on the item name). Enter right after opening leaves for Wowhead in a new tab. Fix: initial focus on the dialog container or on the top candidate's Award button. Evidence: observed. small-fix: yes.

**F41. Undo is hover-revealed.** P3 · H6 · `ItemCandidateModal.tsx:974`. After a mis-award, the remedy is invisible until hover. Fix: always visible at muted weight. Evidence: read. small-fix: yes.

**F42. The raider comparison title presupposes a loss.** P3 · H2 · `raider-why-light-390.png`. It asks "Why didn't I get this item?" about an item that has not dropped, and colours the leader's advantages red ("+0.60", "+7.00"). Fix: "Why is Corvane ahead of me?" (owner signs off copy) and a neutral colour for the differences. Evidence: observed. small-fix: yes.

**F43. Boss icons repeat the heading for screen readers.** P3 · H4 · `BossSection.tsx:238`. `alt={boss}` next to an `h2` of the same name reads "Lucifron Lucifron". Fix: `alt=""`. Evidence: read. small-fix: yes.

## 7. Persona red flags

**Alex (power user).**
- Rankings has no search field and no `/` shortcut; because of virtualisation, Ctrl+F cannot find Onyxia's loot until that section is mounted (F11).
- 40 Tab stops before the first item, and no skip link (F24).
- Every award needs a hover (or a Tab into an invisible button); there is no "award the top candidate" accelerator; the prompt then jumps to the bottom of the dialog (F3, F15).
- Raid mode's alphabetical boss order breaks kill-order muscle memory (F14); the search keeps the last query with no Escape-to-clear (F35); every row costs two Tab stops (F34).
- In Alex's favour: Enter to confirm, Escape layering and search autofocus on desktop are exactly right.

**Sam (screen reader, keyboard, zoom).**
- The score breakdown popover opens only on mouse hover (F21).
- "Why?" is a non-focusable `div` (F22).
- ⊘ in Raid mode has no accessible name (F33).
- Boss and tier headers do not announce expanded or collapsed (F32).
- The raider's own entry is a dotted underline with no "(you)" text (F13).
- Unranked rows are communicated by tint plus up to 16 cells read as "dot" (F19, F31).
- Column definitions live only in `title` (F38).
- The dialog opens focused on an external link (F40); the boss icon doubles the heading (F43).

**The officer mid-raid with ten seconds.**
- The Raid mode list shows "#1 Odrin 54.00 #2 Vesperine 54.00" with no tie, inviting a wrong call straight from the list (F2).
- In the dialog there is no Award button until the pointer crosses a row (F3); the prompt opens under row 15 with the labels gone (F15, F16); the default reason says "score winner" for a tied raider (F7).
- After confirming, the item shows a new #1 and looks open; nothing says "awarded" (F8).
- On a phone, Raid mode shows no names (F1), Award is off-screen to the right and the name scrolls away when you reach it (F4), the X is half covered by "Edit priority" (F6), and the prompt has no Cancel (F5).
- If the connection blips, the sheet says "No rankings yet" (F10).

**The raider on a phone checking one item.**
- No search and no "only my items": 200+ cards to scroll (F11), after half a screen of header chrome (F25).
- Unranked items in error red make the list look broken (F19).
- Their own name is a dotted underline among up to 15 names (F13); the yellow T is explained 11,000 px away (F23).
- "Why?" is a 30x17 px word that is not a button (F22), and the sheet it opens asks "Why didn't I get this item?" before the item has dropped (F42).
- On desktop, an entry at #7 or lower is not on screen at all (F9, F12).

## 8. Provocative questions

1. Raid mode is where loot actually gets called, so why does it start from a search box rather than from the boss that just died? What if the first thing Raid mode showed was tonight's kills, each with its drops queued for a call and showing an award state?
2. What does a drop look like once it has been given out? Today it turns into a new #1. Should "Awarded to Corvane, 21:42" be the loudest state on the row, since it is the one the whole raid asks about?
3. Nobody ranked the Arcanist Boots, so they will be rolled or disenchanted. Where does that award get recorded? Is the paper trail meant to cover only list entries, or should the dialog accept an off-list award with a reason?
4. Does any raider need 16 rank columns? Would "#1, #2, #3 and you" per item answer the raider's real question better than a 2300 px grid, and free the desktop table from horizontal scrolling altogether?

---

# Appendix B: detector and browser evidence (Assessment B)


## Step 1 CLI (impeccable 4.13.16, detect --json, per target)
- app/(app)/master-sheet: exit 0, [] (0 findings)
- app/(app)/loot-list: exit 0, [] (0)
- app/(app)/loot-submissions: exit 0, [] (0)
- app/(app)/overview: exit 0, [] (0)
- app/(app)/attendance: exit 0, [] (0)
- app/components (100 files on disk): exit 0, 26 findings, all rule `design-system-color` (advisory, quality). Files-scanned count is not reported by --json.
  BattlenetCharacterPickerModal.tsx:401 #808080; CreateGuildModal.tsx:888-895 (rgb(59,130,246) family x4 lines 888-890, rgb(239,68,68) family lines 893-895; 8 findings); KonamiEasterEgg.tsx:17,18,20,130 (#ff8000 x3, #0070dd); Navigation.tsx:183 #888; Sidebar.tsx:372 rgb(255,128,0), rgb(153,77,0); UpgradeModal.tsx:65 rgba(255,128,0,0.18); landing/ClickEffects.tsx:131,147,348,435 (#ffdd00 #ff6a00 #ff8c00 #ffcc00 #fffbe6 #ddf4ff); landing/LandingHowItWorks.tsx:40 #17151B; landing/LandingValueProps.tsx:10 and landing/PremiumFeatures.tsx:11 rgb(46,42,53).
  Message for each: "Undocumented color X is outside DESIGN.md colors" (advisory; exit code stays 0).
Outputs: detect-<name>.json in this folder.

## Step 2 in-page overlay
- Preflight on /master-sheet (officer): document.title changed, injected script element ran (window.__pf=1). OK.
- Detector script server: port 8400 (started with `live-server --background`; stopped with `live-server stop --keep-inject`, then /health no longer responds).
- Result: overlay blocked by CSP. Exact console line (same at 1440 dark, 1440 light, 390 dark, 390 light on /master-sheet rankings as officer; script onerror fired; zero `[impeccable]` lines; no overlay DOM nodes):
  "[error] Loading the script 'http://localhost:8400/detect.js' violates the following Content Security Policy directive: "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://wow.zamimg.com https://us-assets.i.posthog.com https://va.vercel-scripts.com". Note that 'script-src-elem' was not explicitly set, so 'script-src' is used as a fallback. The action has been blocked."
  The page response carries a content-security-policy header (script-src as above, connect-src without localhost:8400). Headers were not altered or proxied.
- Other console lines seen: Vercel analytics scripts blocked by the helper's request filter (not app errors), supabase getSession warning, image aspect-ratio warning.
- Skipped per instruction (CSP block): master-sheet Raid mode, candidate dialog, loot-list raider, loot-list foreverraider, overview officer, attendance raider.
- Skipped nothing else. In-page results: ms-rankings only, 0 findings obtainable. Raw: inpage.json.

## False positives
All 26 CLI findings are advisory design-system-color drift in components outside the five audited routes (Konami easter egg, landing page effects, create-guild modal error/info tints, Sidebar/Upgrade orange). Not judged against DESIGN.md (not read); no design opinion given.

## Step 3 integrity
Run during the work: the detector's server created `.impeccable/live/` (untracked) in the project while running; it was gone after `stop`. Final `git status --short`:
 M .planning/workstreams/design-system/UX-OVERHAUL-2026-12.md
?? AGENTS.md
(The modified .planning file was not touched by this assessment; no command of mine wrote to it. Not reverted.)
