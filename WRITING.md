# Writing for LootList+

This covers every word a raider or officer can read: pages, blog posts, help articles, buttons, errors, Discord messages, changelog entries and page descriptions.

Run the [humanizer skill](.claude/skills/humanizer/SKILL.md) over new copy before it ships. It is a copy of [blader/humanizer](https://github.com/blader/humanizer) v5.0.2 (MIT). The rules below are ours and win when the two disagree.

## Who is talking

Write like a raid lead answering a question between pulls. Name the action, the thing it happens to, and what happens next. Blog posts are Zev's, in the first person, and can keep opinions, jokes and complaints.

## What to cut

| Habit | Instead of | Write |
|---|---|---|
| Denying something nobody said | "It's not about control, it's about consistency." | "Every raider gets scored by the same rules." |
| One-line closers | "Done." / "The math is the math." | End on the last useful fact. |
| Staged openers | "Here's the thing:" | Start with the thing. |
| Lists of three for rhythm | "fair, fast and transparent" | The one that is true and specific. |
| Praise for ourselves | "a powerful, seamless way to manage loot" | What it does: "Scores every raider for every item." |
| Summaries that repeat the page | "The bottom line" | Delete it, or give the next step. |
| Feelings about the screen | "Understanding how your priority is calculated" | "How your score adds up" |

## House rules

- No em dashes, and no double hyphens standing in for one.
- Don't promise an outcome we can't control. LootList+ shows a score and the officers decide.
- Keep states apart: leading is not awarded, failed is not empty, saved is not submitted.
- Errors say what failed and what to do next.
- Short labels can stay short. "Create guild" needs no rewrite.

## Leave these alone

- Customer quotes, down to the punctuation.
- Privacy and terms wording.
- Figures and method notes in the research report.
- Item names, boss quotes and tooltip flavor text.

## Sign-off

The owner approves user-facing copy. List each change as before and after in the pull request or in a copy log under `.planning/`. When a public page's words change, update its date in `data/content-dates.json` (see `lib/CONTENT-DATES.md`).
