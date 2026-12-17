# LootList+ UX overhaul, December 2026

Living audit and progress file. Branch `ux/overhaul-2026-12`, base `0bb80676`. Local only: nothing pushed, published or deployed.

Claims are marked **O** (observed in the running local app), **C** (read from code) or **U** (unverified). Local data is synthetic. Screenshots, scan output and scripts stay outside the repo.

## Where it stands

Both halves have had a pass. The behaviour half came first: lost work, wrong states, failed reads shown as empty, controls that could not be used. The visual half started on 2026-12-16, once the Impeccable skill loaded: three critiques (Master Sheet 23/40, Loot Lists 23/40, Overview and Attendance 20/40), one technical audit of the Master Sheet (10/20 before, 13/20 after), and the small fixes those justified. The four reports are in `impeccable-2026-12/` beside this file.

The critiques raised 149 findings: 26 are fixed, 8 partly fixed, 1 rejected as a tested decision, and 114 are open. The open ones are grouped under Still open with who decides each one.

**Next concrete step:** the owner's decisions in "Waiting on the owner" below. After that, the largest open items, in order: a card for what is waiting on an officer on Overview (OV-03), a state for an awarded drop on the Master Sheet (MS-15), "saved" on Loot Lists (LL-02), and a tooltip that works on touch and keyboard (DS-08).

## Waiting on the owner

1. **Wording sign-off.** Every new or changed sentence is in "Copy waiting for sign-off". All of it is live on the branch.
2. **MS-08.** The score dialog says "Winner" for a score lead.
3. **MS-09.** The tie rule and its words: a tie award defaults to "No reason (score winner)", the dialog ranks tied raiders 1 and 2, and two award reasons mean the same thing.
4. **Two changes outside this work's limits**, found by the branch review. Keep or revert each: RV-1 (analytics events lost when `/master-loot` became a redirect) and RV-2 (sign-in redirect changes).
5. **OV-03.** Whether Overview gets a card for what is waiting on an officer, and its words.
6. **DS-07 and DS-09.** Whether the shared `Alert` and `StatusBadge` stop using status colour as text, as DESIGN.md says; and whether white text stays on the orange accent fill (2.5:1 in the dark theme).
7. **LL-05.** Which of the two submit buttons on a sent-back list stays, and what the unranked pool does on a phone.
8. **The three walkthrough prompts** at the end of this file. Nobody has run them.
9. **`/impeccable init`.** There is no PRODUCT.md, so the critiques used no project personas. The command asks the owner questions.
10. **Merge with main.** `main` has moved 32 commits since this branch started, and a test merge has one conflict, in `MasterSheetContent.tsx` (see Verification). It needs resolving before this branch can become a PR.

## Tool log

| Tool | Status | Version, scope | What was run | Result |
|---|---|---|---|---|
| Impeccable detector | verified | 4.13.16, project, `--no-hooks` | `detect --json` on `app/`, `components/`, and `/landing` at 390x844 and 1440x900, before and after | Same counts both times, see Verification |
| Impeccable skill | verified | same install, `.claude/skills/impeccable` | Loaded in a new session. `context` once; `critique` on Master Sheet, Loot Lists, and Overview with Attendance, each as two isolated assessments (design review, detector); `audit` on the Master Sheet | Reports in `impeccable-2026-12/`. The in-page overlay step is blocked by the app's Content Security Policy, so that step has no result. The reports were not saved with the skill's storage helper, which can also save to an Impeccable account: this run is local only |
| Impeccable detector, after the visual fixes | verified | 4.13.16 | `detect --json --changed`, and `detect --json` on `app/` and `components/` | Changed files: 0 findings. `app/` 63, the same 63 as the baseline (none new, none gone); `components/` 0 |
| Refero skill | verified | user scope | Invoked for a dense ranked table with a decision dialog | Loaded, method followed |
| Refero live search | verified | MCP `refero` | 3 style, several screen and flow searches, 2 full styles, 1 full flow, screen images | See Research |
| `lootlist-ux` skill | read, not invoked | project, `.claude/skills/lootlist-ux` | Read by hand and given to the three design reviewers | Its rules decided several findings: "actions are never hover-only" (Award, Undo), "failed is not empty" (Attendance, audit log, and the open MS-17), "never print an id" (priority summary) |
| PostHog | verified | project 310668 | Aggregates only, 18 Nov to 15 Dec 2026 | See Usage. No recordings or identities opened |

