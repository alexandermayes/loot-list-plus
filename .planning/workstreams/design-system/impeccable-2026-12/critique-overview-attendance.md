Method: dual-agent (A: af34994b204681c12 · B: a7dcbe268760e3dc6)

# Impeccable critique: Overview and Attendance

Impeccable 4.13.16, run 2026-12-16 on branch `ux/overhaul-2026-12` at `e1876ca8`, against the local app with synthetic data. Viewports 1440x900 and 390x844, light and dark. Assessment A is an isolated design review; Assessment B is the detector. Contrast figures are computed colours from the live page in the light theme. The team switch could not be tested: the test guild has no raid teams.

The scores describe the pages **before** this session's fixes. The "After this session" column says what changed.

## Design health score

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 2 | Overview never shows the officer's queue; the subtitle said "Raid night is today" on the wrong day |
| 2 | Match between system and real world | 2 | "Missed raids" lists raids the raider attended; "Counts" covers full credit and no credit |
| 3 | User control and freedom | 3 | Dismissing an "Actions needed" row is permanent, with no undo |
| 4 | Consistency and standards | 1 | One raid record read "Absent" on Overview and "Signed up only" on Attendance; one fact shows as 81%, "3.4 of 4" and "3.40 / 4.00" |
| 5 | Error prevention | 2 | The dismiss X sits beside Revise; "Create my list" is offered to a raider whose list exists |
| 6 | Recognition rather than recall | 2 | The legend sits under a 600px inner scroll; the raider's own grid row is unmarked |
| 7 | Flexibility and efficiency of use | 2 | Next in line rows cannot be reached by keyboard; the grid has no exception view |
| 8 | Aesthetic and minimalist design | 2 | A completion card takes the officer's first 260px; a 42px "+0" takes a third of the stat row |
| 9 | Recognise, diagnose, recover from errors | 2 | Overview turns failed reads into empty states |
| 10 | Help and documentation | 2 | Every explanation is a hover-only icon |
| **Total** | | **20/40** | **Acceptable, with significant issues** |

Cognitive load: 5 of 8 checklist items fail (high).

## Design specificity verdict

- **Design review:** the vocabulary is specific to WoW guilds; the structure is not. Take away the words and Overview is a stock SaaS home page: a greeting, three equal KPI cards and two equal list cards. Officers and raiders get the same composition, and the officer's version answers none of the officer's questions. Attendance is closer to the domain (the grid of raid nights is a real raid-lead artefact) but stacks the raider's stat cards on top of the officer's grid for everyone.
- **Deterministic scan:** `detect --json` on `app/(app)/overview` and `app/(app)/attendance` returned 0 findings each. The status-colour-as-text failures the review measured (F19, F20, F33) are contrast results, which the source scan does not compute.
- **Visual overlays:** none. The app's Content Security Policy blocks the overlay script, as on the Master Sheet.

## Overall impression

Attendance has the right idea ("Which raids counted?" is honest and driven by the scoring engine), and the two pages still disagree about the same raider's record. Overview greets everyone warmly and tells an officer nothing about tonight. The single biggest opportunity is a role-aware Overview: an officer's first card should be what is waiting on them.

## What is working

1. **"Which raids counted?"** One row per raid with the recorded state and whether it counts, from the engine's own list rather than a guess.
2. **The setup guide for a new officer.** Done steps quietened, one step open, one call to action, real progress semantics.
3. **The grid does not rely on colour alone.** Every cell has a letter and an accessible name, including "outside the scoring window".

## Priority issues

- **[F1 · P0] Overview contains no officer work.** An officer with 2 lists waiting sees only their own raider cards; the count is loaded and never shown. Open, owner: it is a new card with new wording, not a small fix. Command: `/impeccable shape`.
- **[F3 · P1] "Raid night is today" was off by a day.** It showed all through the day before a raid and never on the day. Fixed: calendar days in the guild's timezone [`6bf7eb99`] (unit tests).
- **[F5 · P1] One raid, two states.** Overview said "Absent" where Attendance said "Signed up only". Fixed: Overview now takes the word from Attendance's own list [`6bf7eb99`]. The changed words are in the sign-off table.
- **[F4, F6, F7 · P1] The numbers and words do not reconcile.** "Missed raids" includes late and excused nights, "Counts" does not say whether credit was earned, and 81% sits beside 3.40 of 4.00 with no bridge. Open: all three are wording and need sign-off.
- **[F8 · P1] Every explanation is hover-only.** Open: the shared `InfoTooltip` needs a button, focus and Escape (about 25 lines, shared by many pages, so it wants its own tested change).

## Persona red flags

- **Officer before raid:** no queue, no "who has no list", no "log tonight's raid" (F1); the top card says the guild is ready while two lists wait (F2); the only signal, a sidebar badge, is clipped under the fade at 900px tall (F18). All open.
- **Raider on a phone who thinks their attendance is wrong:** four "missed" rows include a late and an excused night (F4), the info icon does nothing on tap (F8), every row says "Counts" (F6), and nothing says who can fix a record (F28). The Overview and Attendance words now match (F5, fixed).
- **First-timer with no guild, light theme:** the three option icons and the logo were white on white (F23, fixed). "Join with Discord" still sits beside "Join Discord", which goes somewhere else (F24, open).

## Questions to consider

1. Should any user who can review lists see a "Tonight" panel first, with their personal loot cards below it?
2. Should "81%" exist at all, when the score runs on credit? Every second number for one fact invites a raider to believe they were short-changed.
3. Should Attendance split by role: a raider's view led by an open "Which raids counted?", an officer's view led by the grid sorted worst-first?
4. DESIGN.md says status is a fill, never light-surface text, but has no rule for dense letter cells. Should it gain one, or should the system gain contrast-checked status-text tokens?

## All findings: status after this session

51 findings: 1 P0, 10 P1, 25 P2, 15 P3. The full text of each is in the review below.

