# LootList+ UX overhaul, December 2026

Living audit and progress file. Branch `ux/overhaul-2026-12`, base `0bb80676`. Pushed to draft PR 549 on 2026-12-17. Not merged.

Claims are marked **O** (observed in the running local app), **C** (read from code) or **U** (unverified). Local data is synthetic. Screenshots, scan output and scripts stay outside the repo.

## Where it stands

Both halves have had a pass. The behaviour half came first: lost work, wrong states, failed reads shown as empty, controls that could not be used. The visual half started on 2026-12-16, once the Impeccable skill loaded: three critiques (Master Sheet 23/40, Loot Lists 23/40, Overview and Attendance 20/40), one technical audit of the Master Sheet (10/20 before, 13/20 after), and the small fixes those justified. The four reports are in `impeccable-2026-12/` beside this file.

The critiques raised 149 findings: 29 are fixed, 10 partly fixed, 1 rejected as a tested decision, and 109 are open. The open ones are grouped under Still open with who decides each one.

**Next concrete step:** the owner's decisions in "Waiting on the owner" below. After that, the largest open items, in order: a card for what is waiting on an officer on Overview (OV-03), and a state for an awarded drop on the Master Sheet (MS-15).

## Waiting on the owner

1. **OV-03.** Whether Overview gets a card for what is waiting on an officer, and its words.
2. **DS-07 and DS-09.** Whether the shared `Alert` and `StatusBadge` stop using status colour as text, as DESIGN.md says; and whether white text stays on the orange accent fill (2.5:1 in the dark theme).
3. **LL-05.** Which of the two submit buttons on a sent-back list stays, and what the unranked pool does on a phone.
4. **The three walkthrough prompts** at the end of this file. Nobody has run them.
5. **`/impeccable init`.** There is no PRODUCT.md, so the critiques used no project personas. The command asks the owner questions.
6. **PR 549** was merged on 2026-12-17 [`8baeba5f`], after every check passed. **MS-23** is fixed on `fix/score-dialog-eligibility`; the owner approved its wording on 2026-12-17 and asked for it to be merged once its checks pass.
7. **The newer words** in "Copy waiting for sign-off": they follow the owner's decisions on ties and on Overview, but nobody has read them word for word.

## Tool log

| Tool | Status | Version, scope | What was run | Result |
|---|---|---|---|---|
| Impeccable detector | verified | 4.13.16, project, `--no-hooks` | `detect --json` on `app/`, `components/`, and `/landing` at 390x844 and 1440x900, before and after | Same counts both times, see Verification |
| Impeccable skill | verified | same install, `.claude/skills/impeccable` | Loaded in a new session. `context` once; `critique` on Master Sheet, Loot Lists, and Overview with Attendance, each as two isolated assessments (design review, detector); `audit` on the Master Sheet | Reports in `impeccable-2026-12/`. The in-page overlay step is blocked by the app's Content Security Policy, so that step has no result. The reports were not saved with the skill's storage helper, which can also save to an Impeccable account: this run is local only |
| Impeccable detector, after the visual fixes | verified | 4.13.16 | `detect --json --changed`, and `detect --json` on `app/` and `components/` | Changed files: 0 findings. `app/` 63, the same 63 as the baseline (none new, none gone); `components/` 0 |
| Refero skill | verified | user scope | Invoked for a dense ranked table with a decision dialog | Loaded, method followed |
| Refero live search | verified | MCP `refero` | 3 style, several screen and flow searches, 2 full styles, 1 full flow, screen images | See Research |
| `lootlist-ux` skill | verified | project, `.claude/skills/lootlist-ux` | Read by hand and given to the three design reviewers; invoked later, to review the Award button when the top scorer is not eligible | Its rules decided several findings: "actions are never hover-only" (Award, Undo), "failed is not empty" (Attendance, audit log, and later MS-17), "never print an id" (priority summary). Invoked, it decided MS-19: "leading is not awarded" and "do not change scoring, ties, eligibility", so only the button's fill changed. The order, the ranks and who can be awarded did not. Its "saved is not submitted" set the LL-02 words |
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
| Master Sheet rankings | fix | Clicks, award flow, undo, priority text fixed. Critiqued and audited: unranked rows no longer red, phone header fits, collapse state announced. Ties marked and numbered as in the award dialog (MS-09). Search, "my items" and awarded state open |
| Master Sheet Raid mode | fix | Space key fixed. Phone layout fixed: 390px wide, 0 of 238 rows overlap (O). Ties marked and numbered as in the award dialog (MS-09), kill order |
| Candidate dialog | fix | Behaviour fixed. Award always visible and pinned on phones, Edit priority under the title, Cancel in the prompt (O). Ties shown as ties (MS-09) |
| Score comparison dialog | fix | MS-08, MS-09 and MS-20 to MS-22 fixed: says "Leading", or "Tied" for a tie, the numbers fit, the title no longer reads as an award, the tip names the real reason |
| Loot Lists, ranked and Discovery editors | fix | Lost edits and wrong-phase saves fixed. Critiqued: phone header no longer pinned, light-theme text readable, brackets open by keyboard. Says where the latest edit is (LL-02) |
| Loot Submissions (officer review) | fix | Notes kept, no judging a list that did not load, named empty filter. One dialog on every size (LS-02) |
| Overview | fix | Rejected lists shown, real schedule. Next in line says its place is by list rank (MS-09). Critiqued: raid-night line fixed, missed-raid words now come from Attendance. Nothing for officers yet (OV-03) |
| Attendance | fix | See AT findings. Critiqued: status colour as text is open (DS-07); the help icons work on touch and keyboard (DS-08) |
| Raid Tracking | fix | Edits keep excused, awards, notes |
| Raid Tracking import page | retire | Superseded by the dialog; confirm before deleting |
| Loot Management, Donations, Bonuses | fix | Save failures reported, clear asks first |
| Loot Settings | keep | Redirect to the management tab |
| Guild Settings, Expansions, Raid Teams | fix | Failed saves reported, team move no longer drops a member |
| Audit Log | fix | Failed read is an error; phone header fits |
| Sheet Import | fix | Applies only what was ticked |
| Reserve runs, join link, management | fix | Failed removals reported. Not walked end to end |
| Master Loot (`/master-loot`) | retired | RV-1: the address sends people to Loot Submissions; the old page code is gone |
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
30. **Branch review, first round.** A read-only review of the branch against `0bb80676` found bugs in this branch's own fixes. All are fixed, each with tests:
    - Loot Lists: submitting and then switching phase pulled the list back to a draft, and coming back early could save the old list over the new one [`eec858f0`]. A refused submit still read "Approved" [`93a35958`].
    - Raid Tracking: editing matched awards by raw line, so another date format removed and re-added every award [`440599d6`].
    - Loot Management: a roster window whose read failed opened empty, and saving it took everyone off the team; settings from one guild could be saved into another [`68f70afb`].
    - Master Sheet and Attendance: a slow load could show another phase's scores, and a failed read scored everyone as if it had come back empty [`e84b585a`].
