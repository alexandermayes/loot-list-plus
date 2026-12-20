---
name: lootlist-ux
description: Use when designing, changing or reviewing any LootList+ screen, component or user-facing text. Covers the raid-night test, roles and list modes, honest status wording, motion, and the checks a UI change must pass.
---

# LootList+ UX

The system already exists. Read it, do not restate it: `DESIGN.md` (tokens, components, accepted contrast gaps), `.impeccable/config.json` (detector exceptions), `.claude/commands/regression-check.md`.

## The test

A boss just died. Can an officer find the item, say who is next and why, see whether it was already awarded, and record it once? Can a raider see their own position and the rule that mattered?

## Never blur these

- **Leading is not awarded.** A score lead, a tie and a completed award are three states. Never infer a roll from close scores.
- **Failed is not empty.** A failed read gets an error and a retry, never "none yet". A filtered list with no matches names the filter and offers a reset.
- **Saved is not submitted.** Local edit, saving, draft saved, pending review, sent back, approved and locked are separate words.
- **Roles.** `manage_loot` awards, `manage_submissions` reviews, `view_master_sheet` only views. Test each one's absence.
- **List modes.** Known and mixed phases use the ranked editor. All-Discovery phases use five needs and save only on submit. A need has no Wowhead id.
- Never print an id. Unresolved people get an honest fallback label.

## Behaviour

- One intended award makes one request. Destructive actions name their item, person and consequence.
- Escape closes only the top layer. Actions are never hover-only.
- Do not change scoring, ties, eligibility or precision to make a screen easier to draw.

## Voice and motion

Read `WRITING.md` before writing or changing any user-facing text, then run the `humanizer` skill over it. Answer like a raid lead between pulls: specific verb, object, consequence. No em dashes. The owner signs off user-facing copy, so log each change as before/after. Motion uses the 150/200/300ms tokens, only to show cause and effect, and respects reduced motion.

## Before calling it done

1. Same task before and after: officer and raider, 390x844 and 1440x900, both themes; then 320, 768, 1024, 200% zoom, long names.
2. Keyboard only, visible focus, no document overflow (measure it, never hide it).
3. Focused Vitest including a permission-negative and a failure case, then `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
4. `npx impeccable@4.13.16 detect --json app/ components/` against the saved baseline.
5. Update the living audit: `.planning/workstreams/design-system/UX-OVERHAUL-2026-12.md`.