| Id | P | After this session |
|---|---|---|
| F1 | P0 | Open, owner |
| F2 | P1 | Open, owner: when the completion card should stop showing |
| F3 | P1 | Fixed [`6bf7eb99`] (unit tests) |
| F4 | P1 | Open, copy |
| F5 | P1 | Fixed [`6bf7eb99`] (O) |
| F6, F7 | P1 | Open, copy |
| F8 | P1 | Fixed after this critique: DS-08 |
| F9, F10, F11 | P1 | Open. F11 is one default (sort worst-first for officers), left for the owner |
| F12 to F18 | P2 | Open |
| F19 | P2 | Partly: "Late" on Overview is no longer yellow text [`6bf7eb99`]. The rest is DS-07 |
| F20 | P2 | Fixed where it shows [`6bf7eb99`]: the sent-back alert on Overview and the no-team alert on Raid Tracking use foreground text (O). The shared `Alert` is unchanged: DS-07 |
| F21, F22 | P2 | Open |
| F23 | P2 | Fixed [`6bf7eb99`]: the icons use the project's adaptive-icon class (O) |
| F24 to F34 | P2 | Open. F33 and F34 are DS-07 |
| F35 | P2 | Partly [`6bf7eb99`]: on a phone the credit reads "3.40" over "/ 4.00" instead of leaving the slash alone. The loading skeleton still stacks |
| F36 | P2 | Partly: Overview's missed-raid words now come from one list [`6bf7eb99`] |
| F37 to F45 | P3 | Open |
| F46 | P3 | Rejected: the step marker's text colour is a tested decision (`SetupGuide.test.tsx` asserts it with its contrast reason) |
| F47 to F51 | P3 | Open |

## Run notes

- The detector ran once for all routes (Assessment B is shared with the Master Sheet critique).
- The snapshot was not written with `critique-storage` (local-only run; see the Master Sheet report). First run for this target, no trend yet.

Questions skipped: delegated run

---

# Appendix: the design review in full (Assessment A)

Screenshot and script names in this appendix refer to working files that were kept outside the repo.