31. **LL-06** A pasted BiS list, new from `main`, could replace a list that had not loaded. Found while merging. Fixed [`462fd739`]. (unit tests)
32. **MS-19** Candidate dialog: when the top scorer was not eligible, the only filled Award button was theirs, on a faded row. Introduced by `769ffee6`, found by a second read of that commit. An ineligible leader now gets the same outline as everyone else and can still be awarded. Whether the fill should move to the first eligible raider is part of MS-09. Fixed [`d5a04f2a`]. (O at 390 and 1440 in both themes; a unit test, which fails without the fix)
33. **LL-02** The ranked editor saves by itself and never said so. It now says "Not saved yet", "Saving...", then "Draft saved 9:41 PM" beside the count. A save that fails says "Not saved" with "Try again". The duplicate warning names the items. Fixed [`56236fae`], and corrected after review [`c745f248`]: "Not saved" stayed on screen after the failed edit was undone, and showed while a newer save was still trying. (O at 390 and 1440 in both themes, 40 of 40 checks: every step, a forced failure and its retry, and the saved list read back from the database. An item picker opened during a save stays open and keeps its text; unit tests)
34. **LS-02** A five-need list was headed "Item #1" and "Item #2"; it now says "Need". The phone review page was a hand-made copy of a dialog: no Escape, and the page behind could scroll. The desktop dialog had no accessible name, and the raider's name and class were read as one word. Both sizes now use the shared `Modal`, through a new `placement="page"`. On a phone the text button "Close" is now the same X as every other dialog. Fixed [`1a5ec1c0`]. (O at 390 and 1440 in both themes, 52 of 52 checks: name, size, focus, Tab, Escape, scroll lock; unit tests)
35. **MS-08** The score dialog called the raider with the top score "Winner", though it opens from the rankings, before anything is awarded. The owner chose "Leading" on 2026-12-17. Changed in the column heading, the score tile, the screen reader label and one tip. The heading fits its column at 1440, 390 and 320 (O).
36. **MS-20** Score tiles: numbers and labels ran past their boxes in the score dialog from 640px up, and on Overview at 1024 and 320. Older than this branch. The shared `ScoreSplit` tiles now follow the width of their own box, and under 312px the total moves below the other two. Measured at nine widths from 320 to 1440 on both screens, with real numbers and with 107.50, -12.50 and three decimals: 81 of 135 overflowed before, 0 after (O).
37. **MS-21** Score dialog: the title "Why didn't I get this item?" and the tip "You were neck and neck" read as if the item was already awarded. The title is now "Why am I behind on this item?" (O); the tip is in the present tense (unit test).
38. **MS-22** Score dialog: the tip compared only the score parts the raider has, so it never named a priority, raid role or guild rank that only the leader has, and could credit attendance instead. It now compares every row in the table (unit tests).
39. **RV-1** `/master-loot` was an older copy of Loot Submissions that nothing in the app linked to [`01402c58`]. The owner chose on 2026-12-17 to keep the redirect, so the unreachable page, its loading screen, its analytics helper and the `master_loot_page_viewed` and `master_loot_awarded` event names are removed. Loot Submissions sends its own events for page views, reviews, approvals and rejections, so no review goes uncounted (C). PostHog charts built on the two old events stop getting data.
40. **RV-2** The sign-in redirect changes stay, the owner decided on 2026-12-17 [`bd309429`, `0f8dacbd`]. A first sign-in keeps the guild invite or shared reserve link it came from, a failed sign-in keeps the destination for the retry, and a failed guild lookup no longer replaces the saved guild. Every destination still goes through `isSafeNextPath` (C, unit tests in `app/auth/callback/__tests__/route.test.ts` and `lib/__tests__/post-auth-redirect.test.ts`).
41. **MS-09** The app says ties go to a roll, but the award and score dialogs did not treat a tie as one. The owner chose five changes on 2026-12-17 [`88308a54`]. Tied raiders share a place in the candidate dialog (1, 1, 3). The default award reason is "No reason given". The filled Award button goes to the best eligible raider and everyone tied with them. The tie and "Close contest" banner compares eligible raiders only, and uses the places the table shows. A raider tied for first gets "Why are we tied on this item?" in the score dialog, with nothing about being behind or leading. Scores, eligibility, who can be awarded and what is saved are unchanged: both "No reason given" and "Score winner" still save the outcome `score`, and the saved snapshot still counts every raider (unit tests; O at 1440, 390 and 320).
42. **MS-09, the sheet** The owner then asked for the sheet to match the dialog [`04ee7d44`, `b239af41`]. Rankings and Raid mode marked "tied" from the first two rows whatever their eligibility, and numbered every raider 1, 2, 3, so an item could read "tied" on the sheet and not in the dialog. All three views now share one rule for the mark (`tiedForLead`: eligible raiders only, each by their best entry) and one for places (`sharedPlaces`: by score alone, so a raider who is not eligible keeps their place). Rankings on a phone and Raid mode show the shared place before the name. The desktop table keeps its column headers, which every item in the table shares, and a raider whose place is not their column's number shows it beside their score ("#1 54.00"). The "/roll to decide!" hover text follows the mark; it used to appear on the second of any two equal neighbours, also far down the list. One test file runs eleven cases through the table, the phone list, Raid mode and the dialog; all eleven fail on the old code (unit tests). Left as they are: the "+1.75" lead mark still compares the first two rows even when the first is not eligible, and "Why?" still compares with the first row.
43. **MS-09, the Discord bot** `/priority` numbered raiders 1, 2, 3 even when two gave the item the same loot list rank. Equal ranks now share a place, 1, 1, 3 [`65cb2307`]. The order, the "rank N" text, the footer and the API answer are unchanged (unit tests). The bot deploys separately on Railway, so this reaches Discord only when the bot service redeploys. The repo's notes say Railway deploys `main` on its own; that setting lives in the Railway dashboard and was not checked here. Overview's number is finding 44.
44. **MS-09, Overview** "Next in line" said "you're #1" by loot list rank, while the Master Sheet orders by Loot Score, so a raider could read #1 there and be fourth on the sheet. The owner chose on 2026-12-17 to keep the number and name it [`4d76e830`]: "you're #1 by list rank", and "Same list rank:" in place of "Tied with:", which counts the same list rank. How the number is worked out, the green #1 and the card are unchanged; the line moved into `ListRankLine` so its words are tested (unit tests; O at 320, 390 and 1440 in both themes, with a 65-character item name). Not changed, noted: the card's large #1 to #5 badges count the card's order, so the fifth card can say "you're #4 by list rank"; and at 320px the "•" can end a line before the wrap.
45. **MS-23** "Why?" compared a raider with the first row whatever their eligibility, so the score dialog could say "tied" and "Ties go to a roll" where no roll can happen: the first row was not eligible and had the same score, or the raider was not eligible and had the leader's score. A raider's second, equal entry was compared with their own first. Found by the review of PR 549's last commits; the owner chose to merge PR 549 first and fix this after. Now "Why?" compares with the best other raider at or above the entry, and an eligible raider only with eligible raiders (`comparedWith`). The dialog says tied only when both are eligible, shows "Same score" otherwise, and never mentions a roll when one of the two is not eligible. Both raiders in a real tie can now ask why. Scores, eligibility and awards are unchanged [`df0d0138`]. Unit tests cover the three cases in the table and the phone cards; 7 of them fail on the old code. Checked in the browser on local test data, where Ashbeck and Corvane share 54.00 on Flamewaker Legplates (O). With both eligible, each one's "Why?" says tied with the other. With Ashbeck under the 16-raid gate (one old raid excused, so his score stays 54.00), Corvane has no "Why?", and Ashbeck's dialog shows "Same score" and the you-aren't-eligible tip, with no "Tied" and no roll. With that raid missed instead (53.75), it shows "-0.25 points behind" and the same tip. 15 of 15 at 1440 dark, 390 light and 320 dark, with the dialog inside the screen and no page errors.
46. **DS-08** The shared `InfoTooltip` opened on mouse hover only, so every explanation on Overview, Attendance and Loot Lists was out of reach on a phone and from the keyboard (OA F8, LL F19). Its icon is now a real button. It opens on hover, keyboard focus and tap, and closes on Escape, blur, a second tap or a tap anywhere else; inside a dialog, Escape closes the tooltip first and the dialog next. Its text is always tied to the button for screen readers. Near the edge of a phone the tooltip slides in so no words are cut off, and near the top of the page it opens below. The 120ms fade stops under reduced motion. All seven files that use it were read: none put it in a button or link, the Loot Lists bracket header is clickable and a tap on the icon no longer collapses the bracket, and 18 icons in Loot system settings moved from inside their label to beside it, because a label presses the button it wraps. No tooltip wording changed. Fixed [`63a91f09`]. (O on fixture data, with the real bracket header and settings dialog and copies of the Attendance and Overview rows: 774 of 774 checks in Chromium and WebKit with real touch events, at 390x844, 320x568 and 1440x900 in both themes; on desktop the icons did not move by a pixel and neither did anything in the settings dialog. Not tried on a physical phone or with a screen reader. Unit tests.) Not changed: every icon is still named "More info" (OA F51), and the Master Sheet score popover is separate (MS-18).
47. **MS-17** A Master Sheet that could not load looked like an empty guild. Which words it used depended on the read that failed: "No rankings yet" (settings, items, loot history, attendance), "No raids yet" (raids), "Submit your loot list first" for a raider whose list is approved (their approved phases), or every item with nobody ranked (the rankings request, which also answered 200 with empty lists when its own submissions, characters or phase reads failed). Summary said "No ranked items". Rankings, Raid mode and Summary now show one error with "Try again", and the empty states are kept for a load that worked and found nothing [`87e39798`]. Two things go further than the words. A failed read of item priorities, bad luck protection, donations or the raid schedule used to count as zero or default, which could put the wrong raider on top; it now fails the load, as attendance already did. The Gargul export says "Couldn't export data. Try again." where it used to copy a list with a raid or a bonus missing. Scores, ties, eligibility and order are unchanged. A refresh after an award that fails still keeps the sheet on screen and shows a message. Unit tests cover each read failing and then loading on a retry, a retry that fails too, a real empty result, the raider gate, all three views and the export; 22 of the 29 page tests fail on the old code. Checked in the browser on a temporary page with made-up data (O): the error, a failed and a working retry in Raid mode, Summary's own retry, a failed raid read, both empty states and the raider gate at 1440 dark; the error at 390 light, 390px wide. Not covered here: if the list of raid teams failed to load, the sheet showed every team's raiders and said nothing (C, `useRaidTeam`, shared with other pages). Finding 48 fixes that.
48. **Raid teams that did not load** A failed read of the guild's raid teams looked like a guild with no teams, on all five views that scope by team. The team picker went away and every team was shown as one: Loot Rankings ranked all raiders together and the Gargul export copied them all; Attendance and Raid Tracking merged the teams' raids and used the guild's raid days; Loot history listed everyone's loot; Loot Submissions listed every team's lists. Two actions could do harm (C): "Delete pending" and "Delete all" covered every team's lists, and "Add bonus raid day" saved the raid with no team. Automatic raid days were safe, because the server counts the teams itself, and nothing was stored: the remembered team is written only when someone picks one. `useRaidTeam` now says when the read failed and can read again, and each page shows its own load error with "Try again" [`83f46084`]. Until the teams are known, no page shows, exports, saves or deletes anything that depends on the team. The Loot history tab takes the team from the page instead of reading the teams a second time. Guilds without the raid teams feature are untouched; a Pro guild with no teams gets the same pages, but their data now waits for the team read first. Waiting also fixes a wrong number that needed no failure: Attendance and Raid Tracking opened or refreshed on a link that names a team used the guild's raid days, and Attendance the guild's number of weeks, when the team has its own (unit test on the raid days: the guild's Tuesday and Thursday instead of the team's Wednesday). Score rules, ties, eligibility and order are unchanged. Unit tests run the real hook on every view: a failed read, a retry that works, a retry that fails, and a guild with no teams. 21 of the 26 fail on the old code; the 5 that pass are the no-teams cases. Checked in the browser on made-up data, with no database: the error, then "Try again", then only the chosen team's data on all five views; both raiders and no error for a guild with no teams on four of them (the Loot history tab was not opened for that case); and no sideways scroll at 390px with the error showing (Raid Tracking and Loot Rankings in dark, Loot Submissions and Attendance in light). **Follow-up, found in review:** Attendance scored a team on its own number of weeks, but the labels said the guild's, and the raids in between were greyed out and marked "outside the scoring window" although they count (or the other way round for a team with fewer weeks). Picking a team from the menu already did this; since the fix above, a link that names a team does too. The page now keeps the weeks the loaded scores used and shows and shades with that number [`8fdf3582`]. Scores and words are unchanged, only the number in them. Unit tests cover a team with more weeks, fewer weeks and none of its own, switching teams, and All teams; three of the four fail on the old code, and the one that passes is the team with none of its own. Checked in the browser on made-up data for teams with 8 and 2 weeks and for All teams with 4.
49. **Loot history that did not load** A failed `/api/loot-history` request in the Loot history tab showed a short message and then told a story that was not true (C): "No loot awards found", with 0 total awards, on the first load, or the previous rows and totals under the new filter after a change of team, phase, raid, search or date. The tab now shows one error with "Try again" in place of the rows, and no totals, because 0 would be a claim [`c036c4d5`]. The filters stay on screen, so a search being typed keeps its focus. A failed "Load More" keeps the rows and the button and still shows a short message. The empty state for a history that is really empty is unchanged. **An older answer could replace a newer one, and that was real**: change the filter while the first request is slow and the old filter's rows won. Now only the newest request counts, "Load More" waits while new rows are loading, and a page of the old filter is not added to the new one's rows. The tab also asked twice each time it opened, the second time from the search's own timer, which could send an old filter after a newer one; it now asks once. 17 unit tests cover a failed first load, a failed change of each kind of filter, a retry that works and one that fails, a failed "Load More", late answers, a real empty result, and no request without the permission to manage loot. 14 of them fail on the old code; the other 3 are the real empty result, the permission and a late failure, which were already right. Checked in the browser on a temporary page with made-up data and no database (O): all of the above at 1440 in dark, and the error at 390 in both themes and 320 in dark, with no sideways scroll. Not changed, noted (C): while a changed filter is still loading, the previous rows stay until the answer comes; the Phase and Raid lists ignore a failed read of the raids and then offer only "All phases" and "All raids", which needs its own words; a raider's loot dialog, opened from this tab, says "This player has not been awarded any items." after a failed load; and the route itself answers 200 with an empty list when its own lookup of the phase, the item or the team's raiders fails, so the tab still cannot tell that from a real empty result. Finding 50 fixes the last three.
50. **Three more places around loot history** Finding 49 left three reads that could fail and still look like an empty result (C). **A raider's loot dialog**, opened from the Loot history tab, showed a short message and then "No loot here yet" with "0 items received", or kept the items of the phase before under the new phase. It now shows its error with "Try again" and no count, and only the newest request may change it, so a slow answer for another phase cannot replace the current one. "Try again" goes away when it is pressed, so focus moves to the dialog. **The route** `/api/loot-history` answered 200 with an empty list when its own lookup of the phase, the item or the team's raiders failed, and 403 "Not a member of this guild" when the membership lookup failed. Each now answers 500. A lookup that worked and found nothing still answers an empty list, and someone outside the guild still gets the 403. All three callers show an error on a 500: the tab, the raider's dialog, and "Recent awards" on the Master Sheet, which already did. **The Phase and Raid lists** offered only "All phases" and "All raids" when the raids did not load. A line under the filters now says so with its own "Try again", and the same line is in the raider's dialog, which offers the same phases. The rows, totals, searches and dates work as before. When the history failed too, its "Try again" reads both. Lists that loaded earlier stay if a later read fails, but another guild's raids never do [`c1300f79`]. Scores, ties, eligibility and order are not touched. 28 unit tests cover each failed read, retries that work and fail, late answers, the real empty results and people who are not members. 17 of them fail on the old code; the other 11 are things that were already right. Checked in the browser on a temporary page with made-up data and no database (O): each error, its retry, both failing at once, and Tab and Escape in the dialog at 1440 in dark; the errors at 390 in both themes and the tab at 320 in dark, with no sideways scroll. The raider's dialog also printed each award one day early in time zones behind UTC, while the tab had the right day (O); it now reads the date the way the tab does [`f9c2bda6`]. Unit tests open the dialog in four time zones; the two in the US fail on the old code. Noted, not changed: when the guild's expansions do not load, the Phase and Raid lists are still empty after the app's own short message (C); and if the route has to fall back to its simpler query and the item names then fail, the rows say "Unknown Item" (C).

