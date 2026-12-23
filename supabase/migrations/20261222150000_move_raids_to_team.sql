-- Moves raids to a raid team, and leaves a raid where it is when the team already has one that night.
--
-- Problem
-- -------
-- "Assign events" on the Raid Teams page moved raids with one bulk update of
-- raid_team_id. A team can hold only one scheduled raid per date
-- (raid_events_guild_date_team_key), so one shared date failed the whole move
-- with a duplicate key error.
--
-- It was easy to reach. A team with no raid days of its own follows the guild
-- schedule, and opening Attendance or Raid Tracking for it creates a blank raid
-- on every raid day of the period. After that, moving the guild's old raids to
-- the team failed every time, and nothing in the app deletes a raid.
--
-- Fix
-- ---
-- move_raids_to_team() moves the raids one by one. When the team already has a
-- scheduled raid on the date:
--   * a blank one (not skipped, no attendance, loot, bad luck credit, notes or
--     log link) is deleted and the moved raid takes its place;
--   * any other one stays, the raid that was to move stays too, and its date is
--     returned so the page can name it.
-- Two raids that both hold something are never merged here. A move is easy to
-- do by mistake and a merge cannot be undone. Bonus days can share a date, so
-- they always move.
--
-- Parameters
-- ----------
-- p_event_ids: only these raids, whichever team they are on. When it is NULL,
--   every raid of p_from_team_id, or every raid with no team if that is NULL.
-- p_days: only raids on these weekdays (0 = Sunday). NULL means every day.
-- Only raids of the target team's own guild are ever read or changed.
--
-- Returns {"moved": 6, "kept_dates": ["2026-12-08"]}.
--
-- Production safety
-- -----------------
-- No existing row changes when this deploys. A move is one statement, so an
-- error leaves everything as it was. The team's raid is locked before the blank
-- check, so a mark or award being saved on it at that moment is seen first.
--
-- Rollback
-- --------
--   DROP FUNCTION IF EXISTS "public"."move_raids_to_team"("uuid", "uuid", "uuid"[], integer[]);

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION "public"."move_raids_to_team"("p_team_id" "uuid", "p_from_team_id" "uuid" DEFAULT NULL, "p_event_ids" "uuid"[] DEFAULT NULL, "p_days" integer[] DEFAULT NULL) RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_raid record;
  v_taken_id uuid;
  v_moved integer := 0;
  v_kept_dates date[] := '{}';
BEGIN
  FOR v_raid IN
    SELECT re.id, re.guild_id, re.raid_date, re.is_bonus
    FROM raid_events re
    JOIN raid_teams rt ON rt.id = p_team_id AND rt.guild_id = re.guild_id
    WHERE re.raid_team_id IS DISTINCT FROM p_team_id
      AND CASE WHEN p_event_ids IS NULL THEN re.raid_team_id IS NOT DISTINCT FROM p_from_team_id
               ELSE re.id = ANY (p_event_ids) END
      AND (p_days IS NULL OR EXTRACT(dow FROM re.raid_date)::integer = ANY (p_days))
    ORDER BY re.raid_date, re.id
    FOR UPDATE OF re
  LOOP
    IF NOT v_raid.is_bonus THEN
      SELECT re.id INTO v_taken_id
      FROM raid_events re
      WHERE re.guild_id = v_raid.guild_id
        AND re.raid_team_id = p_team_id
        AND re.raid_date = v_raid.raid_date
        AND NOT re.is_bonus
      FOR UPDATE;

      IF FOUND THEN
        DELETE FROM raid_events re
        WHERE re.id = v_taken_id
          AND re.is_skipped IS NOT TRUE
          AND COALESCE(re.notes, '') = ''
          AND COALESCE(re.wcl_report_code, '') = ''
          AND NOT EXISTS (SELECT 1 FROM attendance_records ar WHERE ar.raid_event_id = re.id)
          AND NOT EXISTS (SELECT 1 FROM loot_history lh WHERE lh.raid_event_id = re.id)
          AND NOT EXISTS (SELECT 1 FROM blp_credits bc WHERE bc.raid_event_id = re.id);

        IF NOT FOUND THEN
          v_kept_dates := v_kept_dates || v_raid.raid_date;
          CONTINUE;
        END IF;
      END IF;
    END IF;

    UPDATE raid_events SET raid_team_id = p_team_id WHERE id = v_raid.id;
    v_moved := v_moved + 1;
  END LOOP;

  RETURN jsonb_build_object('moved', v_moved, 'kept_dates', to_jsonb(v_kept_dates));
END;
$$;

COMMENT ON FUNCTION "public"."move_raids_to_team"("uuid", "uuid", "uuid"[], integer[]) IS 'Moves raids to a raid team. A raid whose date the team already has a scheduled raid on takes the place of a blank one, and otherwise stays where it is with its date in kept_dates. Called only by POST /api/raid-teams/[id]/assign-events with the service role, after its officer check. EXECUTE is revoked from PUBLIC, anon and authenticated.';

REVOKE ALL ON FUNCTION "public"."move_raids_to_team"("uuid", "uuid", "uuid"[], integer[]) FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."move_raids_to_team"("uuid", "uuid", "uuid"[], integer[]) TO "service_role";