Evidence sources:
- Shared captures in `crit\shots\`
- My own full-page captures in `crit\A-oa\shots\` (`ov-*`, `att-*`)
- Read-only probe output (computed contrast, tab order, grid size, setup guide timing) in `crit\A-oa\probe.json`

Contrast figures come from computed colours in the live page (light theme, 1440). Nothing was saved, submitted or dismissed. I could not test the team switch: the fixture guild has no raid teams, so `TeamSelector` never renders.

## 1. Design specificity verdict

The content is specific to WoW guilds. The structure is not. Class-coloured names, class and faction greetings, phase pills with raid icons, Wowhead item links, the Reserved badge and the grid of raid nights with Warcraft Logs links all belong to this product. Take away the words and the Overview is a stock SaaS home page: a greeting hero, three equal KPI cards (score, attendance %, next session) and two equal list cards (up next, recent wins). A gym app or a course platform could ship it unchanged. Officers and raiders get the same composition. The officer's version answers none of the officer's questions (what is pending, who has no list, what blocks tonight) and leads with a celebration card instead. Attendance is closer to the domain: the grid of raid nights with glyphs is a real raid-lead artefact. But it stacks the raider's three stat cards on top of the officer's grid for everyone, sorts best-first, and puts the legend after an inner scroll. The specificity is in the vocabulary and colour, not in the information architecture, and the vocabulary disagrees with itself across the two pages.

## 2. Heuristic scores (Overview and Attendance together)

| # | Heuristic | Score | Key issue (page driving it) | Fixes that earn the next point |
|---|---|---|---|---|
| 1 | Visibility of system status | 2 | Overview never shows the officer's queue (2 pending reviews show only as a clipped sidebar badge). The subtitle says "Raid night is today" on the wrong day. Failed reads show as empty states. The setup guide appears about 4.6 s after load. | F1, F3, F14, F17 -> 3 |
| 2 | Match between system and real world | 2 | "Missed raids" lists raids the raider attended (late, benched) and excused ones. "Counts" covers both full credit and no credit. "Tied with" and "No competition" sit on the same item. (Both pages) | F4, F6, F10 -> 3 |
| 3 | User control and freedom | 3 | Mostly read surfaces with working toggles. On Overview, dismissing an "Actions needed" row is permanent with no undo. The completion card stays until it is dismissed. | F15, F2 -> 4 |
| 4 | Consistency and standards | 1 | One raid record reads "Absent" on Overview and "Signed up only" on Attendance. One attendance fact shows as 81%, "3.4 of 4" and "3.40 / 4.00". One sent-back list is "Revise", "Rejected" and "isn't submitted" on one screen. There are three spellings of no-show. Status colours and Cards break DESIGN.md. (Overview drives it) | F5, F7, F12, F25 -> 2; then F36, F19, F33, F41 -> 3 |
| 5 | Error prevention | 2 | The dismiss X sits beside Revise, turns red on hover and has no undo. "Create my list" is offered to a raider whose list already exists. The misleading "No competition" and wrong-day raid copy invite wrong decisions. (Overview) | F15, F12, F10, F3 -> 3 |
| 6 | Recognition rather than recall | 2 | The legend sits under a 600 px inner scroll and describes a green "Current week" that never appears. The raider's own grid row is unmarked. The Overview missed list must be remembered to compare with Attendance. Explanations are hover-only. (Attendance drives it) | F32, F29, F8 -> 3 |
| 7 | Flexibility and efficiency of use | 2 | Overview's Next in line rows cannot be reached by keyboard (Tab lands only on Wowhead links that open a new tab). The grid has two sort keys, no exception view and no per-night totals. Exceptions sit at the bottom of an inner scroll. | F13, F11, F26 -> 3 |
| 8 | Aesthetic and minimalist design | 2 | On the officer's Overview, a completion card takes the first 260 px. The H1 is a random 2 to 3 line greeting. Next raid and Recently received are mostly empty. On Attendance, a 42 px "+0" Role modifier card takes a third of the stat row. | F2, F37, F30, F40 -> 3 |
| 9 | Recognise, diagnose, recover from errors | 2 | Attendance has a proper ErrorState with retry. Overview turns failed reads into "No priority items yet / Create my list", "Nothing in your bags yet" and "0% 0 of 0 raids". | F14 -> 3 |
| 10 | Help and documentation | 2 | Every explanation (credit, tracked raids, score lines) is a hover-only icon that does nothing on touch or keyboard. Nothing explains why 81% is not 3.40/4.00, or who can fix a wrong record. | F8, F28, F6 -> 3 |

Total: 20 / 40.

## 3. Cognitive load

Checklist failures: **5 of 8 (high).**
- **Single focus: fail.** The officer's Overview has no primary task. A completion card, three KPI cards and two list cards compete, and none of them is officer work. Attendance gives the officer's own stat cards and the guild grid equal billing.
- **Chunking (4 or fewer per group): fail.** The Attendance legend is 9 glyph entries plus a 3-swatch week key (12 items in two loose rows). Score breakdown shows 2 tiles, a 3-line total label, 2 sentence lines and an attendance line.
- **Grouping: pass.** Cards group related data.
- **Visual hierarchy: fail.** The largest element on Overview is a random greeting. The raider's real action ("Actions needed") is the last block. A 42 px "+0" gets the same weight as the credit figure.
- **One thing at a time: pass (borderline).** The setup guide expands only the current step. The competing CTAs are counted under minimal choices.
- **Minimal choices: fail.** See the decision points below.
- **Working memory: fail.** To check attendance the raider must carry "81%, 13 of 16, Tue Dec 8 Absent" from Overview to a page that says "3.40 / 4.00" and "Tue Dec 8 Signed up only". The grid legend is read after scrolling past the grid.
- **Progressive disclosure: pass.** "Which raids counted?" and the setup steps disclose. The first one hides the evidence too well, though (F27).

Decision points with more than four visible options:
1. Overview, sent-back raider (`ov-rejected-light-1440.png`): 7 actions for one task. Phase pill "Revise", "View all lists", alert "Review lists", Next in line "Create my list", "View Master Sheet", dismiss X, "Revise".
2. Overview, officer (`ov-officer-light-1440.png`): 13+ targets above any officer work. Phase pill, "View all lists", "Dismiss", 5 Next in line rows (each with a row target plus a Wowhead link), 3 low-competition links, "View Master Sheet".
3. Overview, officer with nothing set up (`ov-emptyofficer-light-1440.png`): 8. "Share invite", step 5 and step 6 expanders, dismiss guide X, phase pill, "View all lists", "Create my list", "View Master Sheet". The solid black "Create my list" outweighs the real next step.
4. Attendance legend: 12 codes to decode before the grid can be read.
5. Newcomer: 5. "Find my guild", code field plus "Join", "Create guild", sidebar "Create a guild", sidebar "Join Discord" (a name collision with "Join with Discord", F24).

## 4. Emotional journey

- **Newcomer, no guild.** "Welcome to LootList+" with three clear doors, and a calm "Not sure which to pick?" line that reassures well. In light theme all three door icons and the logo are invisible white SVGs (F23), so the cards open with a 70 px hole and look broken at the first impression. The sidebar shows five greyed destinations and a bright orange "Create a guild" that competes with the three cards. No peak. A small valley at first sight.
- **Officer before raid (desktop).** A fun flavour greeting, then "Raid night is today. Flasks ready?" on the day before raid (F3). Then the biggest card on the page: "Emberwatch is ready for loot. All 6 steps complete." That is the emotional peak, and it is false comfort: two lists are waiting for review, and the only signal is a "2" badge clipped under the sidebar's fade (F18). The page ends on the officer's personal "Won 0 of 22 items / Nothing in your bags yet". The end is deflating and irrelevant, and the officer leaves without learning what blocks tonight. Peak and end are both wrong.
- **Raider on a phone who thinks their attendance is wrong.** Overview says "81%, 13 of 16 raids", then "Missed raids" with four rows, one of them Late (attended) and one Excused. That is the first trust crack (F4). The card does not link anywhere. On Attendance the 81% is gone. They get "Credit 3.40 / 4.00" in low-contrast green, and tapping the info icon does nothing on a phone (F8). They open "Which raids counted?" and find Tue Dec 8 listed as "Signed up only · Counts" where Overview said "Absent" (F5). "Counts" appears beside both attended and missed raids (F6). There is no reassurance and no "ask an officer" route (F28). This is the deepest valley in the product, at the moment trust matters most. The page ends on a grid where their own row is not marked (F29).
- **Raider whose list was sent back.** The alert's yellow-on-yellow text (1.75:1) says the list "isn't submitted", which reads as their own fault. A red "Rejected" badge appears at the very bottom with no reason shown. The harsh word comes last and the helpful word never comes.

## 5. Strengths

1. **"Which raids counted?" is the right idea, honestly built** (`YourRaids.tsx`, `your-raids.ts`). One row per raid with date, team, the recorded state and why it does or does not count, driven by the engine's `countedEventIds` rather than a UI guess. "Counts after the weekly reset" and "Left out of your credit" are truthful. It is a real `button` with `aria-expanded` and a 44 px row. Fix its wording (F6) and placement (F27) and it becomes the strongest trust feature in the app.
2. **The setup guide for an officer with nothing set up** (`SetupGuide.tsx`, `ov-emptyofficer-light-1440.png`). "Set up Hollowmere, 3 of 6 steps done", done steps quietened, only the current step expanded, one CTA ("Share invite"), proper `role="progressbar"` with value text, and `aria-current="step"`. It is a textbook next-step pattern. It needs to appear on time (F17) and to stop celebrating forever (F2).
3. **The grid does not rely on colour alone.** Every cell carries a glyph and an `aria-label` that includes "outside the scoring window". Another team's raid gets its own glyph so it never reads as a missed record. Names and the header are sticky, and the scroll region is focusable and named. A failed read gets `ErrorState` with retry rather than an empty grid. The accessibility intent is right; the execution of contrast and layout is what fails (F33, F31).

## 6. Findings

Ordered by severity. "Shots" means the shared captures folder, "A-oa" means my captures folder.

**F1. P0. H1/H6. Overview (officer). Overview contains no officer work.**
Location: `DashboardContent.tsx:404` (`pendingReviewCount` fetched), `:415-419` and `:850-854` (`stats` with `pendingReviews` computed and never rendered), `:1927-1930` (pending count only used as subtitle priority 3, pre-empted by the raid-night line); shots `overview-officer-light-1440.png`, A-oa `ov-officer-light-390.png`.
What is wrong: an officer with 2 lists awaiting review sees only their own raider cards. Nothing tells them that lists are pending, that raiders have no list, or that last raid's attendance is unlogged. The officer-before-raid task cannot start from Overview.
Fix: for users with `manage_submissions` or `manage_loot`, render an "Officer to-do" card first, above the setup guide. Example: "2 lists waiting for review" linking to `/loot-submissions`, using the already-loaded `pendingReviewCount`. Add a "Log tonight's raid" link to `/raid-tracking` on raid days. A "raiders with no list" count would need a new client read (follow-up, not small).
Evidence: observed. Small-fix: yes (the pending card from the existing hook).

**F2. P1. H8/H1. Overview (officer). The completion card keeps the top slot forever.**
Location: `SetupGuide.tsx:358` (`if (celebrating || allComplete)`), `:381-388` (muted 12 px ghost "Dismiss"); shots `overview-officer-light-1440.png` and `-390.png`.
What is wrong: once every step is done, "Emberwatch is ready for loot" renders on every visit until it is dismissed. It takes 260 px at both widths and gives a false all-clear to an officer with pending work.
Fix: render the celebration only while `celebrating` is true (first time), then return null when `allComplete`.
Evidence: observed and read. Small-fix: yes.

**F3. P1. H1/H2. Overview (all roles). "Raid night is today" is off by a day.**
Location: `DashboardContent.tsx:63-86` (dates at local midnight), `:1910-1916` (hours difference compared to now).
What is wrong: on Wednesday Dec 16 the subtitle says "Raid night is today. Flasks ready?" while the Next raid card says Thursday Dec 17. The code says "today" for the whole day before a raid and never on the raid day itself (the difference is negative). "Tomorrow" fires two days out.
Fix: compare calendar dates in the guild timezone. Raid date equals today gives "Raid night is today", equals tomorrow gives "Raid night is tomorrow".
Evidence: observed and read. Small-fix: yes.

**F4. P1. H2. Overview (raider). "Missed raids" lists raids the raider attended.**
Location: `DashboardContent.tsx:1143-1162`, `:2276-2302`; A-oa `ov-raider-light-390.png`.
What is wrong: the list includes Late raids (attended), Benched raids (full credit in `attendance-score.ts:39`) and Excused raids (left out of the total). The card shows "13 of 16 raids" above four "missed" rows, so the arithmetic visibly fails.
Fix: retitle to "Raids without full credit" and label each row by effect: "Missed, no credit", "Late, part credit if your guild uses a late penalty", "Excused, left out of your total". Drop benched rows.
Evidence: observed. Small-fix: yes.

**F5. P1. H4. Overview vs Attendance. One raid record has two different states.**
Location: `DashboardContent.tsx:1156` (any non-attended record defaults to `'absent'`) vs `your-raids.ts:23-28` (`getRaidState`); shots `overview-raider-light-1440.png` ("Tue Dec 8 Absent") vs A-oa `att-raider-light-1440-open.png` ("Tue, Dec 8 Signed up only").
What is wrong: the raider checking their record sees the two pages disagree about the same night.
Fix: build the Overview labels from `getRaidState` and `RAID_STATES` so both pages say the same word.
Evidence: observed. Small-fix: yes.

**F6. P1. H2/H10. Attendance (raider). "Counts" does not say whether credit was earned.**
Location: `your-raids.ts:68-72`; A-oa `att-raider-light-390-open.png`.
What is wrong: "Attended · Counts", "Late · Counts" and "Signed up only · Counts" read identically. The raider cannot tell which raids cost them. "Doesn't count" has no reason.
Fix: derive the reason from state and `counts` only (presentation, no calculation):
- Attended or benched: "Full credit".
- Late: "Counted, late penalty applies" when the guild's late penalty is on, otherwise "Full credit".
- Signed up only, no-show or no record: "Counted, no credit".
- Excused: "Left out of your total".
- Keep the reset and too-old reasons.
Evidence: observed and read. Small-fix: yes.

**F7. P1. H4/H2. Overview and Attendance. Three numbers for one fact, unreconciled.**
Location: `DashboardContent.tsx:2240-2241` (81%, 13 of 16), `ScoreSplit` line "Standing 3.4: attendance 3.4 of 4", `AttendanceContent.tsx:1110-1131` ("3.40 / 4.00", "Tracked raids 16").
What is wrong: 13/16 is 81%, but 3.40/4.00 is 85%, because excused raids leave the total and late raids may take part credit. Attendance never shows the raid count. Overview never explains the gap.
Fix: make the credit the Overview headline ("3.40 of 4.00 credit") with "13 of 16 raids attended" as the secondary line. On Attendance add a one-line summary built from the states in `yourRaids`, for example "13 attended (1 late) · 2 signed up only · 1 excused (left out)".
Evidence: observed. Small-fix: yes.

**F8. P1. H10/H6. Both pages. Every explanation is hover-only.**
Location: `components/ui/info-tooltip.tsx:35-48` (a `span` with `onMouseEnter`; the `svg` carries `aria-label` and is not focusable). The probe found no tooltip in the Overview tab order.
What is wrong: on a phone or with a keyboard, "Points earned from attending raids…", "Your attendance rate is based on…" and every score line detail are unreachable. lootlist-ux: "Actions are never hover-only."
Fix: make the trigger a `button` with `aria-describedby`. Show on focus or tap, hide on blur or Escape.
Evidence: read and observed. Small-fix: yes (about 25 lines).

**F9. P1. H8/H1. Overview (raider). The raider's own next action comes last.**
Location: `DashboardContent.tsx:2566-2619` (Actions needed after both list cards); A-oa `ov-rejected-light-1440.png` (starts at y≈790), `ov-nolist-light-390.png` (the only CTA, "Create my list", sits at y≈870 inside the Next in line empty state, below the fold).
What is wrong: the most important instruction is the least visible.
Fix: render Actions needed directly under the header and fold the resubmit alert into it. For a raider with no list, show a "Start your Phase 1 list" row in the same slot.
Evidence: observed. Small-fix: yes (move a block).

**F10. P1. H2/H4. Overview (raider). Tied and "No competition" on the same item.**
Location: `DashboardContent.tsx:2453-2473` and `:2485-2501`; A-oa `ov-officer-light-1440.png` (Aged Core Leather Gloves: "you're #1 · Tied with: Thessaly" and, below, "Aged Core Leather Gloves: No competition").
What is wrong: the two widgets use different meanings of competition, and "you're #1" in success green beside "Tied with" blurs leading and tied, which lootlist-ux forbids.
Fix: say what "tied" means (for example "Also ranked #1 by Thessaly"). Exclude items with tied characters from Low competition. Drop the green on a tie.
Evidence: observed. Small-fix: yes.

**F11. P1. H7/H8. Attendance (officer). Exceptions are sorted last, inside an inner scroll.**
Location: `AttendanceContent.tsx:168` (`sortDirection` defaults to `'desc'`), `:1189` (region max height `calc(100vh-300px)`); A-oa `att-officer-grid-bottom-light-1440.png`.
What is wrong: the 24 rows sit in a 600 px region (scrollHeight 1170). The raiders with problems (Wendeline 2.00, Fenwick 3.00, Mirelle 3.40) are hidden at the bottom.
Fix: default to credit ascending for officers (problems first).
Evidence: observed. Small-fix: yes.

**F12. P2. H4/H5. Overview (sent-back raider). Three words for one state, and the wrong CTA.**
Location: `DashboardContent.tsx:2025` ("Revise"), `:2086-2088` ("isn't submitted… until you resubmit"), `:2591` (StatusBadge "Rejected"), `:2383-2389` ("No priority items yet… Create my list"); A-oa `ov-rejected-light-1440.png`.
What is wrong: the alert misstates a list an officer sent back. "Create my list" is offered to someone whose list exists.
Fix: use one word, "Sent back", everywhere. Alert copy: "An officer sent back your Phase 1 list. Fix it and resubmit so officers can review it." In the Next in line empty state, when a list exists: "Your list isn't approved yet" with "Open my list".
Evidence: observed. Small-fix: yes.

**F13. P2. H7. Overview. Next in line rows are mouse-only, and the item name leaves the app.**
Location: `DashboardContent.tsx:2393-2400` (`Card` with `onClick`, no role or tabIndex), `:2409` and `ItemLink.tsx:109-110` (Wowhead in a new tab). Probe tab order: "View all lists" goes straight to "A Cauterizing Band", "A Choker…" (Wowhead links).
What is wrong: keyboard users cannot open the Master Sheet item. Mouse users clicking the most obvious target (the item name) leave for Wowhead.
Fix: make the row a `Link` to `/master-sheet?…&item=` and pass `clickable={false}` to `ItemLink`, keeping the Wowhead tooltip.
Evidence: read and observed. Small-fix: yes.

**F14. P2. H9/H1. Overview. Failed reads render as empty states.**
Location: `DashboardContent.tsx:1286-1290` and `:1302-1305` (errors ignored, so "No priority items yet / Create my list"), `:1864-1867` (received error, so "Nothing in your bags yet" with no message), `:1216-1218` (attendance failure swallowed, so "0% 0 of 0 raids").
What is wrong: this violates "Failed is not empty", and the wrong CTA invites a raider to start a new list.
Fix: add a per-widget error flag and render `ErrorState` with retry, as Attendance does.
Evidence: read. Small-fix: no (three widgets, about 40 lines).

**F15. P2. H3/H5. Overview (raider). Dismissing an action is permanent.**
Location: `DashboardContent.tsx:650-660` and `:2600-2609`; A-oa `ov-rejected-light-1440.png`.
What is wrong: the X beside "Revise" turns destructive-red on hover and hides the sent-back reminder forever in localStorage. There is no undo and no way back.
Fix: remove dismiss from draft and sent-back rows (they clear when resolved), or show a "Hidden. Undo" toast.
Evidence: read and observed. Small-fix: yes.

**F16. P2. H4. Overview. Two different "#" numbers per row.**
Location: `DashboardContent.tsx:2404` (`#{index + 1}`) vs `:2455` ("you're #{rank}"); A-oa `ov-officer-light-1440.png` (badge "#2", text "you're #3").
Fix: drop the index badge or show the queue position in it, and label the list rank in words.
Evidence: observed. Small-fix: yes.

