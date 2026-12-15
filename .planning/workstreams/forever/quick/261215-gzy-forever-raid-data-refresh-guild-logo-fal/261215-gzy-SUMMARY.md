---
quick_id: 261215-gzy
status: complete
date: 2026-12-15
branch: fix/forever-support
---

# Quick 261215-gzy summary

## Changed

- **Forever raids.** mapId pinned for all three raids (3052, 2981, 249). Barrow Deeps lists 9 bosses and Hyjal Summit 13, from build 1.60.1.71427; all are verified. Deepscar Matriarch and Ravus and Darlissa are gone because the live build has no encounter for them. Snapshot regenerated, allowlist empty, ceiling 0. A new test fails when the snapshot and the manifest disagree, and the weekly refresh PR text says so. Raid names are unchanged.
- **Guild logo.** `GuildIcon` is used at all six places. A logo that fails to load asks `POST /api/guilds/refresh-icon` once, then shows the current icon or the fallback. Saving guild settings re-reads the icon and sends `icon_url` only when Discord answered. The sidebar's no-logo square is now the guild's initial, as elsewhere.
- **Reserve modal.** Offers only Known raids. A Forever guild sees "Not available for WoW Forever yet".
- **Wording.** The announcement popup no longer says Forever raids are missing. The setup guide drops an opening date the day after it passes. Both await owner sign-off in PR #530.

## Live data

On 2026-12-15 six Forever guilds had no raid tiers. Each got the three manifest raids (18 tiers) and their need rows (2,610), in one transaction that was rehearsed with a rollback first. It ran as SQL through the Supabase CLI because the service role key is not on this machine; the rows came from `planCatalogSync` and `planNeedRows`, and the need rows matched those of the working guilds exactly. Afterwards all 15 Forever guilds have three raids and no duplicate names.

`npm run sync:forever -- --apply` would also have switched two guilds (6 tiers) from Known to Discovery. Those were held back for the owner, who approved the switch the same day. They held no loot items, rankings or submissions, so nothing was lost. The 6 tiers are now Discovery with 870 need rows, rehearsed and applied the same way. All 15 Forever guilds now have three Discovery raids and 435 need rows each.

## Verified

- `npm run lint` 0 errors, `npm run typecheck` clean, 6,544 tests pass. `react-server-client-directive.test.ts` needs `node_modules` inside the worktree, so CI covers it.
- In a browser with stand-in data and a real dead Discord icon URL: refresh, fallback, one request per dead logo, boss lists, reserve modal.

## Not verified

- The refresh against a real guild and bot token.
- The settings save change has no test of its own.

## Left open

- PR #520 (snapshot refresh) is superseded once PR #530 merges.