### Overview and Attendance disagreed

Overview said "No raids logged yet" when no raid fell inside the scoring window, while Attendance counted every scheduled event. Both now use the engine's count, and Overview says "No raids count toward attendance yet". The window is the last finished reset weeks: this week never counts until the weekly reset. The calculation is unchanged; `computeAttendance` additionally returns which events it counted.

### Still open

Ids in brackets point to the critique reports: MS (Master Sheet), LL (Loot Lists), OA (Overview and Attendance).

| Id | What | Why open |
|---|---|---|
| MS-15 | An awarded drop has no state on the sheet or in Raid mode (MS F8) | Needs a design |
| MS-16 | Rankings has no search and no "my items"; a raider ranked 7th or lower scrolls sideways to find themselves; each boss table is its own scroll box (MS F9, F11, F12) | Structural |
| MS-18 | The score popover is hover-only; "Why?" is a 30x17px div; no skip link, 40 Tab stops before the sheet (MS F21, F22, F24) | Not small |
| LL-04 | Discovery picks are local until sent, nothing says so, and leaving loses them (LL F4, F5) | Copy sign-off and a tested leave guard |
| LL-05 | A sent-back list shows two submit buttons; the unranked pool cannot be used on a phone (LL F6, F11) | Owner: which control stays. Nothing was removed |
| OV-03 | Overview shows an officer nothing that is waiting on them, though the count is loaded (OA F1, the only open P0); the "ready for loot" card never goes away (OA F2) | Owner: a new card and its words |
| OV-04 | "Missed raids" lists late and excused nights; "Counts" does not say whether credit was earned; 81% sits beside 3.40 of 4.00 with no bridge (OA F4, F6, F7) | Copy sign-off |
| DS-05 | About 190 of 240 fields have no tied label; guild switcher still nests a button in a button role | Needs its own pass |
| DS-07 | Status colour used as text on light surfaces: the shared `Alert` (warning 1.75:1, success 2.3:1), `StatusBadge`, Attendance credit numbers and grid letters, "Ineligible", "Approved" and "Pending" on Overview (OA F19, F33) | DESIGN.md says status is a fill. Changing the shared pieces changes every page, so the owner decides. DESIGN.md has no rule yet for dense letter cells or for bracket colours |
| DS-09 | White text on the orange accent fill measures 2.51:1 in the dark theme (the Export button and every accent control) | DESIGN.md sets `--accent-foreground` to white. Protected in this work, so the owner decides |
| KB-03 | 240 small targets on the final keyboard pass, 185 on the earlier one, which ran while some phone pages were part loaded (item links 18 to 20px tall, 22px remove buttons, 16px checkboxes). Raid mode rows nest the Wowhead link inside the row button (axe: 238) | The tooltip needs the link; target size is a density decision |
| RV-3 | Low: `computeAttendance` also returns `countedEventIds`, visible in the admin diagnose JSON; the Gargul export now errors on a failed read instead of exporting zero attendance; the landing "Log in" link fires `landing_cta_clicked`; `user-bundle` throws on read errors (callers catch) | For the owner to read. None changes a calculation |
| PB-02 | Example scores on the landing page cannot be traced to a source | Owner |
| PF-01 | Guild data fetched on the server never reaches the provider, which sits above the prefetch | Performance follow-up |