**F17. P2. H1. Overview (officer with nothing set up). The setup guide pops in late.**
Location: `SetupGuide.tsx:319` (null while loading and on failure). Probe: the guide text appeared 4.6 s after navigation, and it was absent from A-oa `ov-emptyofficer-dark-390.png`.
What is wrong: the page jumps by about 460 px after load, or shows no guide at all if the read failed.
Fix: render a 6-row skeleton while loading, and an inline error with retry on failure.
Evidence: observed. Small-fix: yes.

**F18. P2. H1/H6. Overview (app-shell sidebar, 1440x900). The pending badge is clipped under the fade.**
Location: `Sidebar.tsx:689-695` (bottom fade); shots `overview-officer-light-1440.png` ("Loot Submissio…" and its "2" badge clipped).
What is wrong: the only pending-review signal on the page is cut off and faded.
Fix: tighten nav spacing so admin items fit at 900 px, or hide the fade when scroll is at the top. F1 removes the dependency.
Evidence: observed. Small-fix: yes.

**F19. P2. H4/accessibility. Overview. Status shown as text on light surfaces (DESIGN.md "Status renders as fills").**
Location: `DashboardContent.tsx:2016-2017` (Approved `text-success`, 2.30:1; Pending `text-yellow-500`, a raw palette class DESIGN.md bans), `:2284` (Late `text-warning`, 1.98:1 at 11 px), `:2454` ("you're #1", 2.30:1), `:2487` ("Low competition…", 2.21:1).
Fix: status fills with `-foreground` text (StatusBadge), or foreground text with a coloured dot.
Evidence: observed (computed contrast) and read. Small-fix: yes.

