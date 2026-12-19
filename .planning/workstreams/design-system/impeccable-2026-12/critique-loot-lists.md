Method: dual-agent (A: a590118882b3e75b0 · B: a7dcbe268760e3dc6)

# Impeccable critique: Loot Lists (ranked editor and the Discovery need picker)

Impeccable 4.13.16, run 2026-12-16 on branch `ux/overhaul-2026-12` at `e1876ca8`, against the local app with synthetic data. Viewports 1440x900, 390x844 and 375x667, light and dark. Assessment A is an isolated design review; Assessment B is the detector. The reviewer wrote nothing: every capture logged zero write requests.

The scores describe the page **before** this session's fixes. The "After this session" column says what changed.

## Design health score

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 2 | Autosave never says it saved; a Discovery list that was never sent shows no status |
| 2 | Match between system and real world | 2 | Rejected, Sent back, Needs revision and Pending are used for two states |
| 3 | User control and freedom | 3 | Discovery picks are lost on navigation; collapsed brackets could not be opened by keyboard |
| 4 | Consistency and standards | 2 | Two submit buttons for one action; Loot #1, Slot 1 and Item #1 name the same thing |
| 5 | Error prevention | 3 | No leave guard on Discovery; read-only approved slots look editable |
| 6 | Recognition rather than recall | 2 | The phone picker does not say which rank it fills |
| 7 | Flexibility and efficiency of use | 2 | The unranked pool is drag-only and cannot be used on a phone |
| 8 | Aesthetic and minimalist design | 2 | The pinned header ate the phone screen; light-theme rule text was invisible |
| 9 | Recognise, diagnose, recover from errors | 3 | A disabled Submit gives no reason; autosave failure shows raw server text |
| 10 | Help and documentation | 2 | Rules sit in a modal labelled "Info" on phones; tooltips are hover-only |
| **Total** | | **23/40** | **Acceptable, with significant issues** |

Scored on the whole page. The reviewer put Discovery alone at about 31 and the ranked editor alone at about 21. Cognitive load: 6 of 8 checklist items fail for the ranked editor (high), 1 of 8 for Discovery (low).

## Design specificity verdict

- **Design review:** the structure is specific to this product (50 ranks in six brackets, allocation points, the five-need Discovery flow). The look of the ranked editor is not: 100 identical "Select item" pills, rainbow rank cells in raw Tailwind colours and a generic status card. Approved, draft and sent-back lists all render as the same editor. Discovery is the opposite: crafted, phone-first, one question at a time. The page holds two levels of design, and the weaker one is the one most raiders use.
- **Deterministic scan:** `detect --json` on `app/(app)/loot-list` returned 0 findings. The raw palette classes the review found (F26) are not something the detector's colour rule reports for Tailwind class names, so the review caught what the scan could not.
- **Visual overlays:** none. The app's Content Security Policy blocks the overlay script, as on the Master Sheet.

## Overall impression

Discovery shows what this team can do; the ranked editor is still the spreadsheet in form pills. The worst moment was a raider on a phone fixing a sent-back list the night before raid: the pinned header left 127 to 300px to work in, and in the light theme the explanation could not be read. Both are fixed. The biggest remaining opportunity is to give each list state its own screen (an approved list should not look like an unfinished form) and to say "saved".

## What is working

1. **The Discovery picker.** Spec defaults, one question per step with Back, cost in words and dots, and focus moved to "Saved. Officers will review your 5."
2. **Edits to an approved list are guarded honestly.** The confirm says the list drops back to a draft and focus starts on "Leave it approved".
3. **Validation names the fix at the slot.** "Remove a Limited or Reserved item", "Change one Trinket item".

## Priority issues

- **[F1 · P0] The sent-back header pinned about 485px on a phone.** Fixed: pinned only from the `sm` breakpoint up [`a1a53c61`]. Command: `/impeccable adapt`.
- **[F2, F3 · P1] Light-theme text could not be read.** "Sent back for changes" was pale yellow on a yellow wash (about 1.2:1) and every bracket rule line was near-invisible. Fixed with design tokens [`a1a53c61`]. Command: `/impeccable colorize`.
- **[F7, F8 · P1] Keyboard and screen-reader faults.** Collapsed brackets could not be opened by keyboard on a phone, and closed warnings were still read aloud. Fixed [`a1a53c61`].
- **[F4, F5 · P1] Discovery picks are local until sent, and nothing says so.** Open. The marker is copy (sign-off) and the leave guard wants its own tested change.
- **[F9 · P1] The ranked editor autosaves and never says so.** Fixed after this critique: LL-02.

## Persona red flags

- **Raider on a phone fixing a sent-back list:** two submit buttons (F11, open), the officer note buried (F12, open), the picker does not say which rank it fills (F15, open), nothing confirms the save (F9, fixed since). The pinned header and unreadable text are fixed.
- **First-time raider:** a wall of empty pills with one line of help (F37), rules behind "Info" (F48), items dimmed with no reason (F16), Submit disabled with no reason (F17). All open.
- **Keyboard and screen-reader user:** the picker claims to be a list box and is not (F38, open); keyboard drag reads out internal ids (F24, open). Collapsed brackets and false warnings are fixed.

## Questions to consider

1. Why is an approved list still the 100-slot editor? Would a calm summary, with "Edit list" opening the editor, remove most of the approved-state noise?
2. Should the ranked editor on phones be a sortable list of chosen items with "add to next empty rank", instead of 50 stacked two-slot cards?
3. The page has two save models: one autosaves drafts silently, the other saves nothing until it submits. Which should win, and how does the screen say which is in force?

## All findings: status after this session

55 findings: 1 P0, 8 P1, 29 P2, 17 P3. The full text of each is in the review below.