## Dependencies outside the UI

- `app/api/admin/sheet-import/route.ts` accepts an optional `settingsFields` list. Leaving it out behaves as before.
- Local only: the migrations lack the foreign key `loot_history.character_id -> characters`, so `/api/loot-history` returns 400 on a database built from them. Production not checked (U).
- `npm audit --omit=dev`, before the merge: 3 advisories (1 high, 2 moderate). The Next.js security update (16.4.6, PR 521) is now in this branch, through `main`.
- After an award, the sheet's refresh can read bad luck protection (BLP) before the award route has finished recomputing it, because the route does that after it answers (C). A second refresh shows the right number.
- The team members route deletes a raider's old team row before it writes the new one, so a failed write can leave the raider on no team (C).
- `/icons/crown.svg`, used by `app/components/WelcomeScreen.tsx`, returns 404 (O). Not looked into.

## Research used (Refero, live, 2026-12-16)

- Use: The Athletic stats `fdf7f7d0-08e6-4eb0-aad6-4a47b04d47d4`. One-line rows, rank and name first, aligned numbers, no alarm colour. For Master Sheet rows.
- Use: TravelPerk `9b03540c-d756-4d09-96c4-5b3b84ff9b86`. Names the filter and offers a reset. Applied to Loot Submissions.
- Use: Reown accept invitation, flow `5726`. Names team and inviter, accept or reject, named success. For invites.
- Use: OpenSea style `61804dea-d56d-48b8-9e18-e4d14da6bb36` and Fonts in Use `f2f1df76-1c2e-4e7c-a1a9-24669510d48a`. Principles only: colour belongs to the items, hierarchy by position.
- Reject: OpenSea's halo effects, Fonts in Use's light palette, and Reown's invite hidden behind a menu badge with a short toast.