## Usage, 18 Nov to 15 Dec 2026 (closed 28 days, project 310668)

App pageviews come from `www.lootlistplus.com`; landing events come from `www.getlootlist.com`. 1,237 app pageviews, 88 people. Desktop 1,108, mobile 129.

| Route | Desktop views | Mobile views |
|---|---|---|
| Master Sheet | 230 | 25 |
| Overview | 199 | 22 |
| Attendance | 190 | 14 |
| Loot Lists | 161 | 18 |

These four are 859 of 1,237 (69%). Small numbers: they say where to look, not why.

- `item_candidate_modal_viewed` and `loot_item_awarded` were **not seen in 30 days**, against 224 `master_sheet_viewed` from 56 people. Consistent with MS-01, where rows in long sheets ignored clicks. That is not proof: guilds may award in game. Watch both events after release.
- `landing_cta_clicked` has 35 desktop and 0 mobile events. The phone "Start for free" link in the nav sends no event (C), so phone starts are undercounted. Left alone; adding events is the owner's call.
- `discord_oauth_completed` (740) far exceeds `discord_oauth_started` (123). It does not mean "a sign-in finished", so do not build a funnel on it before checking.
- 9 rage clicks, 8 on Overview from 7 people, spread over different controls. No single culprit.
- Activation (`utils/analytics/funnel.ts`) means 5 characters with approved lists plus one attendance record or award. `guild_activated` was not seen in 30 days.

## Coverage map

| Surface | Mark | State |
|---|---|---|
| Master Sheet rankings | fix | Clicks, award flow, undo, priority text fixed. Critiqued and audited: unranked rows no longer red, phone header fits, collapse state announced. Search, "my items" and awarded state open |
| Master Sheet Raid mode | fix | Space key fixed. Phone layout fixed: 390px wide, 0 of 238 rows overlap (O). Ties marked, kill order |
| Candidate dialog | fix | Behaviour fixed. Award always visible and pinned on phones, Edit priority under the title, Cancel in the prompt (O) |
| Score comparison dialog | fix | MS-08: still says "Winner" for a score lead. Wording needs sign-off |
| Loot Lists, ranked and Discovery editors | fix | Lost edits and wrong-phase saves fixed. Critiqued: phone header no longer pinned, light-theme text readable, brackets open by keyboard. Saved-state indicator not added |
| Loot Submissions (officer review) | fix | Notes kept, no judging a list that did not load, named empty filter |
| Overview | fix | Rejected lists shown, real schedule. Critiqued: raid-night line fixed, missed-raid words now come from Attendance. Nothing for officers yet (OV-03) |
| Attendance | fix | See AT findings. Critiqued: status colour as text and hover-only help are open (DS-07, DS-08) |
| Raid Tracking | fix | Edits keep excused, awards, notes |
| Raid Tracking import page | retire | Superseded by the dialog; confirm before deleting |
| Loot Management, Donations, Bonuses | fix | Save failures reported, clear asks first |
| Loot Settings | keep | Redirect to the management tab |
| Guild Settings, Expansions, Raid Teams | fix | Failed saves reported, team move no longer drops a member |
| Audit Log | fix | Failed read is an error; phone header fits |
| Sheet Import | fix | Applies only what was ticked |
| Reserve runs, join link, management | fix | Failed removals reported. Not walked end to end |
| Master Loot (`/master-loot`) | retire | Nothing links to it (C) |
| Guild select, create, join, Discord join | fix | Invites survive sign-in, failed reads are not "no guild" |
| Login, root redirect | fix | A signed-in visitor keeps a safe destination |
| Profile, Characters | keep | Class colours and nested links only |
| Help, Updates, Changelog, Design System | keep | Not changed |
| Landing, Premium | fix | See PB findings. Hero art and theatre held |
| Pricing, Compare, About, Blog, Research, Customers | keep | Fit checked on landing only; copy not edited |
| Privacy, Terms | keep | Legal wording untouched |
| Companion authorize | keep | Auth flow, not exercised |
| Admin analytics, Admin addon | keep | Staff only, not exercised |
| Error and not-found pages | fix | Link and button no longer nested |