**F20. P2. Accessibility/H4. Overview. Warning alert text is 1.75:1.**
Location: `components/ui/alert.tsx:24` (`text-warning` on `bg-warning/10`); A-oa `ov-rejected-light-1440.png`.
What is wrong: the shared Alert primitive breaks DESIGN.md's fill rule, and the sent-back message is nearly unreadable in light theme.
Fix: body text in `text-foreground`, with the warning colour kept on the icon and border.
Evidence: observed. Small-fix: yes.

**F21. P2. H2. Overview (no raids logged). "0% · 0 of 0 raids" reads as a failing grade.**
Location: `DashboardContent.tsx:2239-2248` and `:2303-2305`; A-oa `ov-emptyofficer-light-1440.png`.
Fix: when the total is 0, show "No raids logged yet" as the headline and hide the percentage and bar.
Evidence: observed. Small-fix: yes.

**F22. P2. H8. Overview (officer with nothing set up). Competing CTAs.**
Location: `DashboardContent.tsx:2388` and `:2524`; A-oa `ov-emptyofficer-light-1440.png`.
What is wrong: the solid black "Create my list" outweighs the setup guide's accent "Share invite", the officer's real next step.
Fix: while the setup guide has an open step, render the empty-state actions as outline or ghost.
Evidence: observed. Small-fix: yes.