## Copy, signed off

The owner approved this table on 2026-12-17, with two edits that are already in it: "Couldn't load guild" in the sidebar, and "Check your connection and try again." on the donations error. MS-08 was decided separately the same day and is the four "Score dialog" rows about "Winner". The dialog title was approved the same day too. The MS-09 rows at the end were approved the same day as part of the five tie changes. The three MS-23 rows at the end were approved on 2026-12-17, when the owner asked for the MS-23 fix to be merged; the last of them cannot show yet, because "Why?" never pairs an eligible raider with one who is not, and it stays as a safeguard. Add new wording under a new heading, so it is clear what has not been approved. The four MS-17 rows, the five finding 48 rows after them, the three finding 49 rows and the three finding 50 rows, now last in the table, were approved on 2026-12-18.

| Where | Before | Approved |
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
| Sidebar guild failed | Create a guild | Couldn't load guild |
| Overview, rejected list | (hidden) | Revise |
| Raid days failed | (looked empty) | Couldn't load raid days. Check your connection and try again. |
| Raid attendance failed | (looked empty) | Couldn't load attendance for this raid. Check your connection and try again. |
| Editing a raid, saved data failed | (overwrote) | Couldn't load this raid's saved data. Try again. |
| Clear raid data | browser dialog | Clear raid data / This removes all attendance and loot saved for this raid. You can't undo it. / Clear data |
| Loot edit failed | (partial) | Couldn't update loot, so nothing about loot was changed. Try again. |
| Loot lines unreadable | (dropped) | Some loot lines couldn't be read, so nothing about loot was changed. Fix them and import again. |
| Raid menu | (icon only) | Mark as excused, Actions for NAME |
| Clear item priority | (no question) | This removes every priority set for ITEM. You can't undo it. / Clear priority |
| Audit log, donations failed | (looked empty) | Couldn't load the audit log. Check your connection and try again. / Couldn't load donations. Check your connection and try again. |
| Loot settings failed | (silent) | Couldn't save loot settings. Your last change isn't saved yet. Check your connection and try again. |
| Team move failed | (silent) | Couldn't update NAME's team. Try again. |
| Premium, no guild | Sign in to upgrade your guild | Create a guild |
| Trial mark in rankings, the candidate dialog and the score dialog | (T), in yellow text | T, as a filled badge. Legend: "T = Trial member". Score dialog: "Trial members are shown with T in rankings." Read aloud as "T (trial member)" |
| Controls that had no name, read aloud only | (unnamed) | Invite link / Copy invite link / Remove invite link / Sort members / Team for NAME / Role for NAME / Move ROLE up / Move ROLE down / Edit ROLE / Delete ROLE / Expansion / Phase / Kind / Classification / Classification for ITEM / Raid / Slot / Sort by / Order / Previous page / Next page / Rows per page / Jump to boss / Reason / View / Team / Filter by boss / Raid on DATE / Loot list review updates / Resubmit reminders / Attendance by raid / Search the audit log / Filter by activity / Filter by action |
| Loot List rank table, read aloud only | (unnamed) | BRACKET ranks |
| Review dialog on every size, read aloud only | (unnamed) | Loot List review for NAME CLASS |
| Raid mode, raiders who share the top score | (no mark) | tied, as a filled mark on each |
| Raid mode on a phone | N total, at the right edge | · N total, beside the slot |
| Raid mode, the ineligible sign | ⊘ (unnamed) | Read aloud as "ineligible"; hover text "Ineligible" |
| Candidate dialog, award prompt | (no button) | Cancel |
| Candidate dialog, action column, read aloud only | (unnamed) | Award |
| Loot List, beside the ranked count | (nothing) | Not saved yet / Saving... / Draft saved TIME / Saved TIME (a list officers sent back) / Not saved, with Try again |
| Loot List, too many copies | Warning: Some items are on your list too many times. | On your list too many times: ITEM, ITEM. Remove the extra copies to submit. (the rule that follows is unchanged) |
| Review dialog, five-need list, column heading | Item #1, Item #2 | Need |
| Raid Teams, a roster or the teams did not load | 0 members / no teams | Couldn't load this team's members / Couldn't load raid teams, each with Try again |
| Master Sheet title on a phone | Loot Rankings · PHASE | Loot Rankings (the phase picker is directly below) |
| Loot List, bracket open and close on a phone, read aloud only | (not a control) | BRACKET, N ranked |
| Overview, missed raids | Absent / No show | No record / Signed up only / No-show (the words Attendance already uses) |
| Score dialog, column heading | Winner | Leading |
| Score dialog, score tile | Winner's score | Leading score |
| Score dialog, read aloud only | Winner's score breakdown | Leading raider's score breakdown |
| Score dialog, priority tip | The winner matched a priority that gave them a boost. | The leading raider matched a priority that gave them a boost. |
| Score dialog, title | Why didn't I get this item? | Why am I behind on this item? |
| Award prompt, default reason | No reason (score winner) | No reason given |
| Score dialog, title for a tie | Why am I behind on this item? | Why are we tied on this item? |
| Score dialog, label for a tie | -0.00 points behind | Tied |
| Score dialog, tip for a tie | You're neck and neck. (and the next sentence) | Your scores are equal. Ties go to a roll. |
| Score dialog, the same score when one of the two is not eligible | Tied | Same score |
| Score dialog tip, a close score when you are not eligible | Your scores are equal. Ties go to a roll. (or the "neck and neck" tip) | You aren't eligible for this item, so a close score doesn't go to a roll. |
| Score dialog tip, a close score when they are not eligible | Your scores are equal. Ties go to a roll. (or the "neck and neck" tip) | They aren't eligible for this item, so a close score doesn't go to a roll. |
| Master Sheet did not load, Rankings and Raid mode (MS-17) | No rankings yet / No raids yet / Submit your loot list first / items with nobody ranked, some with a short message | Couldn't load master sheet data. Check your connection and try again. / Try again (the words the short message already used) |
| Master Sheet, Summary did not load (MS-17) | No ranked items, with the message: Couldn't load aggregate data. Try refreshing the page. | The same sentence and button as Rankings |
| Master Sheet, the refresh after an award failed (MS-17) | Couldn't load rankings. Check your connection and try again. | Couldn't load master sheet data. Check your connection and try again. |
| Gargul export, a read failed (MS-17) | Couldn't load item priorities. Some data may be missing. / Couldn't load BLP data. Some data may be missing. / No ranked items found to export. Make sure submissions are approved. | Couldn't export data. Try again. (already used for other export failures) |
| Raid teams did not load (finding 48): Rankings, Raid mode and Summary | Every team's raiders as one, no message | Couldn't load master sheet data. Check your connection and try again. / Try again (words already used there) |
| The same, Attendance | Every team's raids as one, no message | Couldn't load attendance data. Check your connection and try again. / Try again (words already used there) |
| The same, Raid Tracking | Every team's raid days as one, no message | Couldn't load raid days. Check your connection and try again. / Try again (words already used there) |
| The same, Loot history | Every team's loot, no message | Couldn't load loot history. Try again. / Try again (the words its short message already uses) |
| The same, Loot Submissions | Every team's lists, no message | Couldn't load Loot Lists. Check your connection and try again. / Try again (words already used there) |
| Loot history did not load, first time (finding 49) | No loot awards found / Loot awards show up here after items are distributed in raid. With a short message: the server's own words, such as Internal server error, or Couldn't load loot history. Try again. | Couldn't load loot history. Try again. / Try again (words already approved for this tab in finding 48) |
| The same, after a change of team, phase, raid, search or date | The previous rows and totals, with the same short message | The same sentence and button |
| The same, after Load More | The short message with the server's own words, such as Internal server error | Couldn't load loot history. Try again. (a short message; the rows and Load More stay) |
| Loot history, under the filters, when the Phase and Raid lists did not load (finding 50) | (nothing; the lists offer only All phases and All raids) | Couldn't load phases and raids. Try again. / Try again |
| The same, under Phase in a raider's loot dialog | (nothing; the list offers only All phases) | The same sentence and button |
| A raider's loot dialog did not load (finding 50) | No loot here yet / This player has not been awarded any items. / 0 items received across all phases. With a short message: the server's own words, such as Internal server error, or Couldn't load this player's loot. Try again. | Couldn't load this player's loot. Try again. / Try again (the words the short message already used; no count) |

