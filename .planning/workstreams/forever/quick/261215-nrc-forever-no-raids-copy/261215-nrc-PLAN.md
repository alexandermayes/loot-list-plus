---
quick_id: 261215-nrc
title: Correct the "no raids open yet" messages for Forever guilds
branch: fix/forever-no-raids-copy
---

# Quick 261215-nrc: no raids wording

**Goal:** a Forever guild with no raid turned on is told that, not that WoW Forever has no raids open. Asked for by the owner on 2026-12-15.

## Tasks

1. Reword the shared empty card, the setup guide's waiting note and the raid settings page. Forever guilds only.
2. Update the tests and add one for the raid settings page with no raids.

## Done when

- No Forever screen says raids are not open.
- lint, typecheck and tests pass.
