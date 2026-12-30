-- Let a guild count attendance across raid teams.
--
-- Problem
-- -------
-- Each raid team scores attendance on its own. A raider on a 10-man and a
-- 40-man team can skip every 10-man without it touching their score on the
-- 40-man's Master Sheet, and Overview, Discord and the addon show the better of
-- the two. Guilds whose raid sizes feed one another want one score instead.
--
-- Fix
-- ---
-- guild_settings.combined_team_attendance turns that on for a guild. Raiders are
-- then scored once, on the raids of every team they are on
-- (domain/scoring/combined-teams.ts). Scores are worked out on read, so turning
-- it on or off changes no saved row.
--
-- Readers: the Master Sheet, Attendance, Overview, GET /api/bot/score, the addon
-- routes and /api/admin/diagnose. Writer: PUT /api/guild-settings
-- (manage_settings), through the service role. The existing guild_settings
-- policies cover the new column.
--
-- Production safety
-- -----------------
-- SET LOCAL lock_timeout gives up after 5 seconds instead of queueing. The
-- column has a constant default, a metadata change with no table rewrite. False
-- is how every guild is scored today, so nothing changes until an officer turns
-- it on. The statement is re-runnable. Apply this file before the code goes live:
-- GET /api/bot/score and /api/admin/diagnose select the column by name and fail
-- without it. Every page reads a missing column as off, and does not save it.
--
-- Rollback
-- --------
-- Revert the code first, then:
--   ALTER TABLE "public"."guild_settings" DROP COLUMN IF EXISTS "combined_team_attendance";

SET LOCAL lock_timeout = '5s';

ALTER TABLE "public"."guild_settings" ADD COLUMN IF NOT EXISTS "combined_team_attendance" boolean DEFAULT false NOT NULL;

COMMENT ON COLUMN "public"."guild_settings"."combined_team_attendance" IS 'Score each raider once, on the raids of every raid team they are on. False scores each team on its own.';
