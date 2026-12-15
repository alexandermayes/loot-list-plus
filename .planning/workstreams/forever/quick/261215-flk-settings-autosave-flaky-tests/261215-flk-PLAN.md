---
quick_id: 261215-flk
title: Two tests that fail at random in CI
branch: fix/flaky-modal-and-settings-tests
---

# Quick 261215-flk: random test failures

**Goal:** the announcement pop-up and loot style tests stop failing at random. A failed run on `main` makes Railway skip the deploy. Asked for by the owner on 2026-12-15.

## Tasks

1. Reproduce both failures on demand.
2. Fix the cause of each, in the page where the page is at fault.

## Done when

- Each forced failure passes after the fix.
- lint, typecheck and tests pass.
