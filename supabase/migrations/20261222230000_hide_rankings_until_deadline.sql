-- Hide a phase's rankings from raiders until its submission deadline (GH #626).
--
-- Problem
-- -------
-- Officers can hide the master sheet with the Ranks switch, but only by hand.
-- A guild that keeps rankings hidden while lists are open has to remember to
-- turn every raid of the phase back on when the deadline passes.
--
-- Fix
-- ---
-- expansions.deadline_hidden_phases lists the phases the option is on for. The
-- deadlines stay in expansions.phase_deadlines. Nothing is written when a
-- deadline passes: domain/loot/rankings-hold.ts compares it with the current
-- time on every read, so there is no job to run late.
--
-- Readers: POST /api/master-sheet/visibility, GET /api/bot/priority, the master
-- sheet, the overview and the expansion settings page. Writer: PATCH
-- /api/guilds/[id]/expansions/[expansionId] (manage_settings), through the
-- service role. The existing expansions policies cover the new column.
--
-- Production safety
-- -----------------
-- SET LOCAL lock_timeout gives up after 5 seconds instead of queueing. The
-- column has a constant default, a metadata change with no table rewrite. An
-- empty list is the option turned off, so nothing changes for any guild until
-- an officer turns it on. The statement is re-runnable. Ship this file before
-- the code that reads the column.
--
-- Rollback
-- --------
--   ALTER TABLE "public"."expansions" DROP COLUMN IF EXISTS "deadline_hidden_phases";

SET LOCAL lock_timeout = '5s';

ALTER TABLE "public"."expansions" ADD COLUMN IF NOT EXISTS "deadline_hidden_phases" integer[] DEFAULT '{}'::integer[] NOT NULL;

COMMENT ON COLUMN "public"."expansions"."deadline_hidden_phases" IS 'Phases whose rankings stay hidden from raiders until the submission deadline in phase_deadlines passes. Empty means the option is off.';
