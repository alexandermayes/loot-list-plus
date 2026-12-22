-- Let one character be on several raid teams of a guild.
--
-- Problem
-- -------
-- raid_team_members_guild_character_unique allows one row per guild and
-- character, so a raider can be on one team at a time. A guild whose raiders
-- rotate between groups every week has no way to put a raider on both groups,
-- and adding them to a second team took them off the first (GH #619).
--
-- Fix
-- ---
-- Drop that constraint. raid_team_members_team_character_unique stays, so a
-- character is still on each team at most once, and POST
-- /api/raid-teams/[id]/members still has the unique key its upsert names.
--
-- Callers checked
-- ---------------
-- Nothing in the database reads the dropped constraint: no function, trigger or
-- policy uses ON CONFLICT (guild_id, character_id) on this table. Its index is
-- not missed either, because idx_raid_team_members_guild_id and
-- idx_raid_team_members_character_id cover both columns.
--
-- Production safety
-- -----------------
-- No row changes when this deploys, and every guild still has one team per
-- raider until an officer adds a second one. The previous version of the app
-- works with or without the constraint, because it removes the other team
-- itself. SET LOCAL lock_timeout gives up after 5 seconds instead of queueing.
-- The statement can run again.
--
-- Rollback
-- --------
-- Only while nobody is on two teams of one guild. Otherwise the statement fails
-- and changes nothing, and an officer has to pick one team for each raider that
-- the query lists.
--   SELECT guild_id, character_id FROM public.raid_team_members
--     GROUP BY guild_id, character_id HAVING count(*) > 1;
--   ALTER TABLE ONLY public.raid_team_members
--     ADD CONSTRAINT raid_team_members_guild_character_unique UNIQUE (guild_id, character_id);

SET LOCAL lock_timeout = '5s';

ALTER TABLE ONLY "public"."raid_team_members"
    DROP CONSTRAINT IF EXISTS "raid_team_members_guild_character_unique";