Shared pieces: Modal, toasts, item picker and Sidebar **fix**. Card, Button, ErrorState, ConfirmModal **keep**. No consumer found (C), so **retire** after a check: `ui/action-card`, `ui/page-header`, `ui/responsive-table`, `ui/table`, `ui/virtualized-list`, `ui/virtualized-table`, `LegalNav`, `Navigation`, `ThemeSelector`, `WowSimsImportModal`.

## Findings and fixes

Ranked by harm. Commit in brackets.

1. **MS-01** Rows in long sheets ignored clicks; a double press could award twice. Fixed [`a13210e6`]. (O)
2. **LL-01** Loot List edits could be lost or saved into the wrong phase. Fixed [`3a276269`]. (O)
3. **LS-01** Reviewing could drop notes or act on a list that had not loaded. Fixed [`7a15d8bf`]. (O)
4. **RT-01** Editing a raid erased excused marks, need awards and notes. Fixed [`058c5722`]. (O; need awards by unit test only)
5. **MG-01** Sheet import applied unticked settings; several saves failed silently. Fixed [`f8b59d0e`]. (unit tests only)
6. **ON-01** Invites were lost at sign-in; a failed read looked like having no guild. Fixed [`bd309429`]. (O)
7. **OV-01** Overview hid rejected lists and showed a wrong schedule. Fixed [`01402c58`]. (O)
8. **MS-05** Undo removed an award on one click. Now asks first [`dd7ff323`]. (O)
9. **MS-07** Priority rules showed raw ids, and points as ranks ("#5" for +5 points, lowest first). Now names and "+5", highest first [`dd7ff323`]. (unit tests)
10. **AT-01** Failed Attendance reads looked like an empty guild; switching team could show the old team's numbers. Fixed [`f9f4bfe0`]. (O)
11. **AT-02** A raider could not tell which raids counted. New "Which raids counted?" list: date, team, record, reason [`f9f4bfe0`]. (O)
12. **AT-03** `-` meant five things and cells had no accessible name. Own marks, names and full legend [`f9f4bfe0`]. (O)
13. **DS-01** `cn()` dropped text sizes and colours. Fixed [`12fca7e6`].
14. **DS-02** Class colours as text: Priest names invisible on light. Now at least 5.7:1 on light and 4.8:1 on dark in the Attendance grid [`dd7ff323`]. (O)
15. **DS-03** Escape closed a dialog and the picker inside it; a closed stacked dialog unlocked the page. Fixed [`dd7ff323`]. (O)
16. **DS-04** Toasts were not announced, were unusable over a dialog and stacked in fours. Fixed [`dd7ff323`]. (O, and unit tests)
17. **LY-01** Four pages were wider than the screen at some sizes, and Help showed two different tips while loading. Fixed [`405bc033`]. (O)
18. **PB-01** "Create your guild free" forgot why you came; Premium told a signed-in visitor to sign in; empty counts read "0+ raiders". Fixed [`0f8dacbd`]. (O)
19. **KB-01** Keyboard: item links showed no focus ring, more than 30 selects and icon buttons had no name, and focus could land on stops hidden under the sidebar footer or inside the closed unranked pool. Fixed [`e6548fcc`]. (O)
20. **KB-02** Keyboard, second round: the Loot List rank table scrolled sideways with no name and no focus stop; Discovery rows and their Move buttons sat under the sticky footer; the first Loot Management row hid under its own header on phones (there since `567b6195`, May 2026); the phone review page left the 45 stops behind it reachable. Fixed [`f31ac806`]. (O)
21. **DS-06** Trial "(T)" and "tied" were yellow text on light surfaces, 1.98:1, against the DESIGN.md rule that status is a fill. Now filled marks, 10.02:1 in both themes at 1440 and 390 [`5437bef2`]. (O)
22. **MS-14** A failed award pulled focus out of the note field the officer was typing in. Fixed [`a25aab1b`]. (unit test, which fails without the fix)
23. **DS-06, regression** The trial mark's hidden text made the Master Sheet 2,411px wide at 1440 and 1024: it was positioned against an ancestor outside the sheet's sideways scroller. Introduced by `5437bef2`, found by this session's own evidence run, fixed [`e1876ca8`]. Now 1,430px at 1440 and 390px at 390. (O, and a unit test)
24. **MS-12** Raid mode on a phone: the page was 420px wide on a 390px screen and all 238 rows overlapped. Now a stacked card per item below the `sm` breakpoint: 390px wide, 0 of 238 overlap. Raiders who share the top score both carry "tied", and items follow kill order. Fixed [`7d861ad2`]. (O at 390 and 1440 in both themes; unit tests)
25. **MS-06, MS-13** Candidate dialog: Award showed only on hover and sat off-screen on a phone, the prompt had no Cancel on touch, Edit priority covered Close (gap -15px). Award is always visible and pinned to the right edge, filled for the top score; the prompt has Cancel; Edit priority sits under the title (gap 210px). Fixed [`769ffee6`]. (O; unit tests)
26. **MS-13** Rankings: rows nobody ranked used the error red; collapse state was not announced; the phone header took half the screen. Fixed [`36ab51ae`]. (O)
27. **LL-03** Loot Lists: a sent-back list pinned about 485px of header on a phone; in the light theme "Sent back for changes" (about 1.2:1) and every bracket rule line could not be read; collapsed brackets could not be opened by keyboard on a phone; two closed warnings were still read aloud; the "..." menu opened off-screen on a phone. Fixed [`a1a53c61`]. (O: header static at 390 and sticky at 1440, chevron toggles `aria-expanded`, both closed warnings inert, menu inside the screen; the warnings' open look by code only, since showing them needs a write)
28. **OV-02** Overview said "Raid night is today" all through the day before a raid and never on the day. It also called a record "Absent" that Attendance called "Signed up only". The sent-back alert was 1.75:1 in the light theme, and the no-guild screen's icons were white on white. Fixed [`6bf7eb99`]. (unit tests for the date; O for the rest)
29. **DS-06, follow-up** The yellow colour guard pins an exact count per file. The Loot List change [`a1a53c61`] took its file from 11 yellow lines to 6, so the guard would have failed on CI. This was hidden locally: the guard already fails on Windows for path separators. Pinned count lowered [`5bf1ae71`]. (C: with separators normalised, files and counts match)

### Overview and Attendance disagreed

Overview said "No raids logged yet" when no raid fell inside the scoring window, while Attendance counted every scheduled event. Both now use the engine's count, and Overview says "No raids count toward attendance yet". The window is the last finished reset weeks: this week never counts until the weekly reset. The calculation is unchanged; `computeAttendance` additionally returns which events it counted.

### Still open

Ids in brackets point to the critique reports: MS (Master Sheet), LL (Loot Lists), OA (Overview and Attendance).

| Id | What | Why open |
|---|---|---|
| MS-08 | "Winner" for a score lead | Copy sign-off |
| MS-09 | The tie rule and its words: a tie award defaults to "No reason (score winner)", the dialog ranks tied raiders 1 and 2, two award reasons mean the same thing (MS F7, F18, F39) | Business rule, owner decides |
| MS-15 | An awarded drop has no state on the sheet or in Raid mode (MS F8) | Needs a design |
| MS-16 | Rankings has no search and no "my items"; a raider ranked 7th or lower scrolls sideways to find themselves; each boss table is its own scroll box (MS F9, F11, F12) | Structural |
| MS-17 | A failed sheet load shows "No rankings yet" (MS F10) | Touches data loading; wants its own tested change |
| MS-18 | The score popover is hover-only; "Why?" is a 30x17px div; no skip link, 40 Tab stops before the sheet (MS F21, F22, F24) | Not small |
| LL-02 | No "saved" indicator; the duplicate warning names nothing (LL F9) | Visual and copy. The phone header part is fixed [`a1a53c61`] |
| LL-04 | Discovery picks are local until sent, nothing says so, and leaving loses them (LL F4, F5) | Copy sign-off and a tested leave guard |
| LL-05 | A sent-back list shows two submit buttons; the unranked pool cannot be used on a phone (LL F6, F11) | Owner: which control stays. Nothing was removed |
| OV-03 | Overview shows an officer nothing that is waiting on them, though the count is loaded (OA F1, the only open P0); the "ready for loot" card never goes away (OA F2) | Owner: a new card and its words |
| OV-04 | "Missed raids" lists late and excused nights; "Counts" does not say whether credit was earned; 81% sits beside 3.40 of 4.00 with no bridge (OA F4, F6, F7) | Copy sign-off |
| LS-02 | Five-need review headers; phone review page is not a Modal | Visual |
| DS-05 | About 190 of 240 fields have no tied label; guild switcher still nests a button in a button role | Needs its own pass |
| DS-07 | Status colour used as text on light surfaces: the shared `Alert` (warning 1.75:1, success 2.3:1), `StatusBadge`, Attendance credit numbers and grid letters, "Ineligible", "Approved" and "Pending" on Overview (OA F19, F33) | DESIGN.md says status is a fill. Changing the shared pieces changes every page, so the owner decides. DESIGN.md has no rule yet for dense letter cells or for bracket colours |
| DS-09 | White text on the orange accent fill measures 2.51:1 in the dark theme (the Export button and every accent control) | DESIGN.md sets `--accent-foreground` to white. Protected in this work, so the owner decides |
| DS-08 | `InfoTooltip` opens on hover only, so every explanation on Overview, Attendance and Loot Lists is out of reach on touch and keyboard (OA F8, LL F19) | Shared piece, wants its own tested change |
| KB-03 | 240 small targets on the final keyboard pass, 185 on the earlier one, which ran while some phone pages were part loaded (item links 18 to 20px tall, 22px remove buttons, 16px checkboxes). Raid mode rows nest the Wowhead link inside the row button (axe: 238) | The tooltip needs the link; target size is a density decision |
| RV-1 | `/master-loot` is now a redirect, so `master_loot_page_viewed` and `master_loot_awarded` no longer fire [`01402c58`] | Outside this work's limits (analytics). Owner: keep or revert |
| RV-2 | Sign-in redirects changed: `app/auth/callback/route.js`, `lib/post-auth-redirect.ts`, `app/page.tsx` [`bd309429`]. Every path still goes through `isSafeNextPath` | Outside this work's limits (auth). Owner: keep or revert |
| RV-3 | Low: `computeAttendance` also returns `countedEventIds`, visible in the admin diagnose JSON; the Gargul export now errors on a failed read instead of exporting zero attendance; the landing "Log in" link fires `landing_cta_clicked`; `user-bundle` throws on read errors (callers catch) | For the owner to read. None changes a calculation |
| PB-02 | Example scores on the landing page cannot be traced to a source | Owner |
| PF-01 | Guild data fetched on the server never reaches the provider, which sits above the prefetch | Performance follow-up |

## Dependencies outside the UI

- `app/api/admin/sheet-import/route.ts` accepts an optional `settingsFields` list. Leaving it out behaves as before.
- Local only: the migrations lack the foreign key `loot_history.character_id -> characters`, so `/api/loot-history` returns 400 on a database built from them. Production not checked (U).
- `npm audit --omit=dev`: 3 advisories (1 high, 2 moderate). Next.js has a security update; PR 521 already bumps it to 16.4.6.

## Research used (Refero, live, 2026-12-16)

- Use: The Athletic stats `fdf7f7d0-08e6-4eb0-aad6-4a47b04d47d4`. One-line rows, rank and name first, aligned numbers, no alarm colour. For Master Sheet rows.
- Use: TravelPerk `9b03540c-d756-4d09-96c4-5b3b84ff9b86`. Names the filter and offers a reset. Applied to Loot Submissions.
- Use: Reown accept invitation, flow `5726`. Names team and inviter, accept or reject, named success. For invites.
- Use: OpenSea style `61804dea-d56d-48b8-9e18-e4d14da6bb36` and Fonts in Use `f2f1df76-1c2e-4e7c-a1a9-24669510d48a`. Principles only: colour belongs to the items, hierarchy by position.
- Reject: OpenSea's halo effects, Fonts in Use's light palette, and Reown's invite hidden behind a menu badge with a short toast.

## Copy waiting for sign-off

All of these are live on the branch so the states could be built. Change any of them freely.

| Where | Before | Proposed |
|---|---|---|
| Overview, Attendance card | No raids logged yet | No raids count toward attendance yet |
| Attendance, reasons | (none) | Counts / Counts after the weekly reset / Too old to count / Left out of your credit / Doesn't count |
| Attendance, other team | (wrong numbers) | NAME isn't on TEAM, so there is no attendance to show for you here. |
| Attendance, legend | Attended, Late, Benched, Signed up only, No-show, No record | The same, plus Excused, Upcoming, Other team's raid, and: Faded raids don't count toward credit. |
| Undo award | (no question) | Undo this award? / This removes ITEM from NAME's loot history. You can award it again. / Undo award |
| Award history failed | (looked empty) | Couldn't load recent awards. This item may already have been awarded. |
| Loot List failed | (looked empty) | Couldn't load your Loot List. Check your connection and try again. |
| Review list failed | (looked empty) | Couldn't load Loot Lists. Check your connection and try again. |
| Review details failed | (could still judge) | Couldn't load this list, so it can't be reviewed yet. Check your connection and try again. |
| Review filter empty | No submissions yet | No lists match / Lists are hidden by the status, phase, team or search you picked. / Show all lists |
| Review bulk delete, the confirm buttons | (no count) | Delete N lists / Keep lists |
| Invite check failed | (nothing shown) | Couldn't check this invite. Check your connection and reload the page. |
| Sidebar guild failed | Create a guild | Couldn't load |
| Overview, rejected list | (hidden) | Revise |
| Raid days failed | (looked empty) | Couldn't load raid days. Check your connection and try again. |
| Raid attendance failed | (looked empty) | Couldn't load attendance for this raid. Check your connection and try again. |
| Editing a raid, saved data failed | (overwrote) | Couldn't load this raid's saved data. Try again. |
| Clear raid data | browser dialog | Clear raid data / This removes all attendance and loot saved for this raid. You can't undo it. / Clear data |
| Loot edit failed | (partial) | Couldn't update loot, so nothing about loot was changed. Try again. |
| Loot lines unreadable | (dropped) | Some loot lines couldn't be read, so nothing about loot was changed. Fix them and import again. |
| Raid menu | (icon only) | Mark as excused, Actions for NAME |
| Clear item priority | (no question) | This removes every priority set for ITEM. You can't undo it. / Clear priority |
| Audit log, donations failed | (looked empty) | Couldn't load the audit log. Check your connection and try again. / Couldn't load donations. |
| Loot settings failed | (silent) | Couldn't save loot settings. Your last change isn't saved yet. Check your connection and try again. |
| Team move failed | (silent) | Couldn't update NAME's team. Try again. |
| Premium, no guild | Sign in to upgrade your guild | Create a guild |
| Trial mark in rankings, the candidate dialog and the score dialog | (T), in yellow text | T, as a filled badge. Legend: "T = Trial member". Score dialog: "Trial members are shown with T in rankings." Read aloud as "T (trial member)" |
| Controls that had no name, read aloud only | (unnamed) | Invite link / Copy invite link / Remove invite link / Sort members / Team for NAME / Role for NAME / Move ROLE up / Move ROLE down / Edit ROLE / Delete ROLE / Expansion / Phase / Kind / Classification / Classification for ITEM / Raid / Slot / Sort by / Order / Previous page / Next page / Rows per page / Jump to boss / Reason / View / Team / Filter by boss / Raid on DATE / Loot list review updates / Resubmit reminders |
| Loot List rank table, read aloud only | (unnamed) | BRACKET ranks |
| Phone review page, read aloud only | (unnamed) | Loot List review for NAME |
| Raid mode, raiders who share the top score | (no mark) | tied, as a filled mark on each |
| Raid mode on a phone | N total, at the right edge | · N total, beside the slot |
| Raid mode, the ineligible sign | ⊘ (unnamed) | Read aloud as "ineligible"; hover text "Ineligible" |
| Candidate dialog, award prompt | (no button) | Cancel |
| Candidate dialog, action column, read aloud only | (unnamed) | Award |
| Master Sheet title on a phone | Loot Rankings · PHASE | Loot Rankings (the phase picker is directly below) |
| Loot List, bracket open and close on a phone, read aloud only | (not a control) | BRACKET, N ranked |
| Overview, missed raids | Absent / No show | No record / Signed up only / No-show (the words Attendance already uses) |

## Verification

Run on the final code (`a1a53c61`, plus the guard count in `5bf1ae71`) on 2026-12-16 unless a row says otherwise. Browser checks used a fresh local dev server and the local stand-in database.

| Check | Result |
|---|---|
| Typecheck | Passes: `tsc --noEmit` exit 0 (O) |
| Lint | 0 errors on the full run, 372 warnings, the same count as earlier in this session (O) |
| Full tests | Full `npm test`: 350 files, 6,740 tests pass, 6 fail in 3 files (`purple-gradient-guard` 2, `react-server-client-directive` 3, `drop-unused-guild-update-functions-migration` 1). All six are path-separator failures on Windows, and they fail the same way on the base commit (O). One real mismatch was hiding behind them, the yellow guard's pinned count, fixed in `5bf1ae71`; that one guard file was rerun afterwards, the full suite was not. The folders for the changed pages: 44 files, 531 tests, all pass (O) |
| Page widths | 192 checks rerun: 320, 390, 768, 1023, 1024, and 1440x900 at 200% zoom, 32 page and role pairs. None wider than the screen, no page errors (O) |
| Browser scripts | All eight rerun, each from a clean snapshot: Master Sheet 14 of 14, Loot Lists 12 of 12, navigation and invites 8 of 8, guild loading 8 of 8, Raid Tracking 11 of 11, Attendance 12 of 12, shared dialog and toast 9 of 9, public pages 15 of 15: 89 checks, none failed (O). A first run on the long-running dev server had 6 failed checks and 1 script error in the first three scripts; that server was answering in 3 to 5 seconds a request, and the same checks pass on a fresh one |
| Keyboard | Pass 4, on the final code: 24 page states at 1440 and 390, 818 Tab stops. 0 without visible focus, 0 unnamed, 0 hidden. 240 small-target notes remain (KB-03). Pass 3 counted 184 because several 390 pages had only partly loaded on the slow server. Loot List at 390 gained 6 stops, the new bracket buttons (O). Item-link focus, unnamed selects and hidden focus stops: all three confirmed fixed (O) |
| WCAG 2.2 AA scan (axe) | Settled scan of the branch, waiting for content and fade-in: 65 page states (main routes, both themes, 1440 and 390), no scan errors. Against the earlier base scan on the 53 states both cover: button-name 118 to 0, select-name 483 to 20, nested-interactive 829 to 17, scrollable-region-focusable 12 to 0, label 13 to 12, aria-input-field-name 496 to 496 (DS-05). color-contrast 1,305 to 635, but the base scan read some pages mid fade-in, so that pair is not a strict comparison. Across all 65 now: nested-interactive 971 and target-size 952 (almost all Raid mode rows, which the base scan did not open; KB-03), color-contrast 641 (DS-07, DS-09), aria-input-field-name 496 (DS-05), select-name 20 and label 12 (the Loot settings dialog). Overview, light, 1440: contrast 25 on base, 13 now (O) |
| Screen reader | **Not possible here.** No screen reader can be driven from this setup. Names, roles and states were checked through the accessibility tree and axe instead; real speech output is unverified (U) |
| Detector, before and after | `app/` 63 and 63, the same 63 findings (exit 2). `components/` 0 and 0. Files changed in the visual pass: 0. `/landing` at 390x844: 11 and 11; at 1440x900: 13 and 13; both identical to the baseline. No findings resolved, none added (O) |
| Master Sheet, before and after | Raid mode at 390: 420px wide with 238 of 238 rows overlapping, now 390px and 0 of 238. Candidate dialog at 390: Edit priority overlapped Close by 15px, now 210px clear; Award pinned in view. Rankings at 1440: 1,430px. axe on the dialog and the award form: clean at both widths in both themes (O) |
| Score columns | Digits align (zero spread) on Master Sheet, Attendance and Overview, measured directly (earlier session; not rerun) |
| `visual:numerals` | Passes on the final code, exit 0. The script's two controls behave: its Poppins control is uneven (14.344px spread), its monospace control is even. Digits are uniform at weights 400 to 700 on `/design-system` and `/landing` (O) |
| `visual:baseline` | All 48 images captured on the final code. The command then exits 1 on its last step, `git rev-parse`, because the scratch copy it ran in is not a git checkout; the images were written first (O). Against the base set: the public pages (blog post, compare, pricing, research) are identical at 1440 and differ by 0.1 to 0.4% at 390, all in the header band. Profile 0.04 to 0.06%. Design System 1.2 to 2.5%. Overview and home 0.7 to 1.8%. Loot Management 4.8 to 9.8%. Master Sheet 7 to 36%, and taller (10,964 to 11,184px at 1440; 16,373 to 17,522px at 390). Guild Settings 16 to 38%, and taller (2,704 to 3,003px; 3,842 to 4,494px). Raid Tracking 0.3% in dark at 1440 and 16 to 17% at 390, where the base page was 420px wide and now fits. Raid Tracking in light at 1440 reads 10.5% only because the base image caught the loading skeleton (viewed). The large figures on long pages come from content moving down the page (I). Against the earlier branch set, taken before this session's commits, only two things moved, both intended: Master Sheet (0.15% at 1440; 11 to 16% at 390, where the page is 104px shorter) and the header line on Overview and home (0.3 to 1.6%). Two more images differ by 0.01% or less (a 1px line, a 7 by 8px patch). Loot Lists and Attendance are not among this script's 48 images; they were checked with their own captures (O) |
| Production build | Passes on the second run. The first run compiled, generated all 147 pages and listed the routes, then Next.js ended the command with its security upgrade notice, exit 1; the retry exits 0. The base build behaves the same way. The upgrade is in PR 521 and was not run here (O) |
| Performance | Local production builds of base and branch, 7 runs each, cache off. Load event in ms, base then branch, at 1440 and at 390: Master Sheet 155/165 and 107/111, Overview 149/147 and 113/112, Attendance 148/148 and 106/100, Loot List 149/158 and 127/116. JavaScript sent grew by 1 to 7 KB a page (Master Sheet 440 to 442 KB, Overview 501 to 508 KB at 1440). Largest paint equal or lower, within noise. This is localhost with made-up data: it compares the two builds and says nothing about a real network or a real phone. Scroll frame rate was not measured (O) |
| Independent review of the branch | Done, read-only, over `0bb80676..HEAD` before the five visual commits. No high-severity bugs. Two changes outside this work's limits (RV-1, RV-2) and four low notes (RV-3). The five later commits were checked by their own tests and in the browser, not by a second reviewer |
| Merge with main | PRs 532 and 542 have merged. A test merge of the branch with `origin/main` at `3de6053b` (32 commits on from the base) has **one conflict**: `MasterSheetContent.tsx`, two hunks in data loading, where this branch's error and stale-response guards meet main's Discovery drops and `fetchBlp` helper. The conflict comes from an earlier commit on this branch, not from the visual pass. Not merged here: main carries a migration the local stand-in does not have (O) |

## Rollback

Each commit stands on its own user task and can be reverted alone with `git revert <hash>`, newest first. Four to know about: `dd7ff323` and `f9f4bfe0` both touch Attendance, so revert `dd7ff323` first; `e1876ca8` fixes `5437bef2`, so revert it first too; `769ffee6` and `a25aab1b` both touch the candidate dialog, so revert `769ffee6` first; `5bf1ae71` only re-pins a guard for `a1a53c61`, so revert the two together. No migrations, no stored data changes, no new dependencies.

## Walkthrough for one officer and one raider

Not yet run with real people. Read the prompt out, do not coach, write down what they do.

1. **Officer, Master Sheet:** "This just dropped. Who's next, why, and has anyone received it yet?" Success: opens the item, names the leader and one reason for the score, tells a tie from a lead, and points to Recent awards for who already has it.
2. **Raider, Loot Lists, once in a ranked phase and once in a Discovery phase:** "You changed your list. Can officers see your edits right now?" Success: says whether the change is only a draft or was submitted, and what to press next. There is no saved indicator yet (LL-02), so expect hesitation here.
3. **Raider, Attendance:** "My attendance looks wrong. Which raids counted?" Success: opens "Which raids counted?", names the dates and team, and finds a "No record" raid by its words, not its colour.

| Date | Role | Prompt | What they did | Outcome |
|---|---|---|---|---|
| | | | | |