| Id | P | After this session |
|---|---|---|
| F1 | P0 | Fixed [`a1a53c61`] (O) |
| F2 | P1 | Fixed [`a1a53c61`] (O). The words are unchanged |
| F3 | P1 | Fixed [`a1a53c61`] (O) |
| F4, F5 | P1 | Open: copy sign-off and a leave guard |
| F6 | P1 | Open, owner: hide the pool on phones or build it as a sheet. Not removed without a decision |
| F7 | P1 | Fixed [`a1a53c61`]: the chevron is a real button with its state (O) |
| F8 | P1 | Fixed [`a1a53c61`]: closed warnings are inert (O) |
| F9 | P1 | Fixed after this critique: LL-02 |
| F10 | P2 | Open. The count mismatch seen locally comes from the test data; the code path is real |
| F11 | P2 | Open: remove one of the two submit buttons. Left because it changes which control a raider has learned |
| F12, F13, F14 | P2 | Open (F13, F14 are copy) |
| F15 to F18, F20 to F22 | P2 | Open |
| F19 | P2 | Fixed after this critique: DS-08 |
| F23 | P2 | Fixed [`a1a53c61`]: the menu opens on-screen on a phone (O) |
| F24 | P2 | Open |
| F25 | P2 | Fixed [`a1a53c61`] (O) |
| F26 | P2 | Partly: the header text, both warnings and the resubmit block use tokens now [`a1a53c61`]. The bracket colours themselves are still raw classes; DESIGN.md has no bracket-colour rule |
| F27 | P2 | Fixed [`a1a53c61`] (C: the warning could not be shown without writing data) |
| F28 | P2 | Partly [`a1a53c61`]: readable colours and a real icon (C). The sentence is unchanged |
| F29 to F38 | P2 | Open |
| F39 to F55 | P3 | Open |

## Run notes

- The detector ran once for all routes (Assessment B is shared with the Master Sheet critique).
- F27 and F28 are inferred by the reviewer: the duplicate and deadline warnings could not be shown without writing data through autosave.
- The snapshot was not written with `critique-storage` (local-only run; see the Master Sheet report). First run for this target, no trend yet.

Questions skipped: delegated run

---

# Appendix: the design review in full (Assessment A)

Screenshot and script names in this appendix refer to working files that were kept outside the repo.


