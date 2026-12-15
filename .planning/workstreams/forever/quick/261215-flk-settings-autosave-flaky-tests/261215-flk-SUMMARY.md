---
quick_id: 261215-flk
status: complete
date: 2026-12-15
branch: fix/flaky-modal-and-settings-tests
---

# Quick 261215-flk summary

Code is in PR #538, waiting for owner review.

## Changed

- **Loot Settings page (a real bug).** Autosave ran on a 100 ms guess about when loading had finished. On a slow device, opening the page saved the loaded settings back, and an edit inside the 100 ms was never saved. It now runs only after an edit in the settings window, and still never after a failed read.
- **Announcement pop-up tests.** They wait until the dialog takes focus before pressing a key. The pop-up is unchanged.

## Verified

- The CI failure was recreated with slow renders and slow clicks: the old page fails 3 of 3, the new one passes 3 of 3. A slow page test is kept.
- `npm run lint` 0 errors, `npm run typecheck` clean, all 6,583 tests pass.

## Not verified

- The settings page in a browser with a signed-in officer.
