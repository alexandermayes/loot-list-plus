---
quick_id: 261215-nrc
status: complete
date: 2026-12-15
branch: fix/forever-no-raids-copy
---

# Quick 261215-nrc summary

Code is in PR #536, waiting for owner copy sign-off.

## Changed

- `NoRaidsEmptyState` (Overview, Loot Lists, Master Sheet): "No raids turned on", and that an officer can turn one on in Guild Settings.
- Setup guide waiting note: "Needs a raid turned on".
- Raid settings page with no raids: "Your guild has no raids set up yet."

## Verified

- `npm run lint` 0 errors, `npm run typecheck` clean, all 6,582 tests pass.

## Not verified

- Not opened in a browser; only text changed.

## Left open

- The Classic card says the expansion's raids are not open even when an officer turned them all off.