## Copy waiting for sign-off

| Where | Before | Proposed |
|---|---|---|
| Score dialog, tip for a close score | You were neck and neck. (the next sentence is unchanged) | You're neck and neck. |
| Score dialog for a tie, score tile | Leading score | Their score |
| Score dialog for a tie, column heading | Leading | Them |
| Score dialog for a tie, read aloud only | Leading raider's score breakdown | Their score breakdown |
| Rankings table, read aloud only, for a raider who shares an earlier place | (nothing) | shares place 1, score |
| Overview, Next in line | you're #1 | you're #1 by list rank |
| Overview, Next in line | Tied with: | Same list rank: |

## Verification

Run on 2026-12-16. **Final code** means `c745f248`: `main` merged in, plus the last four commits, checked in a clean copy with a fresh `npm ci`. Page widths, keyboard and numerals ran one commit earlier (`1a5ec1c0`); `c745f248` only changes when the save line shows. After that came two error messages and the score dialog (MS-08, MS-20 to MS-22), which also changed the score tiles on Overview. Those were checked in the browser on 2026-12-17. **Before the merge** means `a1a53c61` plus `5bf1ae71`. Browser checks used a local dev server and a local stand-in database.

| Check | Result |
|---|---|
| Typecheck | Final code: passes, `tsc --noEmit` exit 0 (O) |
| Lint | Final code: 0 errors, 373 warnings (372 before the merge) (O) |
| Full tests | Final code, full `npm test`: 359 files, 6,867 tests pass, 6 fail in 3 files (`purple-gradient-guard` 2, `react-server-client-directive` 3, `drop-unused-guild-update-functions-migration` 1). The same six failed before the merge and on the base commit: they compare file paths and fail on Windows separators. With the separators normalised in a scratch copy, nothing real is left behind them (O). Before the merge one real mismatch was, the yellow guard's pinned count, fixed in `5bf1ae71`. On Linux, in CI on `ffd1af42`, the whole suite passes (O) |
| Page widths | Final code: 192 checks at 320, 390, 768, 1023, 1024, and 1440x900 at 200% zoom, 32 page and role pairs. None wider than the screen, no page errors (O) |
| Browser scripts | Merged code: all eight pass from a clean snapshot: Master Sheet 14 of 14, Loot Lists 12 of 12, navigation and invites 8 of 8, guild loading 8 of 8, Raid Tracking 11 of 11, Attendance 12 of 12, shared dialog and toast 9 of 9, public pages 15 of 15. That is 89 checks, none failed, plus 15 of 15 on the new Forever Discovery and paste features from `main`. After LL-02 and LS-02: Master Sheet, Loot Lists, public pages, Attendance and guild loading rerun, 61 of 61, plus 52 checks for LS-02, 10 for narrow widths and the open picker, and 4 for MS-19, none failed. On `c745f248`: Loot Lists 12 of 12, shared dialog and toast 9 of 9, LL-02 40 of 40 (O). Two setup faults on the way, neither in the app: the dev Content Security Policy only allows a database on port 54321, so a copy on another port cannot sign in until that line is changed; and Raid Tracking's script had a fixed raid id. |
| Keyboard | Final code: 24 page states at 1440 and 390, 818 Tab stops. 0 without visible focus, 0 unnamed, 0 hidden. 240 small-target notes remain (KB-03). The same totals as before the merge. That pass opens the candidate dialog of an item nobody ranked, so the Award buttons were checked on their own: 15 of 15 reachable, named and visible at 390 and 1440 in both themes, Enter opens the prompt and Escape closes only the prompt (O). Pass 3 counted 184 because several 390 pages had only partly loaded on the slow server. Loot List at 390 gained 6 stops, the new bracket buttons (O). Item-link focus, unnamed selects and hidden focus stops: all three confirmed fixed (O) |
| WCAG 2.2 AA scan (axe) | Final code, the changed parts only: the save line is clean, also when a save fails, at 390 and 1440 in both themes. The review dialog has contrast findings from status colour used as text (DS-07): 2 at 390 in dark, 20 at 390 and 14 at 1440 in light, 0 at 1440 in dark (O). The full scan below is from before the merge and was not repeated. Settled scan of the branch, waiting for content and fade-in: 65 page states (main routes, both themes, 1440 and 390), no scan errors. Against the earlier base scan on the 53 states both cover: button-name 118 to 0, select-name 483 to 20, nested-interactive 829 to 17, scrollable-region-focusable 12 to 0, label 13 to 12, aria-input-field-name 496 to 496 (DS-05). color-contrast 1,305 to 635, but the base scan read some pages mid fade-in, so that pair is not a strict comparison. Across all 65 now: nested-interactive 971 and target-size 952 (almost all Raid mode rows, which the base scan did not open; KB-03), color-contrast 641 (DS-07, DS-09), aria-input-field-name 496 (DS-05), select-name 20 and label 12 (the Loot settings dialog). Overview, light, 1440: contrast 25 on base, 13 now (O) |
| Screen reader | **Not possible here.** No screen reader can be driven from this setup. Names, roles and states were checked through the accessibility tree and axe instead; real speech output is unverified (U) |
| Detector, before and after | Final code: `app/` 63 and `components/` 0, the same 63 as the baseline, none new and none gone (O). Before the merge: `app/` 63 and 63, the same 63 findings (exit 2). `components/` 0 and 0. Files changed in the visual pass: 0. `/landing` at 390x844: 11 and 11; at 1440x900: 13 and 13; both identical to the baseline. No findings resolved, none added (O) |
| Master Sheet, before and after | Raid mode at 390: 420px wide with 238 of 238 rows overlapping, now 390px and 0 of 238. Candidate dialog at 390: Edit priority overlapped Close by 15px, now 210px clear; Award pinned in view. Rankings at 1440: 1,430px. axe on the dialog and the award form: clean at both widths in both themes (O) |
| Score columns | Digits align (zero spread) on Master Sheet, Attendance and Overview, measured directly (earlier session; not rerun) |
| `visual:numerals` | Final code: passes, exit 0 (O). Passed before the merge too, exit 0. The script's two controls behave: its Poppins control is uneven (14.344px spread), its monospace control is even. Digits are uniform at weights 400 to 700 on `/design-system` and `/landing` (O) |
| `visual:baseline` | Before the merge; not recaptured since. An early run waited 15 seconds on Loot Management for a button that never came, because the app's own rate limit had answered 429; the script now stays under the limit [`4dbb1349`]. All 48 images captured. The command then exits 1 on its last step, `git rev-parse`, because the scratch copy it ran in is not a git checkout; the images were written first (O). Against the base set: the public pages (blog post, compare, pricing, research) are identical at 1440 and differ by 0.1 to 0.4% at 390, all in the header band. Profile 0.04 to 0.06%. Design System 1.2 to 2.5%. Overview and home 0.7 to 1.8%. Loot Management 4.8 to 9.8%. Master Sheet 7 to 36%, and taller (10,964 to 11,184px at 1440; 16,373 to 17,522px at 390). Guild Settings 16 to 38%, and taller (2,704 to 3,003px; 3,842 to 4,494px). Raid Tracking 0.3% in dark at 1440 and 16 to 17% at 390, where the base page was 420px wide and now fits. Raid Tracking in light at 1440 reads 10.5% only because the base image caught the loading skeleton (viewed). The large figures on long pages come from content moving down the page (I). Against the earlier branch set, taken before this session's commits, only two things moved, both intended: Master Sheet (0.15% at 1440; 11 to 16% at 390, where the page is 104px shorter) and the header line on Overview and home (0.3 to 1.6%). Two more images differ by 0.01% or less (a 1px line, a 7 by 8px patch). Loot Lists and Attendance are not among this script's 48 images; they were checked with their own captures (O) |
| Production build | Final code, with Next.js 16.4.6: passes on the first run, exit 0 (O). Before the merge, the first run of each build was ended by the security upgrade notice for 16.4.1 and the retry passed. That notice is gone with the upgrade |
| Performance | Before the merge; not measured again since. Local production builds of base and branch, 7 runs each, cache off. Load event in ms, base then branch, at 1440 and at 390: Master Sheet 155/165 and 107/111, Overview 149/147 and 113/112, Attendance 148/148 and 106/100, Loot List 149/158 and 127/116. JavaScript sent grew by 1 to 7 KB a page (Master Sheet 440 to 442 KB, Overview 501 to 508 KB at 1440). Largest paint equal or lower, within noise. This is localhost with made-up data: it compares the two builds and says nothing about a real network or a real phone. Scroll frame rate was not measured (O) |
| Independent review of the branch | Done in three read-only rounds by reviewers who had not written the code. Round one, over `0bb80676..` before the visual commits: the bugs in finding 30, all fixed, then no high-severity bugs left; two changes outside this work's limits (RV-1, RV-2) and low notes (RV-3). Round two, over the visual commits, the merge and `462fd739`: one low finding, MS-19, fixed. Round three, over the MS-19, LL-02 and LS-02 commits: two medium findings in the new save line, fixed in `c745f248`, and nothing lost by moving the phone review page to `Modal`. It also noted that "Try again" is offered when the server refused the save for a lasting reason (a lock, or a raider who left the guild); pressing it only shows the reason again, so it stays |
| Merge with main | Done [`573f22c9`]: 32 commits, up to `3de6053b`. One conflict, two places in `MasterSheetContent.tsx`, where this branch's error and stale-response guards met main's Discovery drops and `fetchBlp` helper; both sides kept. `main` moved on after that, see the second merge below (O) |