**F23. P2. H8. Overview (newcomer, light theme). Icons are invisible.**
Location: `WelcomeScreen.tsx:235-241, 255-261, 285-291, 330-337` (white SVGs via `<Image>`); shots `overview-newcomer-light-1440.png`.
What is wrong: the logo and all three option icons are white on white, leaving 70 px holes in each card.
Fix: inline the SVGs with `currentColor`, or add `invert dark:invert-0`.
Evidence: observed. Small-fix: yes.

**F24. P2. H2/H4. Overview (newcomer). "Join with Discord" collides with "Join Discord".**
Location: `WelcomeScreen.tsx:264` vs the sidebar "Join Discord" (the LootList+ community server).
What is wrong: same verb and noun, different meaning. A first-timer will click the wrong one.
Fix: rename the sidebar entry "LootList+ community".
Evidence: observed. Small-fix: yes.

**F25. P2. H4/H2. Both pages. One value, four names.**
Location: Overview tile "Standing" and line "Attendance +3.40"; Attendance "Attendance credit (previous 8 weeks)" and mobile "Credit"; grid column "Credit".
Fix: pick one name ("Attendance credit") for the value everywhere it appears for the raider. Keep "Standing" only if it is defined inline as "attendance credit plus modifiers".
Evidence: observed. Small-fix: yes.

**F26. P2. H7. Attendance (officer). No per-night totals.**
Location: `AttendanceContent.tsx:1227-1262` (date sub-header).
What is wrong: the officer must count glyphs down 24 rows to learn how many came on a night.
Fix: show "22/24" under each date, counted from the already-loaded attendance map (presentation only).
Evidence: observed. Small-fix: no (about 35 lines).

**F27. P2. H6/H1. Attendance (raider). The evidence is collapsed and unsummarised.**
Location: `YourRaids.tsx:14` (`open` false), placed after the three stat cards.
Fix: open by default on the raider's own view when any in-window raid lacks full credit, and show the F7 summary line in the closed state.
Evidence: observed. Small-fix: yes.

**F28. P2. H10/H9. Attendance (raider). No route to "this is wrong".**
Location: below `YourRaids` and the personal cards.
What is wrong: neither page says who can correct a record.
Fix: "Something wrong? Ask an officer to fix it in Raid Tracking." Name officers if they are already loaded.
Evidence: inferred (absence observed). Small-fix: yes.

**F29. P2. H6. Attendance. The raider's own row is unmarked in the grid.**
Location: `AttendanceContent.tsx:1266-1272`; A-oa `att-raider-light-1440-open.png` (Mirelle is not visible; she is 22nd of 24 inside the inner scroll).
Fix: tint the active character's row with a "You" tag and pin it first, or offer "Jump to me".
Evidence: observed. Small-fix: yes.

**F30. P2. H8. Attendance (officer). Personal cards and a "+0" push the grid down.**
Location: `AttendanceContent.tsx:1095-1137`, `:1119-1125`; A-oa `att-officer-light-1440.png`.
What is wrong: the officer's own three cards and the disclosure push the grid to y≈420. Role modifier spends a third of the row and 42 px on "+0", which is not attendance.
Fix: fold Role modifier into the credit card's subtitle, and collapse the personal summary to one line for users with the officer role.
Evidence: observed. Small-fix: yes.

**F31. P2. H7. Attendance. Nested vertical scroll.**
Location: `AttendanceContent.tsx:1189` (`max-h-[calc(100vh-356px)]` mobile, `-300px` desktop); A-oa `att-raider-light-390-open.png`.
What is wrong: on a phone the grid is a roughly 490 px scroll box inside a scrolling page. Wheel and touch scroll get trapped, and the legend sits below it.
Fix: let the table use page scroll with a sticky header (drop the max height), or raise it substantially. Move the legend above the grid.
Evidence: observed. Small-fix: yes.

**F32. P2. H6. Attendance. The legend is wrong, long and placed after the grid.**
Location: `AttendanceContent.tsx:1343-1375`; A-oa `att-officer-light-1440.png`.
What is wrong: "Current week" promises a green tint that never shows, because the current week is outside the scoring window and renders grey ("Week of Dec 15"). There are 12 entries.
Fix: put the legend above the grid. Group glyphs as "Credit: A, L, B · No credit: S, X, – · Left out: E". Replace the week-shade key with "Grey weeks don't count yet".
Evidence: observed. Small-fix: yes.

