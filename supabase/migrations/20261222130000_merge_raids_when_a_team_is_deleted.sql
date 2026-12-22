-- Deleting a raid team merges its raids into the raid with no team on the same date.
--
-- Problem
-- -------
-- raid_events.raid_team_id is set to NULL when its team is deleted. Since
-- 20260825000000 a guild can hold only one scheduled raid with no team per
-- date (raid_events_guild_date_team_key, NULLS NOT DISTINCT). So the delete
-- failed with a duplicate key error whenever the guild already had a raid with
-- no team on one of the team's dates (GH #618). A guild with two teams on one
-- night always got there: deleting the first team leaves the night with no
-- team, and deleting the second one collides with it, every time.
--
-- Fix
-- ---
-- A BEFORE DELETE trigger on raid_teams. For each date the team shares with a
-- raid that has no team, it moves the team raid's attendance, loot and bad
-- luck credit to that raid and deletes the emptied raid. The other raids of
-- the team lose their team exactly as before.
--
-- When both raids have a row for the same raider
-- ----------------------------------------------
-- Attendance: one row stays, in this order: a points value an officer typed,
--   attended or benched, late, excused, no show, absent. On a tie the row of
--   the raid with no team stays. A signup on either row is kept.
-- Loot: every award stays. A second copy of the same item for the same raider
--   gets the next award_copy.
-- Bad luck credit: one credit per raider and item stays.
--
-- The raid itself
-- ---------------
-- If either raid was held (not skipped, with someone attending or benched, or
-- with loot) the night is not skipped. Otherwise it is skipped if either one
-- was. Notes of both are kept. The log link and raid tier are taken from the
-- team's raid only when the other has none.
--
-- What changes for scores
-- -----------------------
-- The night counts as one raid that everybody who came to either group
-- attended, instead of two raids of which each raider missed one. The next
-- time bad luck protection is recomputed for an item awarded that night, a
-- raider from either group who ranked it and did not win it counts as passed
-- over, as on any night of a guild without teams.
--
-- Callers checked
-- ---------------
-- DELETE /api/raid-teams/[id] (service role), a signed-in officer through the
-- raid_teams_delete policy, delete_guild (its raids are gone before its teams,
-- so nothing matches) and the cascade from guilds. The function is SECURITY
-- DEFINER, like the foreign key action it runs in front of, and cannot be
-- called directly. A caller RLS refuses deletes no row, so the trigger never
-- runs for them.
--
-- Production safety
-- -----------------
-- No existing row changes when this deploys. The merge and the delete are one
-- statement, so an error leaves everything as it was. Every statement can run
-- again. SET LOCAL lock_timeout gives up after 5 seconds instead of queueing.
--
-- Rollback
-- --------
--   DROP TRIGGER IF EXISTS "merge_deleted_team_raids" ON "public"."raid_teams";
--   DROP FUNCTION IF EXISTS "public"."merge_deleted_team_raids"();

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION "public"."merge_deleted_team_raids"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_pair record;
  v_held boolean;