### Final code, 2026-12-17

Run on `d954dbb9`: `main` merged in up to `b24f34ec`, with the tie changes, the sheet's marks and places, the bot and Overview on top.

| Check | Result |
|---|---|
| Typecheck, lint, production build, path check | Pass. Lint: 0 errors, 371 warnings (O) |
| Full tests | 6,935 pass. 6 fail in the same 3 files as before, only on Windows (O) |
| Detector | `app/` 63 and `components/` 0, the same as the baseline (O) |
| Ties in the candidate dialog | 30 of 30 at 1440, 390 and 320: shared places, filled Award buttons only on the best eligible raiders, the banner, what an award saves, the tied score dialog, and the attendance gate cases (O) |
| Ties on the sheet | Rankings and Raid mode with the attendance gate off, at 15 and at 16, at 1440 and 390 in both themes: places match `sharedPlaces`, marks follow the rule, Raid mode's top three match, the dialog names the same raiders and places, no view wider than the screen. 60 of 60. The desktop cell "Corvane #1 54.00 tied": the cell is 117.5 to 118.5px wide, the score line 82.9 by 18.5px on one line, "#1" sits 17.3 to 31.6px into the cell, and screen readers hear "shares place 1, score" (O) |
| "Leading" score dialog | 24 of 24 at 1440, 390 and 320 (O) |
| Other browser scripts | Loot Lists 12 of 12, navigation and invites 8 of 8, guild loading 8 of 8, Raid Tracking 11 of 11, Attendance 12 of 12, shared dialog and toast 9 of 9 (O) |
| Donations error | With donations on and the read made to fail, at 1440 and 390: the page says "Couldn't load donations. Check your connection and try again.", Try again loads them once the read works, and a normal load shows no error. 6 of 6 (O) |
| Overview, Next in line | "you're #N by list rank" and "Same list rank:" on every card, #1 green, at 320, 390 and 1440 in both themes. With a 65-character item name: the card is 288px wide at 320, 358px at 390 and 561px at 1440, the name is cut with an ellipsis and ends at 259, 329 and 443px, and nothing scrolls sideways. 13 of 13 (O) |
| Master Sheet pass | 14 of 14 (O) |
| Public pages | 15 of 15 (O) |
| Expansions after PR 550 | Classic and Forever pages at 320, 390, 768, 1024 and 1440: nothing past its box, no page errors (O) |
| Page widths | 192 checks from 320 to 1440 and at 200% zoom: none wider than the screen, no page errors (O) |
| Review of the late commits | A reviewer who had not written them read `88308a54` to `4d76e830` and the `lib/utils.ts` merge. No confirmed bugs; the 1,095 related tests pass. One older edge case is logged as MS-23 (O), since fixed, finding 45 |
| Merges with main | `8d7fffd3` (PR 547, PR 551) and `1fe8051c` (PR 552): no conflicts. `d954dbb9` (PR 550): one conflict in `lib/utils.ts` and its test, where both sides taught `cn()` the text sizes. Kept main's list and test, and this branch's radius and shadow lists (O) |

