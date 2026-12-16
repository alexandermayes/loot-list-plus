# LootList+ UX overhaul, December 2026

Living audit and progress file. Branch `ux/overhaul-2026-12`, base `0bb80676`. Local only: nothing pushed, published or deployed.

Claims are marked **O** (observed in the running local app), **C** (read from code) or **U** (unverified). Local data is synthetic. Screenshots, scan output and scripts stay outside the repo.

## Where it stands

The behaviour half is done: lost work, wrong states, failed reads shown as empty, controls that could not be used. The visual half (hierarchy, density, phone layout of Raid mode and the candidate dialog) is **held**, because the brief requires the Impeccable skill first and this session cannot load it.

**Next concrete step:** finish the checks marked not done under Verification, then start a new session in this worktree, run `/impeccable init`, then `/impeccable critique Master Sheet rankings, Raid mode and the candidate dialog`. The critiques and audits of sections 1 and 6 of the brief follow from there.

## Tool log

| Tool | Status | Version, scope | What was run | Result |
|---|---|---|---|---|
| Impeccable detector | verified | 4.13.16, project, `--no-hooks` | `detect --json` on `app/`, `components/`, and `/landing` at 390x844 and 1440x900, before and after | Same counts both times, see Verification |
| Impeccable skill | **blocked** | same install, `.claude/skills/impeccable` | Called through the Skill tool five times, the last after all edits | "Unknown skill". Skills load when a session starts; this one started before the install. No critique or audit has been run, and none was imitated |
| Refero skill | verified | user scope | Invoked for a dense ranked table with a decision dialog | Loaded, method followed |
| Refero live search | verified | MCP `refero` | 3 style, several screen and flow searches, 2 full styles, 1 full flow, screen images | See Research |
| `lootlist-ux` skill | created, **not invoked** | project, `.claude/skills/lootlist-ux` | Skill tool | Same session limit as Impeccable. Its rules were followed by hand: "failed is not empty" set the Attendance and audit log errors, "never print an id" set the priority summary |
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
| Master Sheet rankings | fix | Clicks, award flow, undo, priority text fixed. Density and phone toolbar held |
| Master Sheet Raid mode | fix, **blocked** | Space key fixed. Phone layout is 421px wide on a 390px screen (O), held |
| Candidate dialog | fix, **blocked** | Behaviour fixed. Phone order and Edit priority next to Close held |
| Score comparison dialog | fix | MS-08: still says "Winner" for a score lead. Wording needs sign-off |
| Loot Lists, ranked and Discovery editors | fix | Lost edits and wrong-phase saves fixed. Saved-state indicator not added |
| Loot Submissions (officer review) | fix | Notes kept, no judging a list that did not load, named empty filter |
| Overview | fix | Rejected lists shown, real schedule, wording matches Attendance |
| Attendance | fix | Done, see AT findings |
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

### Overview and Attendance disagreed

Overview said "No raids logged yet" when no raid fell inside the scoring window, while Attendance counted every scheduled event. Both now use the engine's count, and Overview says "No raids count toward attendance yet". The window is the last finished reset weeks: this week never counts until the weekly reset. The calculation is unchanged; `computeAttendance` additionally returns which events it counted.

### Still open

| Id | What | Why open |
|---|---|---|
| MS-06, MS-12, MS-13 | Edit priority beside Close, Raid mode overflow, red tint on every unranked row, candidate table scrolls sideways on phones | Visual, held |
| MS-08 | "Winner" for a score lead | Copy sign-off |
| MS-09 | Tie wording differs between views | Business rule, owner decides |
| LL-02 | Sticky status block fills a phone; duplicate warning names nothing; no saved indicator | Visual and copy |
| LS-02 | Five-need review headers; phone review page is not a Modal | Visual |
| DS-05 | About 190 of 240 fields have no tied label; guild switcher still nests a button in a button role | Needs its own pass |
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

## Verification

| Check | Result |
|---|---|
| Typecheck | Passes |
| Lint | 0 errors on the files in the last commit. The last full run had 1 error, in a new test, since fixed |
| Full tests | Last full run, before `405bc033`: 6,688 pass, 7 fail. Six also fail on the base on this Windows machine (path separators). The seventh came from a new test and is fixed. **Full suite not rerun since** |
| Page widths | 192 checks: 320, 390, 768, 1023, 1024, and 1440x900 at 200% zoom, 32 page and role pairs. None wider than the screen, no page errors. Found and fixed Overview, Raid Tracking, Loot Management and Reserve |
| Detector, before and after | `app/` 63 and 63 (exit 2), `components/` 0 and 0 (exit 0), `/landing` 11 and 11 at 390, 13 and 13 at 1440 (exit 2). No findings resolved, none added |
| Score columns | Digits align (zero spread) on Master Sheet, Attendance and Overview, measured directly |
| `visual:numerals` | **Void**, exit 2: its system font control measured uneven (0.922px), so its result proves nothing |
| `visual:baseline ux-after` | **Incomplete**: 12 of 48 images, stopped with a 15 second wait on Loot Management. The cause is not known. No before and after comparison made |
| Production build | **Not proven**. It listed every route, then Next.js ended the command with its security upgrade notice, exit 1. Not retried |
| Independent review of the branch | **Not done**, stopped early |
| Earlier browser scripts for Master Sheet, lists, invites and raids | Passed before the shared dialog and toast change; **not rerun since** |
| Full keyboard, screen reader and WCAG 2.2 AA pass, performance | **Not done** |
| Merge with open PRs 532 and 542 | Test merge is clean |

## Rollback

Each commit stands on its own user task and can be reverted alone with `git revert <hash>`, newest first. Two to know about: `dd7ff323` and `f9f4bfe0` both touch Attendance, so revert `dd7ff323` first. No migrations, no stored data changes, no new dependencies.

## Walkthrough for one officer and one raider

Not yet run with real people. Read the prompt out, do not coach, write down what they do.

1. **Officer, Master Sheet:** "This just dropped. Who's next, why, and has anyone received it yet?" Success: opens the item, names the leader and one reason for the score, tells a tie from a lead, and points to Recent awards for who already has it.
2. **Raider, Loot Lists, once in a ranked phase and once in a Discovery phase:** "You changed your list. Can officers see your edits right now?" Success: says whether the change is only a draft or was submitted, and what to press next. There is no saved indicator yet (LL-02), so expect hesitation here.
3. **Raider, Attendance:** "My attendance looks wrong. Which raids counted?" Success: opens "Which raids counted?", names the dates and team, and finds a "No record" raid by its words, not its colour.

| Date | Role | Prompt | What they did | Outcome |
|---|---|---|---|---|
| | | | | |