BEGIN
  FOR v_pair IN
    SELECT team_raid.id AS from_id, no_team_raid.id AS into_id
    FROM raid_events team_raid
    JOIN raid_events no_team_raid
      ON no_team_raid.guild_id IS NOT DISTINCT FROM team_raid.guild_id
     AND no_team_raid.raid_date = team_raid.raid_date
     AND no_team_raid.raid_team_id IS NULL
     AND NOT no_team_raid.is_bonus
    WHERE team_raid.raid_team_id = OLD.id
      AND NOT team_raid.is_bonus
  LOOP
    -- The raid itself, read before any row moves.
    SELECT EXISTS (
      SELECT 1 FROM raid_events re
      WHERE re.id IN (v_pair.from_id, v_pair.into_id)
        AND re.is_skipped IS NOT TRUE
        AND (EXISTS (SELECT 1 FROM attendance_records ar
                     WHERE ar.raid_event_id = re.id AND (ar.attended OR ar.was_benched))
             OR EXISTS (SELECT 1 FROM loot_history lh WHERE lh.raid_event_id = re.id))
    ) INTO v_held;

    UPDATE raid_events k
    SET is_skipped      = NOT v_held AND (COALESCE(k.is_skipped, false) OR COALESCE(t.is_skipped, false)),
        skip_reason     = CASE WHEN v_held THEN NULL ELSE COALESCE(k.skip_reason, t.skip_reason) END,
        notes           = CASE WHEN k.notes = t.notes THEN k.notes
                               ELSE NULLIF(concat_ws(E'\n', NULLIF(k.notes, ''), NULLIF(t.notes, '')), '') END,
        wcl_report_code = COALESCE(k.wcl_report_code, t.wcl_report_code),
        raid_tier_id    = COALESCE(k.raid_tier_id, t.raid_tier_id)
    FROM raid_events t
    WHERE k.id = v_pair.into_id AND t.id = v_pair.from_id;

    -- Attendance: a signup on either row counts, then the better row stays.
    UPDATE attendance_records ar
    SET signed_up = true
    FROM attendance_records other
    WHERE ar.raid_event_id IN (v_pair.from_id, v_pair.into_id)
      AND other.raid_event_id IN (v_pair.from_id, v_pair.into_id)
      AND other.raid_event_id <> ar.raid_event_id
      AND other.character_id = ar.character_id
      AND other.signed_up
      AND ar.signed_up IS NOT TRUE;

    DELETE FROM attendance_records
    WHERE id IN (
      SELECT ranked.id
      FROM (
        SELECT ar.id,
               row_number() OVER (
                 PARTITION BY ar.character_id
                 ORDER BY
                   CASE
                     WHEN ar.no_call_no_show THEN 1
                     WHEN ar.is_excused THEN 2
                     WHEN ar.points_override IS NOT NULL THEN 5
                     WHEN ar.was_benched OR (ar.attended AND ar.was_late IS NOT TRUE) THEN 4
                     WHEN ar.attended THEN 3
                     ELSE 0
                   END DESC,
                   (ar.raid_event_id = v_pair.into_id) DESC
               ) AS place
        FROM attendance_records ar
        WHERE ar.raid_event_id IN (v_pair.from_id, v_pair.into_id)
          AND ar.character_id IS NOT NULL
      ) ranked
      WHERE ranked.place > 1
    );

    UPDATE attendance_records SET raid_event_id = v_pair.into_id WHERE raid_event_id = v_pair.from_id;

    -- Loot: number a repeated award after the copies already on the night.
    UPDATE loot_history lh
    SET raid_event_id = v_pair.into_id,
        award_copy = lh.award_copy + COALESCE((
          SELECT max(kept.award_copy)
          FROM loot_history kept
          WHERE kept.raid_event_id = v_pair.into_id
            AND kept.guild_id = lh.guild_id
            AND kept.loot_item_id = lh.loot_item_id
            AND kept.character_id = lh.character_id
        ), 0)
    WHERE lh.raid_event_id = v_pair.from_id;

    -- Bad luck credit left on the emptied raid is a repeat and goes with it.
    UPDATE blp_credits bc
    SET raid_event_id = v_pair.into_id
    WHERE bc.raid_event_id = v_pair.from_id
      AND NOT EXISTS (
        SELECT 1 FROM blp_credits kept
        WHERE kept.raid_event_id = v_pair.into_id
          AND kept.character_id = bc.character_id
          AND kept.loot_item_id = bc.loot_item_id
      );

    DELETE FROM raid_events WHERE id = v_pair.from_id;
  END LOOP;

  RETURN OLD;
END;
$$;

COMMENT ON FUNCTION "public"."merge_deleted_team_raids"() IS 'Before a raid team is deleted, merges each of its scheduled raids into the guild''s raid with no team on the same date, if there is one, so setting raid_team_id to NULL cannot break raid_events_guild_date_team_key. SECURITY DEFINER with EXECUTE revoked from PUBLIC, anon and authenticated.';

REVOKE ALL ON FUNCTION "public"."merge_deleted_team_raids"() FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE TRIGGER "merge_deleted_team_raids" BEFORE DELETE ON "public"."raid_teams" FOR EACH ROW EXECUTE FUNCTION "public"."merge_deleted_team_raids"();

COMMENT ON TRIGGER "merge_deleted_team_raids" ON "public"."raid_teams" IS 'Merges raids that would share a date with no team. See public.merge_deleted_team_raids().';
