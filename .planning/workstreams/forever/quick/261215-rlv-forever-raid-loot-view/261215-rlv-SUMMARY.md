---
quick_id: 261215-rlv
status: complete
date: 2026-12-15
branch: feat/forever-raid-loot
---

# Quick 261215-rlv summary

Code is in PR #533, waiting for owner review and copy sign-off.

## Changed

- **Raid loot view.** Discovery guilds get a "Your 5 / Raid loot" switch on Loot Lists. The view lists drops by raid and boss with Wowhead links, a slot filter, and only the raids the guild has on. Read only: no list, score or database change. Phones get a dropdown for the raid.
- **Data.** `data/expansions/forever/raid-loot.ts` holds boss to item ids; `reference/raid-loot-items.json` holds the details, written by `npm run loot:forever`. No runtime or test code fetches (EXPN-06).
- **Icons.** The icon script covers Forever ids. 355 icons added (291 Forever, 64 older gaps), none changed or lost.

## Data quality

301 drops for 19 of 23 bosses, from two published lists that do not say how they collected them. All 301 names match Wowhead. Wowhead names a dropper for 253, with no disagreement; 48 have none (14 on both lists, 34 on one). Four Barrow Deeps bosses have no reported drops and the view names them.

## Verified

- `npm run lint` 0 errors, `npm run typecheck` clean, 6,575 tests pass. `react-server-client-directive.test.ts` needs `node_modules` inside the worktree, so CI covers it.
- In a browser with stand-in data at 1360px and 375px: raids, slot filter, a switched-off raid, tooltips, unsaved picks surviving the switch.

## Not verified

- A signed-in account in a real guild.
- Priestess of the Eclipse as Anara Chillwind, and The Restoration of Ala'ro as Elder Minderel. Matched by elimination; the owner is asked to confirm in the PR.

## Left open

- Ranking real items stays in KNOWN-01.
- `ItemLink` colors every name epic purple; 9 of these items are rare or uncommon.