**F33. P2. Accessibility/H4. Attendance. Status shown as coloured text (DESIGN.md "Status renders as fills").**
Location: `AttendanceContent.tsx:1110-1114` (42 px credit `text-success`, 2.30:1), `:1277-1281` (grid credit 2.30:1, and 2.00 in yellow at 1.98:1), `:109-117` (glyph "A" 1.71:1, "L" 1.56:1, out-of-window "A" 1.33:1), `:1231-1239` (date sub-headers 1.58 to 1.90:1), `:1208-1216` (week headers 3.72:1 at 11 px, current week 2.24:1), `:1054` (mismatch heading `text-warning`).
Fix: solid status fills with `-foreground` glyphs. Credit numbers in `text-foreground` with a status dot. Date and week headers in `text-foreground-muted`.
Evidence: observed (computed). Small-fix: yes.

**F34. P2. H4. Attendance. Two states share one style, and "no credit" wears the brand colour.**
Location: `AttendanceContent.tsx:112-113` (benched and signed-up both `bg-accent/30 text-accent`).
What is wrong: Benched means full credit and Signed up only means no credit, yet they look identical apart from the letter. "No credit" is drawn in brand orange, the same colour as the week headers.
Fix: give Signed up only a problem style (for example `destructive/15` outlined) and Benched a neutral info style.
Evidence: read and observed (`att-officer-grid-bottom-light-1440.png`). Small-fix: yes.

**F35. P2. H8. Attendance (phone). Stat cards squeezed, with a skeleton mismatch.**
Location: `AttendanceContent.tsx:1103` (`grid-cols-3` at every width); `skeletons.tsx:400` (`grid-cols-1 md:grid-cols-3`); A-oa `att-raider-light-390-open.png` ("3.40 /" and "4.00" on two lines), shots `attendance-raider-light-390.png` (skeleton stacked).
Fix: use one summary card on mobile (or `grid-cols-1 sm:grid-cols-3`) and match the skeleton.
Evidence: observed. Small-fix: yes.

**F36. P2. H4. Both pages. One vocabulary, several spellings.**
Location: `your-raids.ts:14-20` ("No-show", "Signed up only"), `status-badge.tsx:33-62` ("Needs Revision", "No Show", "Signed Up"), `DashboardContent.tsx:2283` ("No show"), `:2025` ("Revise").
Fix: route every label through `RAID_STATES` and one submission-status map.
Evidence: read. Small-fix: yes.

**F37. P3. H8/H4. Overview. Random H1 greeting.**
Location: `DashboardContent.tsx:274-298` and `:1978-1980`; A-oa `ov-officer-light-390.png` ("Keep your feet on the ground, Brannock", 3 lines at 42 px, about 170 px).
What is wrong: the page's most prominent element changes every load and states no purpose.
Fix: keep the flavour as a one-line subtitle, or cap the H1 at `text-32` on mobile with a stable fallback.
Evidence: observed. Small-fix: yes.

**F38. P3. H8. Overview. Score breakdown wraps and repeats itself.**
Location: `DashboardContent.tsx:2192`.
What is wrong: "TOTAL FOR YOUR NUMBER 1 PICK" wraps to 3 uppercase lines at both widths, and "Standing 3.4: attendance 3.4 of 4." repeats the "Attendance +3.40" line.
Fix: label "Total, #1 pick" and drop one of the two attendance lines.
Evidence: observed. Small-fix: yes.

**F39. P3. H2. Overview. "Won 0 of 22 items" is ambiguous and deflating.**
Location: `DashboardContent.tsx:2512-2514`.
What is wrong: the denominator is unexplained, and the line sits above "Nothing in your bags yet".
Fix: hide it when 0, or say "0 of the 22 items on your list so far".
Evidence: observed. Small-fix: yes.

**F40. P3. H8. Overview. Empty space in the insight grid.**
Location: `DashboardContent.tsx:2178` and `:2338-2364`; A-oa `ov-rejected-light-1440.png`.
What is wrong: Next raid is two dates in a 250 px card. When there is no score card, the 3-column row leaves an empty third slot.
Fix: set the columns by card count, or move the next raid date into the header subtitle.
Evidence: observed. Small-fix: yes.

**F41. P3. H4. Overview. Cards break DESIGN.md "Card is the only card".**
Location: `DashboardContent.tsx:2529` (bordered `Card` rows inside a `Card`), `SetupGuide.tsx:360` and `DashboardContent.tsx:2123` (hand-built bordered divs).
Fix: use `variant="nested"` and `Card`.
Evidence: read. Small-fix: yes.

**F42. P3. H8. Overview (phone). Boss names truncated early.**
Location: `DashboardContent.tsx:2426` (`max-w-[100px]`); A-oa `ov-raider-light-390.png` ("Majordomo Exec…", "Sulfuron Harbing…").
Fix: remove the cap and let the row truncate at its own width.
Evidence: observed. Small-fix: yes.

**F43. P3. H4. Overview. Off-token motion.**
Location: `DashboardContent.tsx:2246` and `:2325` (`transition-all duration-500`), `SetupGuide.tsx:430` (`duration-500`).
What is wrong: DESIGN.md motion tokens are 150, 200 and 300 ms.
Fix: `duration-slow` with an explicit transition property.
Evidence: read. Small-fix: yes.

**F44. P3. H5. Overview (newcomer). The invite placeholder looks like a value.**
Location: `WelcomeScreen.tsx:307` (`placeholder="ABC123DEF456"` in medium weight).
Fix: placeholder "Paste invite code".
Evidence: observed. Small-fix: yes.

**F45. P3. Accessibility. Overview (setup guide). Small dismiss target with no focus style.**
Location: `SetupGuide.tsx:410-416` (`p-1` around a 16 px icon, about 24 px target, no `focus-visible` classes).
Fix: `size="icon"` Button (44 px on touch) with the shared ring.
Evidence: read. Small-fix: yes.

