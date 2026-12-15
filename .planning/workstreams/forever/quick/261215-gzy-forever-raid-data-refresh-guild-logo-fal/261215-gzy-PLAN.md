---
phase: quick-261215-gzy
plan: 01
type: execute
wave: 1
depends_on: []
autonomous: true
requirements: [EXPN-01, EXPN-04, EXPN-06]
must_haves:
  truths:
    - "Every Forever raid carries a pinned wago mapId, and each raid's boss list equals the committed snapshot's encounters on that map, in OrderIndex order"
    - "The provisional allowlist is empty and PROVISIONAL_CEILING is 0; the ratchet itself still works and is tested against a synthetic provisional manifest"
    - "A guild logo that fails to load asks the server once for the current Discord icon, and shows the no-logo fallback when there is none"
    - "Saving guild settings re-reads the Discord icon and never writes a stale icon_url back"
    - "The guild reserve modal offers only Known raids, the same rule POST /api/reserve-runs enforces"
---

# Quick 261215-gzy: Forever raid data, guild logo, reserve dead end

<objective>
Forever raids opened on 2026-12-09 but the manifest still held the pre-launch guide names, Hyjal Summit had no bosses, and "Barrow Deeps" matched no wago map because the live map is "The Barrow Deeps". Saved guild logos go dead when a Discord server changes its icon, and the reserve modal let officers pick Discovery raids that the API then refused.
</objective>

<tasks>

<task id="1" branch="fix/forever-support">
`data/expansions/forever/manifest.ts`: pin mapId 3052, 2981 and 249; list the 9 Barrow Deeps and 13 Hyjal Summit encounters as verified, in OrderIndex order. Deepscar Matriarch and Ravus and Darlissa have no encounter row in the live build and leave the list. Raid names do not change: guild tiers store them. Regenerate `reference/wago.json` with `scripts/expansions/snapshot-reference.ts`. Empty the allowlist, ceiling 0. Tests: hand-transcribed boss lists, a snapshot-equals-manifest guard, ratchet tests on a synthetic provisional manifest.
</task>

<task id="2" branch="fix/forever-support">
`app/components/GuildIcon.tsx` replaces the bare image at the six places that render `icon_url`. New `POST /api/guilds/refresh-icon` (member only; the icon comes from the stored Discord server id, never from the request). `lib/discord-guild-icon.ts` holds the icon URL rule the create and guild-icon routes each had a copy of. `GuildSettingsContent.tsx` re-reads the icon on every save and sends `icon_url` only when Discord answered.
</task>

<task id="3" branch="fix/forever-support">
`CreateReserveRunModal.tsx`: guild-mode tier query filters `list_mode = 'known'`. The Forever empty state reuses the existing string "Not available for WoW Forever yet", because "no raids open yet" is no longer true.
</task>

</tasks>

<out_of_scope>
- `ForeverAnnouncementModal.tsx` and other "no raids yet" copy: needs the owner's wording.
- Applying the catalog sync to existing guilds: needs the service-role key, owner runs it.
</out_of_scope>

<verification>
`npm run lint`, `npm run typecheck`, `npm test`, then the setup guide and a dead logo in a browser.
</verification>