The browser results are from one run on its own, 15:15 to 15:35. An earlier run overlapped a second one on the same test data from 14:45 to 15:07; each reset the data under the other, so neither counts. Three checks were fixed in the scripts along the way: the cell check read the hidden "shares place 1, score" words as visible text; the Overview check matched the item name too strictly and found no card at 1440; and the donations check in the "Leading" script runs with donations off in the test data, so the error cannot appear there. It still fails for that reason; the donations row above is the check with them on. The keyboard, axe, performance and screenshot passes above were not repeated.

## Rollback

Each commit stands on its own user task and can be reverted alone with `git revert <hash>`, newest first. A few to know about: `dd7ff323` and `f9f4bfe0` both touch Attendance, so revert `dd7ff323` first; `e1876ca8` fixes `5437bef2`, so revert it first too; `769ffee6` and `a25aab1b` both touch the candidate dialog, so revert `769ffee6` first; `5bf1ae71` only re-pins a guard for `a1a53c61`, so revert the two together. Later commits sit on top of earlier ones: revert `c745f248`, then `56236fae`, before `a1a53c61` or `3a276269`, `d5a04f2a` before `769ffee6`, and `1a5ec1c0` before `7a15d8bf` or `f31ac806`. To bring back the old `/master-loot` page, revert the commit that removes it, then `01402c58`. The tie commits build on each other: revert `b239af41`, then `04ee7d44`, before `88308a54`. `65cb2307` (the Discord bot) and `4d76e830` (Overview) stand alone; a bot revert reaches Discord only when the bot redeploys. The merges `573f22c9`, `8d7fffd3`, `1fe8051c` and `d954dbb9` need `git revert -m 1`. Reverting `d954dbb9` would also undo main's own `cn()` fix from PR 550, so leave that merge in place. This branch's own commits add no migrations, no stored data changes and no new dependencies.

## Walkthrough for one officer and one raider

Not yet run with real people. Read the prompt out, do not coach, write down what they do.

1. **Officer, Master Sheet:** "This just dropped. Who's next, why, and has anyone received it yet?" Success: opens the item, names the leader and one reason for the score, tells a tie from a lead, and points to Recent awards for who already has it.
2. **Raider, Loot Lists, once in a ranked phase and once in a Discovery phase:** "You changed your list. Can officers see your edits right now?" Success: says whether the change is only a draft or was submitted, and what to press next. The ranked editor now says "Draft saved" (LL-02); Discovery picks still say nothing until they are sent (LL-04), so expect hesitation there.
3. **Raider, Attendance:** "My attendance looks wrong. Which raids counted?" Success: opens "Which raids counted?", names the dates and team, and finds a "No record" raid by its words, not its colour.

| Date | Role | Prompt | What they did | Outcome |
|---|---|---|---|---|
| | | | | |
