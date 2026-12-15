---
quick_id: 261215-rlv
title: Raid loot view for Forever guilds
branch: feat/forever-raid-loot
---

# Quick 261215-rlv: raid loot view

**Goal:** a Forever raider can see what each boss drops while they pick their five needs. Read only: no list, score or database change. Ranking real items stays in KNOWN-01, after about three resets.

**Owner decisions (2026-12-15):** build the raid loot page now; put it next to the loot list. It is a second view inside Loot Lists, not a sidebar entry, because SIMP-02 is cutting the sidebar down.

## Tasks

1. Data: boss to item ids in `data/expansions/forever/raid-loot.ts`; item details in `reference/raid-loot-items.json`, written by `npm run loot:forever` from Wowhead tooltips. No runtime or test code fetches (EXPN-06).
2. View: `RaidLootView` behind a "Your 5 / Raid loot" switch. The picker stays mounted so unsaved picks survive the switch.
3. Icons: the icon script also covers Forever ids.

## Done when

- Every manifest boss either lists drops or is named as having none reported.
- A test fails if an id has no details, sits under two bosses, or names a boss the manifest does not have.
- lint, typecheck and tests pass; checked at 375px and desktop width.