Reviewer A, isolated. No detector or axe run. Evidence: the 16 provided captures, 23 extra captures in `crit\A-ll\shots\`, DOM and accessibility-tree probes, and source reads. No write requests were made (every capture logged `posts: []`); confirm dialogs were opened and dismissed with Escape.

Extra captures referenced below (all in `...\crit\A-ll\shots\`): `rejected-dark-390-scrolled2.png`, `rejected-dark-375x667-scrolled.png`, `draft-light-1440-full.png`, `draft-dark-1440-moremenu.png`, `draft-dark-1440-unranked.png`, `draft-dark-390-moremenu.png`, `draft-dark-390-unranked.png`, `draft-light-1440-picker.png`, `rejected-dark-390-picker.png`, `ranked-dark-1440-scrolled.png`, `ranked-light-1440-editconfirm.png`, `draft-dark-390-howto.png`, `draft-light-390-collapsed.png`, `disc-dark-390-sheet1.png`, `disc-light-390-bottom.png`, `disc-light-1440-raidloot.png`.

## 1. Design specificity verdict

The information architecture is unmistakably this product: the ranked editor is the guild's 50-rank, six-bracket Google Sheet rebuilt in the browser, with allocation points, Reserved/Limited/Unlimited classification, boss names and Wowhead-coloured item links, and the Discovery picker encodes the Forever rules (five needs, a 10-point budget, Big/Medium/Standard costs, per-spec defaults) in a guided flow no other product would ship. The visual and interaction language does not carry that specificity. The ranked editor is a spreadsheet transplanted cell by cell into generic rounded form pills: 100 identical "Select item" pills, rainbow gradient rank cells, raw Tailwind palette tints and a SaaS status card. Strip the item names and it could be any priority-matrix form. It also treats every state the same: an approved list, a draft and a sent-back list all render as the same 100-pill editor, so the screen never tells the story of the list's lifecycle. The Discovery picker is the opposite: crafted, calm, phone-first, one question at a time, grounded in this product's rules. The page holds two design maturities side by side, and the older one is the one most raiders use.

## 2. Heuristic scores (23 / 40)

| # | Heuristic | Score | Key issue | Fixes that earn the next point |
|---|---|---|---|---|
| 1 | Visibility of system status | 2 | Ranked autosave is silent; a never-sent Discovery list shows no status; screen readers hear a "deadline passed" warning that is not on screen; "22 items ranked" disagrees with the 5 items shown | F9, F5, F8, F10 -> 3 |
| 2 | Match with the real world | 2 | "Rejected" / "Sent back" / "Needs revision" / "Pending"; "Looks right" for a submit; "desirability levels"; the edit confirm never says whether the approved list keeps counting | F13, F33, F29 -> 3 |
| 3 | User control and freedom | 3 | Escape, Cancel, Undo for approved removals and a safe-default edit confirm exist; but Discovery picks vanish on navigation, collapsed brackets are unreachable by keyboard, a cleared draft slot has no undo | F4, F7, F52 -> 4 |
| 4 | Consistency and standards | 2 | Two submit buttons with two labels for one action; Loot #1 / Slot 1 / Item #1; raw palette classes against DESIGN.md | F11, F13, F14, F26 -> 3 |
| 5 | Error prevention | 3 | Live bracket validation, disabled duplicates, Reserved-alone lock, leave guard on the ranked editor; but no guard on Discovery, inert approved slots look editable, approved-list remove rules unexplained, 24px remove targets | F4, F32, F30, F31 -> 4 |
| 6 | Recognition rather than recall | 2 | Mobile picker never says which rank it fills; disabled items unexplained; bracket header scrolls away; unranked pool hidden in an overflow menu; Discovery point costs never stated | F15, F16, F36, F22, F35 -> 3 |
| 7 | Flexibility and efficiency | 2 | Import BIS, search and desktop drag exist; the pool is drag-only, unusable on a phone, and announces raw ids to keyboard drag | F6, F22, F24 -> 3 |
| 8 | Aesthetic and minimalist design | 2 | Phone sticky stack eats the screen; light-theme rule text invisible; approved list is a wall of empty pills; officer note buried | F1, F2, F3, F25, F12, F32 -> 3 |
| 9 | Error recognition and recovery | 3 | Per-slot messages name the fix ("Remove a Limited or Reserved item"); Discovery has a retry; but disabled Submit gives no reason, autosave failure shows raw server text, picker blocks items silently | F17, F18, F16 -> 4 |
| 10 | Help and documentation | 2 | Rules live in a reference modal ("Info" on phones); bracket tooltips are hover-only; first-run guidance is one line | F19, F37, F35, F48 -> 3 |

Scored on the page as a whole. The Discovery picker alone would land near 31; the ranked editor alone near 21.

## 3. Cognitive load

**Ranked editor: 6 of 8 checklist items fail (high load, critical).**
- Single focus: fail. Phase tabs, status card with up to four actions, a second resubmit block, officer note, six brackets and 100 pickers compete on one page.
- Chunking: fail. Brackets 1-4 chunk well (3 ranks), but No bracket is 14 ranks and Off-spec 24 ranks of two pickers each.
- Grouping: pass. Brackets are clearly bounded.
- Visual hierarchy: fail. Empty pills carry the same weight as chosen items; in light theme the bracket rule lines are invisible; the officer note is the quietest block in the sent-back state.
- One thing at a time: fail. The sent-back state asks the raider to read a red card, a grey note, a yellow nudge and choose between two submit buttons before touching the list.
- Minimal choices: fail (see decision points below).
- Working memory: fail. The phone picker hides which rank it fills; the bracket header (and its point budget) scrolls under the sticky card; the bracket rules live in a modal the raider must remember while editing.
- Progressive disclosure: pass, barely. No bracket and Off-spec collapse on phones; the unranked pool is over-disclosed (hidden in "...").

**Discovery picker: 1 of 8 fails (low load).** Only "Minimal choices" fails: the slot question shows 16 tiles at once (grouped Weapons 4 / Armour 8 / Accessories 4).

**Decision points over four visible options:**
1. Item picker (both widths): every item in the bracket pool, grouped by boss (Lucifron alone shows 8; 83 unranked items for the draft raider).
2. Sent-back status area (desktop): How to rank, More (...), Import BIS, Submit for review, Resubmit for review = 5 actions for one goal.
3. Unranked panel filters: slot select (19 options), By boss / By slot, All / Normal / Heroic, Match my spec, Match my armor, Match my prio = 6 controls before any item.
4. Discovery "Which slot?": 16 tiles.
5. "How to rank" modal: 6 bracket rows + 3 cost badges + 6 numbered rules + 3 notes on one screen.

## 4. Emotional journey

- **Arrival:** "Loot Lists for Mirelle" in class colour is personal and good. On a phone the title, a subtitle repeating the phase, an "Info" button, the phase select and the status card push the first rank to y=560 of 844.
- **Building (desktop, 30+ items):** the first view is a wall of empty pills. Progress is a grey "22 items ranked" that does not match what is visible. Autosave runs silently, so the raider never sees "saved"; the only save feedback is a browser leave prompt or an error toast. Valley: uncertainty.
- **Submitting (peak):** no review step; a toast says "Loot List submitted. Officers will review it." and the card turns yellow with the bare word "Pending". The peak of the task is a four-second toast.
- **Discovering a sent-back list (deepest valley):** a red-bordered card says "Rejected", a yellow block says "Sent back for changes", two primary buttons offer "Submit for review" and "Resubmit for review", and the officer's actual words sit in a muted grey box. In light theme the yellow explanation is unreadable. On a phone the whole stack is pinned and leaves 127 to 300 px to work in. This is the night-before-raid moment and it is the worst-designed state on the page.
- **Approved (end):** the green card is reassuring, but the list beneath still looks like an unfinished form, so the end of the journey reads as "not done".
- **Discovery:** the strongest emotional arc on the page: "We picked these for Holy/Disc Priest. Tap a row to change it." removes blank-page dread, the sheet asks one thing at a time, and after saving focus lands on "Saved. Officers will review your 5." The valley is silent: a raider who never presses "Looks right" sees a complete-looking list with no hint officers have nothing, and any picks made are lost if the tab closes.

Reassurance gaps at the three high-stakes moments: saving (ranked: none shown; Discovery: none until submit), submitting (transient toast only), sent back (contradictory, duplicated, unreadable in light).

## 5. Strengths

1. **The Discovery need picker is the model for the rest of the page.** Spec defaults ("We picked these for Holy/Disc Priest"), one question per sheet step with Back, cost told by word and dots rather than traffic colours, a budget meter whose sentence is the live region, rows that scroll clear of the sticky footer (`scrollMarginBottom` from the measured footer), and a status line that takes focus after save. It is guided, phone-first and honest about state once a list exists.
2. **Approved-list edits are guarded with honest, specific copy and a safe default.** "Editing drops this list back to a draft ... officers stop seeing it until you resubmit." with focus on "Leave it approved" (`ranked-light-1440-editconfirm.png`); the Discovery equivalent ("Change my 5" / "Keep it") and "Your recent changes were rejected. Your last approved list is still active." name the consequence before it happens.
3. **Validation speaks in fixes, not codes, at the slot.** Per-slot messages say "Remove a Limited or Reserved item", "Change one Trinket item", "Remove one item from this rank"; brackets count their errors in a button that expands the list; the ranked editor's autosave saves on tab hide and reconnect and asks before closing with unsaved edits.

## 6. Findings

Format: severity | heuristic | location | problem | fix | evidence | small-fix.

### P0

**F1** | P0 | H8, H1 | `rejected-dark-375x667-scrolled.png`, `rejected-dark-390-scrolled2.png`; `LootListContent.tsx:1686` (`sticky top-14 sm:top-0` wraps phase select, status card, officer note and the resubmit nudge through ~1996)
On a phone the sent-back list pins the phase select, the full status card, the officer note and the yellow nudge: about 485 px. At 390x844 about 300 px is left to edit; at 375x667 about 127 px (two thirds of one rank card). At 320x568 almost nothing is left (inferred: 512 px below the app bar against a stack of about 485 px that only grows as text wraps; that capture stalled on the skeleton). The raider fixing a sent-back list the night before raid cannot see the list they are fixing.
Fix: make the wrapper `sm:sticky sm:top-0` so nothing but the app bar pins on phones; if a pinned action is wanted, add a one-line bottom bar ("Sent back · Resubmit for review") in the thumb zone instead of pinning the card.
Evidence: observed. small-fix: yes (one class for the unpin; the bottom bar is ~25 lines).

### P1

**F2** | P1 | H8, H4 | `lootlist-rejected-light-1440.png`, `lootlist-rejected-light-390.png`; `LootListContent.tsx:1964-1996`
Light theme: "Sent back for changes" and "Officers sent this list back..." are `text-yellow-200/90` and `/70` on `bg-yellow-900/20` over the cream page, roughly 1.2:1, unreadable. The nudge also uses an emoji (⚠️) as its icon.
Fix: render with the standby/warning status treatment DESIGN.md prescribes (fill-paired foreground or `text-foreground` on a `bg-standby/10` + `border-standby` surface) and a HugeIcon.
Evidence: observed. small-fix: yes.

**F3** | P1 | H1, H8 | `lootlist-ranked-light-1440.png`, `lootlist-draft-light-1440.png`, `draft-light-1440-full.png`; `LootListContent.tsx:687-694`, `:2077` and siblings (`textColorClass: 'text-red-200'`, `text-orange-200`, `text-yellow-200`, `text-amber-200`, `text-green-200`, `text-blue-200`)
Light theme: every bracket's rule line is near-invisible, including the live counter "Allocation Points: 1/3", "Max 3 allocation points per bracket", "Still considered main-spec priority" and "Off-spec items to support guild flexibility". The one live rule meter in the editor cannot be read.
Fix: subtitle in `text-foreground-secondary`, counter in `text-foreground tabular-nums`; keep bracket colour only in the left border.
Evidence: observed. small-fix: yes.

**F4** | P1 | H5, H3 | `NeedPicker.tsx:302-310` (picks live in local `edited` state), `LootListContext.tsx:1038-1056` (leave guard keyed to ranked `rankings` only), `LootListContent.tsx:2058` (key resets the picker on phase, character or spec change)
Discovery picks are local until "Looks right" / "Save my 5". Navigating to another page, switching phase or character, reloading, or the phone discarding the backgrounded tab drops them with no prompt and no "unsaved" marker. The raider who set their 5 between pulls and switched to Discord loses them silently.
Fix: while `changed`, show "Not sent yet" in the footer above the button and register a `beforeunload` guard in NeedPicker; optionally persist `edited` to sessionStorage keyed by character and phase.
Evidence: read. small-fix: yes for marker plus guard; no for persistence.

**F5** | P1 | H1 | `lootlist-discovery-*-1440.png`, `lootlist-discovery-*-390.png`; `NeedPicker.tsx:136` (`if (status === null) return null`)
A Discovery list that has never been sent shows no status. The raider sees five filled rows, "We picked these for Holy/Disc Priest" and a full 10/10 meter, which reads as done. Nothing says officers have nothing yet.
Fix: for `status === null`, show the Draft badge and a sentence such as "Not sent yet. Officers can't see your 5 until you send it." (owner signs off copy).
Evidence: observed. small-fix: yes.

**F6** | P1 | H7, H8 | `draft-dark-390-unranked.png`; `LootListContent.tsx:2307-2322` (fixed `w-80` panel in the flex row), `:506-575` (MobileRankCard has no DroppableSlot)
On a phone, "Show 83 unranked" docks a 320 px panel beside the list and crushes the editor to a 38 px sliver (panel measured at x=54, w=320 of 390). Phone rank cards are not drop targets, so the pool cannot add anything on a phone at all: it is a read-only list that disables the editor.
Fix: hide the menu entry below `sm`, or render the pool as a full-screen sheet (adding a tap-to-add path is a larger change).
Evidence: observed. small-fix: yes (hide on phones).

**F7** | P1 | H3, H4 | `draft-light-390-collapsed.png`; DOM probe: every bracket header is a `DIV` with no role, tabindex or aria-expanded; `LootListContent.tsx:676-679`, initial collapse set `:962-964`
Below `sm`, bracket headers collapse and expand on a click-only div. No bracket (14 ranks) and Off-spec (24 ranks) start collapsed, so keyboard and screen-reader users on a phone or at 200% zoom cannot reach 38 of 50 ranks.
Fix: render the header toggle as `<button aria-expanded aria-controls>` below `sm`.
Evidence: observed (DOM). small-fix: yes.

**F8** | P1 | H1, H9 | accessibility snapshot of the rejected list (no deadline set, no duplicates) still exposes "Deadline for Phase ... Changes will require officer approval." and "Warning: Some items are on your list too many times..."; `LootListContent.tsx:1998-2031`
The deadline and duplicate banners are always rendered and only collapsed with `grid-template-rows: 0fr`, so screen readers announce a passed deadline and a duplicate error that do not exist. The deadline sentence also renders with an empty date ("passed .").
Fix: render each banner only when it applies, or add `hidden` / `inert` when collapsed.
Evidence: observed (a11y tree). small-fix: yes.

**F9** | P1 | H1 | status card `LootListContent.tsx:1809-1820` (only "N items ranked"); autosave in `LootListContext.tsx:981-1036`
The ranked editor autosaves every edit after about a second but never shows "Saving..." or "Draft saved". The project rule is that local edit, saving, draft saved, pending review, sent back and approved are separate words; this screen shows none of the first three. The raider on a phone cannot tell whether the change they just made reached the server before closing the app.
Fix: expose a save state from the context (saving / saved at / retrying / failed) and print it beside "N items ranked" ("Draft saved 9:41 pm").
Evidence: read. small-fix: no (context plumbing, ~40 lines).

### P2

**F10** | P2 | H1 | DOM count: draft list shows 5 filled slots, approved list 8, both headers say "22 items ranked"; `LootListContent.tsx:1071` (`Object.keys(rankings).length`), `:255-260` and comment at `:1290-1293`
Rankings whose item is outside the character's pools render as an empty "Select item" slot yet are counted (and submitted). Here the fixture caused it (it seeds 22 items regardless of class), but the code path is real (prio or allocation changed after save). The header and the list disagree, and the hidden picks cannot be seen or removed.
Fix: count only resolvable rankings; render an unresolved one as a named row "No longer listable here: <item>. Remove".
Evidence: observed. small-fix: yes for the count; no for the row.

**F11** | P2 | H4, H8 | `lootlist-rejected-*-1440.png`, `lootlist-rejected-*-390.png`; label logic `LootListContent.tsx:1939`, nudge button `:1980-1988`
A sent-back list shows two primary buttons for one action: "Submit for review" in the status card and "Resubmit for review" in the nudge. A raider reasonably wonders whether both are needed.
Fix: when `isRejectedAwaitingResubmit`, drop the status-card button and keep one "Resubmit for review".
Evidence: observed. small-fix: yes.

**F12** | P2 | H8, H1 | `lootlist-rejected-light-1440.png`; `LootListContent.tsx:1957` (`bg-black/20` box)
The officer's note, the only specific instruction, is a muted grey (light: muddy taupe) box under the buttons, while a generic yellow paragraph gets the emphasis.
Fix: one sent-back block: heading "Sent back for changes", then "Officer note:" with the note in `text-md text-foreground`, then the single resubmit button.
Evidence: observed. small-fix: yes.

**F13** | P2 | H4, H2 | status card "Rejected" (`LootListContent.tsx:1061-1069`), nudge "Sent back for changes", tab icon ✗ / Cancel icon (`:1704-1707`, `:1772-1779`), "Pending" with no object
Four words and two icons for two states. "Rejected" reads as final when officers expect the list back in minutes; "Pending" doesn't say pending what. SKILL vocabulary is "sent back" and "pending review".
Fix: "Sent back" and "Pending review" in labels; matching icon. Owner signs off copy.
Evidence: observed. small-fix: yes.

**F14** | P2 | H4 | `LootListContent.tsx:766-768` ("Loot #1/#2"), `:522` ("Slot 1/2"), `:1084-1085` ("Missing Item #2 selections" / "Your Item #2 column"), How to rank `:2191` ("50 desirability levels")
Three names for the two choices per rank, and "rank" in the editor versus "desirability level" in the help. The empty-column confirm talks about a "column" phones don't have.
Fix: one term everywhere ("Slot 1 / Slot 2" or "1st / 2nd choice"), "rank" in the modal.
Evidence: read and observed. small-fix: yes.

**F15** | P2 | H6, H1 | `rejected-dark-390-picker.png`; `SearchableItemSelect.tsx:488-520`
The phone picker is a full-screen list with no title: it never says which rank and slot it fills. Cancel is top right, out of thumb reach. The overlay has no `role="dialog"` or name.
Fix: pass a label ("Rank 47 · Slot 1") into a header line; `role="dialog" aria-modal aria-label`.
Evidence: observed. small-fix: yes.

**F16** | P2 | H9, H6 | `draft-light-1440-picker.png`, `rejected-dark-390-picker.png`; `SearchableItemSelect.tsx:431-434`, `:548-556`
Items already listed or at their copy limit are only dimmed to 50% with no reason. In dark theme dimmed epic purple reads as a visited link, not as unavailable.
Fix: a trailing "Already listed" chip on disabled rows and `aria-disabled` with that reason.
Evidence: observed. small-fix: yes.

**F17** | P2 | H9, H1 | `LootListContent.tsx:1929-1941`
"Submit for review" disables on validation errors or duplicates with no reason beside it; the errors may be in a bracket header far below or above.
Fix: when disabled for errors, a line under the button ("Fix 2 errors in Bracket 1 first") that scrolls to the first error.
Evidence: read. small-fix: yes.

**F18** | P2 | H9 | `LootListContext.tsx:1010` (`showNotification('error', error.message ...)`)
After three failed autosave attempts the toast shows the raw server error text.
Fix: a fixed sentence: "Couldn't save your last change. Check your connection; we'll try again."
Evidence: read. small-fix: yes.

**F19** | P2 | H10, H6 | `components/ui/info-tooltip.tsx:35-48`; headers `LootListContent.tsx:681-688`
Bracket and allocation-point tooltips open on mouse hover only, on a non-focusable span. On a phone, tapping the "i" toggles the bracket collapse instead. The SKILL rule is "Actions are never hover-only".
Fix: make the icon a button that toggles on click and focus, and stop propagation to the header.
Evidence: read. small-fix: yes.

**F20** | P2 | H8, H3 | `draft-light-1440-full.png` (No bracket and Off-spec tables cut mid-row); `LootListContent.tsx:753` (`max-h-[70vh] overflow-y-auto`)
Each bracket table is its own scroll box, so the 14-row and 24-row brackets scroll inside the page; wheel scrolling gets captured and the page has nested scrollbars.
Fix: drop `max-h` and `overflow-y-auto`; keep horizontal overflow only.
Evidence: observed. small-fix: yes.

**F21** | P2 | H8 | `draft-dark-1440-unranked.png`; fixed 1024 px colgroup `LootListContent.tsx:756-762`
With the unranked panel open at 1440, the table loses its Loot #2 Details column and clips the Loot #2 picker; reaching slot 2 needs sideways scrolling.
Fix: when the panel is open, hide the two Details columns and show boss and classification under each item.
Evidence: observed. small-fix: yes.

**F22** | P2 | H6, H7 | `draft-dark-1440-moremenu.png`; `LootListContent.tsx:1864-1890`
The unranked pool, the fastest way to build a 30+ item list, hides in the "..." menu next to the destructive "Clear list".
Fix: a visible "Unranked (83)" outline button in the action row at `sm+`; leave Clear list in the menu.
Evidence: observed. small-fix: yes.

**F23** | P2 | H8 | `draft-dark-390-moremenu.png`; `LootListContent.tsx:1864` (`absolute right-0 w-48`)
On a phone the "..." menu opens off the left edge: "Show 83 unranked" and "Clear list" are clipped, and the menu covers "Submit for review".
Fix: anchor `left-0` below `sm`, or use the shared dropdown primitive with collision handling.
Evidence: observed. small-fix: yes.

**F24** | P2 | H7, H10 | `LootListContent.tsx:124-136` (UnrankedDraggable), DndContext `:1609-1619` (no `accessibility` prop)
Pool items can only be dragged, nothing says so, and keyboard drag uses dnd-kit's default announcements, which read raw ids ("unranked:<uuid>", "50-1") to screen readers. The SKILL rule is "Never print an id".
Fix: a hint line in the panel header ("Drag an item onto a rank") and custom announcements built from item names and "Rank 47, slot 1".
Evidence: read. small-fix: yes.

**F25** | P2 | H8 | `lootlist-ranked-light-1440.png`, `draft-light-1440-full.png`; `LootListContent.tsx:293` (`text-foreground` on `getRankColor` gradients, `:79-86`)
Light theme: rank numbers (the row's identity) are near-black on dark red, orange, green and blue gradients and are barely legible.
Fix: `text-white` on the gradient in both themes, as MobileRankCard already does.
Evidence: observed. small-fix: yes.

**F26** | P2 | H4 | `LootListContent.tsx:79-96`, `:291`, `:581`, `:2005`, `:2025`, `:2066-2133`
DESIGN.md breach: bracket headers, rank cells, row error tint, duplicate and deadline banners use raw palette classes (`red-200`, `yellow-900/20`, `bg-red-800` ...). This is the root cause of F2, F3, F25, F27, F28, and the row error tint `bg-red-900/20` is indistinguishable from Bracket 1's red.
Fix: bracket identity as neutral surfaces with a coloured left border from a small named token set; errors on `--destructive`. DESIGN.md gap: it has no rule for bracket/rank identity colours, so the screen fell back to the raw palette; record one.
Evidence: read. small-fix: no.

**F27** | P2 | H8 | `LootListContent.tsx:2025` (`bg-red-900/50 border-red-500 text-red-300`)
The duplicate-items warning, built for dark, will render pink text on a muddy brown wash in light theme. Not observed (writing a duplicate would autosave to shared data).
Fix: the `Alert` destructive variant.
Evidence: inferred. small-fix: yes.

**F28** | P2 | H8 | `LootListContent.tsx:2005-2012`
The deadline-passed banner repeats F2's yellow-on-yellow palette, uses an emoji (⏰) as its icon, and "Changes will require officer approval" is true of every change, so it says nothing specific.
Fix: standby Alert with an icon; say what is different after the deadline.
Evidence: inferred. small-fix: yes.

**F29** | P2 | H2, H1 | `ranked-light-1440-editconfirm.png`; `LootListContent.tsx:1903-1906`
"...it returns to a draft and officers stop seeing it until you resubmit" does not say whether the Master Sheet keeps using the approved list meanwhile. The evening before raid that is the only question that matters.
Fix: one clause stating what loot decisions use while the list is a draft (owner confirms the rule, signs off copy).
Evidence: read. small-fix: yes.

**F30** | P2 | H4, H5 | `lootlist-ranked-*.png`; `LootListContent.tsx:909-930`; `SearchableItemSelect.tsx:333-349`
On an approved list the unlabelled ✕ removes an item and keeps approval, while any other change drops the list to draft. Two rules on one screen, signalled by a bare icon next to "Edit list".
Fix: a one-line hint under the status card ("You can remove items without review. Adding or moving items needs a resubmit.") and a labelled remove control.
Evidence: observed. small-fix: yes.

**F31** | P2 | H5 | `SearchableItemSelect.tsx:346` (`w-6 h-6 min-h-0`); Undo chip `LootListContent.tsx:302-309`
The remove ✕ is 24x24 and the Undo control is an 11 px text chip, both under 44 px, next to item names that open Wowhead.
Fix: 44 px hit areas via padding or a pseudo-element.
Evidence: observed. small-fix: yes.

**F32** | P2 | H8, H5 | `lootlist-ranked-*.png`, `ranked-dark-1440-scrolled.png`; `SearchableItemSelect.tsx:301-308` (inert style is full-contrast `text-foreground border-border-strong`)
An approved list renders every empty slot as a full-contrast "Select item" pill that does nothing when tapped (aria-disabled, no chevron, cursor auto). The finished list reads as an unfinished form, and taps fail silently.
Fix: render inert empty slots as a muted dash with no pill border, or fold empty ranks behind "Show empty ranks" when approved.
Evidence: observed. small-fix: yes (the dash).

**F33** | P2 | H2, H1 | `lootlist-discovery-*.png`; `NeedPicker.tsx:76-77`, `:639-643`
"Looks right" and "Save my 5" both send the list to officer review (per the component's own header comment), but neither label says so. "Save" is not "submit".
Fix: "Send my 5 to officers" (or "Looks right, send it"); owner signs off copy.
Evidence: observed and read. small-fix: yes.

**F34** | P2 | H6, H9 | `disc-dark-390-sheet1.png`; `NeedQuestionFlow.tsx:386-412`
Blocked slot tiles ("That need is already in your 5") show only a dashed border, the same style the list uses for an empty row; the reason is `sr-only` until tapped.
Fix: visible small text under the tile label ("In your 5").
Evidence: observed. small-fix: yes.

**F35** | P2 | H10, H6 | `BudgetLine.tsx:37`; `NeedCostMarker.tsx`
"10 of 10 points used" and "Big ●●●" never state the rule (Big costs 3, Medium 2, Standard 1, budget 10). A first-timer can't plan a swap until the sheet refuses one.
Fix: "Big · 3 pts" in the marker and one line under the title stating the budget.
Evidence: observed. small-fix: yes.

**F36** | P2 | H6 | `draft-light-390-collapsed.png`
On a phone the bracket header, with its point budget, scrolls under the sticky card, and the rank card says only "41  Rank 41". Mid-list the raider can't see which bracket's rules apply.
Fix: name the bracket in each card header ("Rank 41 · Bracket 4").
Evidence: observed. small-fix: yes.

**F37** | P2 | H10 | `LootListContent.tsx:2033-2042` (line 2038)
First-run guidance is one line, tells phone users to "Click any empty slot", and says nothing about brackets, allocation points or Reserved/Limited until an error fires.
Fix: "Tap" on touch; add one sentence: "Brackets 1-4 each have 3 points: Reserved and Limited items cost 1."
Evidence: read. small-fix: yes.

**F38** | P2 | H4 | `SearchableItemSelect.tsx:285-289` (`role="combobox" aria-haspopup="listbox"`), options are plain buttons, no ArrowUp/ArrowDown handling, no `listbox`/`option` roles, mobile overlay has no dialog role or focus trap
The picker announces a listbox it does not provide; keyboard users Tab through every item; on phones focus can leave the overlay.
Fix: listbox/option roles with arrow-key navigation and `aria-activedescendant`; dialog semantics on the overlay.
Evidence: read. small-fix: no.

### P3

**F39** | P3 | H4 | `LootListContent.tsx:301`, `:382`, `:527`
"Removed" on an approved-list removal uses the success green badge, so a removal reads as an achievement.
Fix: muted neutral badge.
Evidence: read. small-fix: yes.

**F40** | P3 | H6 | `disc-dark-390-sheet1.png`, `lootlist-discovery-*.png`; `need-slot-icons.ts:33-53`
Eight slots share one target icon: Trinket, Legs, Shoulders, Wrist and Ranged look identical in the sheet and the list.
Fix: distinct glyphs where any exist; drop the icon where none fits.
Evidence: observed. small-fix: yes.

**F41** | P3 | H6 | `NeedQuestionSheet.tsx:94-108`
The sheet header ("Which slot? Question 1") never says which number is being changed.
Fix: subtitle "Changing number 2: Trinket, Healing".
Evidence: observed. small-fix: yes.

**F42** | P3 | H2 | `lootlist-discovery-*.png`; `LootListContent.tsx:1631-1635`
Discovery subtitle says "Rank your preferred items for Phase 1" above a picker that ranks no items.
Fix: picker-mode subtitle "Pick your 5 gear needs for Phase 1 (...)".
Evidence: observed. small-fix: yes.

**F43** | P3 | H8 | `disc-light-390-bottom.png`; `NeedPicker.tsx:403-421`, `:615-617`
About 160 px of dead space under the last row: the list is padded by the footer's height although the sticky footer is already in flow.
Fix: drop the `paddingBottom` write; keep the CSS variable for scroll margins.
Evidence: observed. small-fix: yes.

**F44** | P3 | H8 | `lootlist-discovery-light-1440.png`; `NeedPicker.tsx:537` (`mx-auto max-w-xl`)
At 1440 the Your 5 column is centred while the title, phase pill and Your 5 / Raid loot switch are left-aligned: two axes and a 285 px dead gutter. Raid loot uses full width.
Fix: drop `mx-auto`.
Evidence: observed. small-fix: yes.

**F45** | P3 | H8 | `lootlist-discovery-light-*.png`; `NeedPicker.tsx:543-556`
Priest's white class colour leaves the spec chip dot invisible in light theme and greys the name so it looks disabled.
Fix: `classTextColor` for the dot as well, or a ring around it.
Evidence: observed. small-fix: yes.

**F46** | P3 | H2, H6 | `lootlist-*-390.png`; `LootListContent.tsx:1704-1716`
The phone phase select uses unexplained symbols in option text: ★ (has an active raid) and ✓ ⏳ ⚠ ✗; screen readers say "black star".
Fix: words ("P1 MC, Onyxia · Approved").
Evidence: observed. small-fix: yes.

**F47** | P3 | H1 | `LootListContent.tsx:1772-1779`
Desktop phase tabs show list status as an unlabelled icon; screen readers get no status.
Fix: `sr-only` status word.
Evidence: read. small-fix: yes.

**F48** | P3 | H10, H4 | `lootlist-*-390.png`; `LootListContent.tsx:1669-1670`
"How to rank" becomes "Info" on phones, the vaguest label for the only rules help.
Fix: "Rules" or "How to rank" at both widths.
Evidence: observed. small-fix: yes.

**F49** | P3 | H4 | `draft-dark-390-howto.png`; `LootListContent.tsx:2203-2208`
The How to rank bracket dots (accent, yellow-400, success, info) don't match the editor's bracket colours (orange, yellow, amber, green, blue gradients).
Fix: share one bracket colour map.
Evidence: observed. small-fix: yes.

**F50** | P3 | H4 | `LootListContent.tsx:2213` (`font-mono` on bracket levels)
DESIGN.md breach: monospace is reserved for type-to-confirm targets and invite codes.
Fix: `tabular-nums` in Poppins/Figtree.
Evidence: read. small-fix: yes.

**F51** | P3 | H8 | `lootlist-*-390.png`; `LootListContent.tsx:584-589`
Phone rank cards print the number twice ("50" badge plus "Rank 50"), spending the space F36 needs.
Fix: badge plus bracket name.
Evidence: observed. small-fix: yes.

**F52** | P3 | H3 | `SearchableItemSelect.tsx:338-344` (clear), autosave
Clearing a draft slot with ✕ is instant and autosaved within a second; the only way back is to search for the item again.
Fix: an "Undo" toast after a clear.
Evidence: read. small-fix: yes.

**F53** | P3 | H1 | `LootListContext.tsx:1184-1188`
The submit moment, the peak of the task, is a transient toast; afterwards the card says only "Pending".
Fix: a pending sentence in the card: "Sent to officers on <date>. Approved will show here."
Evidence: read. small-fix: yes.

**F54** | P3 | H1 | `lootlist-draft-*.png`; `LootListContent.tsx:1051-1059`
Draft, the one state that needs the raider's action, is the quietest card (no tint, the word "Draft" only, and no "not sent" wording).
Fix: "Draft · not sent to officers".
Evidence: observed. small-fix: yes.

**F55** | P3 | H8 | `lootlist-*-390.png`
On a phone the phase is named three times (subtitle, select, card heading) and the first rank starts at y=560 of 844.
Fix: drop the subtitle's phase clause when the card shows it; tighten the title at `<sm`.
Evidence: observed. small-fix: yes.

## 7. Persona red flags

**Raider on a phone the night before raid, fixing a sent-back list (project persona).**
- The pinned stack (F1) leaves 127 to 300 px to edit (observed); at 320x568, almost nothing (inferred).
- Two submit buttons (F11) above an officer note in a muted grey box (F12); in light theme the explanation is unreadable (F2).
- The note says "move the tank trinket below your caster pieces", but the picker never says which rank it fills (F15), the bracket header and its budget have scrolled away (F36), and the ✕ is 24 px (F31).
- No "Draft saved" after the fix (F9); the toast after resubmit is the only confirmation (F53).
- The "Edit list" confirm doesn't say whether loot tonight uses the approved list (F29).

**First-time raider who does not know the guild's rules (project persona).**
- Ranked: 100 empty pills and one line of guidance (F37); the rules are behind "Info" (F48) in a reference modal using "desirability levels" (F14); bracket tooltips don't open on touch (F19); in light theme the bracket budget is invisible (F3).
- The picker dims items with no reason (F16); Submit disables with no reason (F17).
- Discovery: "Big ●●●" and "10 of 10 points used" with no stated costs (F35); "Looks right" doesn't say it sends to officers (F33); a never-sent list looks finished (F5).

**Jordan (confused first-timer).** "Rejected" plus "Sent back" plus "Submit" plus "Resubmit" (F11, F13); the ★ and ✗ symbols in the phase select (F46); "Loot #2" on desktop, "Slot 2" on the phone, "Item #2" in the confirm (F14); approved-list taps on "Select item" do nothing (F32).

**Sam (screen reader, keyboard).** Collapsed brackets are click-only divs (F7); the a11y tree announces a passed deadline and a duplicate error that aren't there (F8); the picker claims a listbox it doesn't provide and has no arrow keys (F38); keyboard drag reads uuids (F24); tooltips are hover-only (F19); phase status icons are unnamed (F47).

**Casey (distracted mobile).** Discovery picks vanish when the phone discards the tab (F4); the "..." menu opens off-screen (F23); the unranked pool crushes the list (F6); Cancel in the picker is top right (F15); the primary action is never in the thumb zone on the ranked editor (F1 fix).

**Alex (desktop power user, first list of 30+ items).** The pool is hidden in "..." (F22) and is drag-only (F24); opening it clips the slot-2 column (F21); No bracket and Off-spec are nested scroll boxes that trap the wheel (F20); every item otherwise costs open, search, pick, with no "add to next empty rank".

## 8. Provocative questions

1. Why is an approved list still rendered as the 100-slot editor? If approved meant a calm summary of the chosen items, with "Edit list" opening the editor, would F32, F30 and most of the approved-state noise disappear?
2. The team already shipped a guided, phone-first editor (the need picker). Should the ranked editor on a phone be a sortable list of chosen items with "add to next empty rank", rather than 50 stacked two-slot cards?
3. One page, two save models: the ranked editor autosaves drafts silently, the need picker saves nothing until it submits. A raider in both kinds of guild learns opposite rules. Which one should win, and how does the screen say which one is in force?
4. Is "Rejected" the right word for a list officers expect back, fixed, in ten minutes? What would the sent-back state look like if it were designed around the officer's sentence instead of around the status?