**F46. P3. H4. Overview (setup guide). Token mismatch on the current step.**
Location: `SetupGuide.tsx:458` (`bg-accent text-success-foreground`).
Fix: `text-accent-foreground`.
Evidence: read. Small-fix: yes.

**F47. P3. H4. Attendance (phone). The first row wraps differently from the rest.**
Location: `YourRaids.tsx:31` (flex-wrap below `sm`); A-oa `att-raider-light-390-open.png` (the Dec 15 row is stacked and left-aligned; the others are right-aligned).
Fix: use a two-column grid on mobile too, with a right-aligned status.
Evidence: observed. Small-fix: yes.

**F48. P3. H2. Attendance. Empty-state copy misdescribes the roster.**
Location: `AttendanceContent.tsx:1181-1182` ("No raiders with loot lists"), while the roster is every character of every member (`:823-836`).
Fix: "No guild members yet."
Evidence: read. Small-fix: yes.

**F49. P3. H4. Attendance and Overview. Emoji banners instead of Alert.**
Location: `AttendanceContent.tsx:1049-1052` and `DashboardContent.tsx:2123-2125` (hand-built warning boxes with ⚠️).
Fix: use `Alert` with a Hugeicons icon.
Evidence: read. Small-fix: yes.

**F50. P3. H2. Attendance. The subtitle promises tracking.**
Location: `page.tsx` and `AttendanceContent.tsx:1033` ("Track raid attendance and view attendance scores"). Tracking happens in Raid Tracking.
Fix: "Your credit, which raids counted, and the guild by raid night."
Evidence: observed. Small-fix: yes.

**F51. P3. Accessibility. Both pages. Every info icon is named "More info".**
Location: `info-tooltip.tsx:47`.
What is wrong: a screen reader hears the same name for every icon.
Fix: accept a `label` prop and name it, for example "About attendance credit". Pairs with F8.
Evidence: read. Small-fix: yes.

## 7. Persona red flags

**Alex, impatient power user (dashboard and data-heavy).**
- Tab from "View all lists" lands only on Wowhead links that open new tabs. There is no keyboard way to open a Master Sheet item from Next in line (F13).
- The grid sorts by Credit or Name only. There is no "show exceptions", no search and no "jump to me" (F11, F29).
- Reaching the bottom rows means scrolling a 600 px box inside the page (F31).
- There are no per-night totals, so Alex counts glyphs by eye (F26).
- The completion card needs a click before Overview is usable (F2).

**Sam, accessibility-dependent.**
- Explanations are hover-only `span`s. Keyboard and screen reader users never get the credit, tracked-raids or score-line help, and each icon is named "More info" (F8, F51).
- Next in line rows are `div`s with `onClick` (F13).
- Contrast failures: sent-back alert 1.75:1 (F20), "Late" 1.98:1 at 11 px, "Approved" 2.30:1, "you're #1" 2.30:1 (F19), grid glyph "A" 1.71:1, "L" 1.56:1, date headers 1.58 to 1.90:1, the 42 px credit 2.30:1 (F33).
- "Faded raids don't count" is shown by opacity. Cell `aria-label`s do cover it, which is good.
- The H1 is a different random phrase on each visit (F37).
- The setup guide inserts about 460 px of content 4.6 s after load, with no announcement (F17).

**Jordan, confused first-timer (newcomer state).**
- Light theme shows three option cards with blank icon holes (F23).
- "Join with Discord" sits next to sidebar "Join Discord", which goes somewhere else entirely (F24).
- "ABC123DEF456" looks like a code already entered (F44).
- Five greyed nav items appear with no hint why.

**Officer before raid who needs to know what blocks tonight.**
- Overview: no pending-review count, no "who has no list", no "log tonight's raid" (F1).
- The top card says "Emberwatch is ready for loot. All 6 steps complete" (F2).
- The subtitle says "Raid night is today" a day early (F3).
- The only signal, the sidebar "Loot Submissions 2" badge, is clipped under the fade (F18).
- On a phone the badge is behind the hamburger, so there is no signal at all.
- Attendance: the officer's own three cards come first (F30), the grid is best-first (F11), there are no per-night totals (F26), and no-credit "S" cells are drawn in brand orange like benched (F34).

**Raider on a phone who thinks their attendance is wrong.**
- Overview: "81%, 13 of 16" sits above four "missed" raids that include a Late (attended) and an Excused (F4), and the card links nowhere.
- Attendance: the 81% is replaced by "3.40 / 4.00" in 2.30:1 green, and the info icon does nothing on tap (F7, F8, F33).
- The three stat cards are crushed into 3 columns at 390 (F35).
- "Which raids counted?" starts closed (F27). When opened, "Tue Dec 8" says "Signed up only" where Overview said "Absent" (F5), and every row says "Counts" whether or not credit was earned (F6).
- No line says who can fix a wrong record (F28).
- Their own row in the guild grid is unmarked and buried in an inner scroll (F29, F31).

## 8. Provocative questions

1. Overview is supposed to answer "what needs doing next" for each role, yet an officer and a raider get byte-identical layouts. Should any user with `manage_submissions` see a "Tonight" panel first (lists waiting, lists missing, last raid unlogged), with their personal loot cards demoted below it?
2. Should "81%" exist at all? The score runs on credit, with excused raids removed and late raids possibly partial. Every second number for the same fact is a support ticket from a raider who believes they were cheated.
3. Attendance stacks a raider's personal page on top of an officer's operating grid for everyone. Should it split by role: the raider's view leads with an open "Which raids counted?" showing per-raid credit, and the officer's view leads with the grid sorted worst-first with per-night totals?
4. **DESIGN.md rule challenge, labelled as such:** "Status renders as fills, never as light-surface text" is right, but it has no rule for dense glyph cells, and both pages answer that gap with tinted fills and same-hue text (1.3 to 1.9:1). Either the rule needs a grid-cell clause (solid fill plus `-foreground` glyph) or the system needs contrast-checked status-text tokens. Without one, every dense table will repeat F33.
