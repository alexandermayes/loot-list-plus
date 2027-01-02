-- Let raiders bank a week off by raiding (GH #164).
--
-- Problem
-- -------
-- Guilds that reward steady attendance want to give something back for it: make
-- every raid for a number of weeks, and a week off later costs nothing. Officers
-- count those weeks by hand today.
--
-- Fix
-- ---
-- vacation_weeks holds the weeks raiders take off, one row per raider and week.
-- A raid they miss in one counts as made (domain/scoring/attendance.ts), while
-- attendance_records keeps what really happened. What a raider has banked is not
-- saved: it is worked out from their attendance (domain/scoring/vacation.ts), so
-- it stays right when an officer corrects an old raid.
--
-- guild_settings gets the rules: whether the guild uses them, how many weeks in a
-- row bank one, and the most a raider can have banked.
--
-- reset_guild_season deletes the rows along with the raids. It is the function from
-- 20261217120000 with that one statement added.
--
-- Readers: Attendance, the Master Sheet, Overview, GET /api/bot/score, the addon
-- routes, /api/admin/diagnose and /api/attendance/vacations. Writers: the last of
-- those (manage_attendance), and PUT /api/guild-settings (manage_settings) for the
-- rules, both through the service role.
--
-- Access
-- ------
-- Guild members read their own guild's rows, as they do attendance, because the
-- pages score it in the browser. Nobody writes from the browser: authenticated
-- has SELECT and nothing else, and anon has nothing.
--
-- Production safety
-- -----------------
-- A new, empty table, and three columns with constant defaults: a metadata change
-- with no table rewrite. The checks on those columns do scan guild_settings, which
-- has one row per guild. SET LOCAL lock_timeout gives up after 5 seconds instead
-- of queueing. Every statement is re-runnable. Vacation weeks are off for every
-- guild, so no score changes until an officer turns them on. Apply this file before
-- the code goes live: GET /api/bot/score, the addon routes and /api/admin/diagnose
-- select vacation_weeks_enabled by name and fail without it.
--
-- Rollback
-- --------
-- Deploy an app version that does not use them first. Then run the CREATE OR REPLACE
-- for reset_guild_season from 20261217120000 again, and:
--
--   DROP TABLE IF EXISTS "public"."vacation_weeks";
--   ALTER TABLE "public"."guild_settings"
--     DROP COLUMN IF EXISTS "vacation_weeks_enabled",
--     DROP COLUMN IF EXISTS "vacation_weeks_required",
--     DROP COLUMN IF EXISTS "vacation_weeks_max_banked";

SET LOCAL lock_timeout = '5s';

ALTER TABLE "public"."guild_settings"
    ADD COLUMN IF NOT EXISTS "vacation_weeks_enabled" boolean DEFAULT false NOT NULL,
    ADD COLUMN IF NOT EXISTS "vacation_weeks_required" smallint DEFAULT 8 NOT NULL
        CONSTRAINT "guild_settings_vacation_weeks_required_check" CHECK ("vacation_weeks_required" BETWEEN 1 AND 26),
    ADD COLUMN IF NOT EXISTS "vacation_weeks_max_banked" smallint DEFAULT 1 NOT NULL
        CONSTRAINT "guild_settings_vacation_weeks_max_banked_check" CHECK ("vacation_weeks_max_banked" BETWEEN 1 AND 4);

COMMENT ON COLUMN "public"."guild_settings"."vacation_weeks_enabled" IS 'Raiders can bank a week off by raiding. False ignores the rows in vacation_weeks.';
COMMENT ON COLUMN "public"."guild_settings"."vacation_weeks_required" IS 'How many weeks in a row a raider has to make every raid to bank one week off.';
COMMENT ON COLUMN "public"."guild_settings"."vacation_weeks_max_banked" IS 'The most weeks off a raider can have banked at a time.';

CREATE TABLE IF NOT EXISTS "public"."vacation_weeks" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "guild_id" uuid NOT NULL,
    "character_id" uuid NOT NULL,
    "week_start" date NOT NULL,
    "created_by" uuid,
    "created_at" timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT "vacation_weeks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "vacation_weeks_guild_character_week_key" UNIQUE ("guild_id", "character_id", "week_start"),
    CONSTRAINT "vacation_weeks_guild_id_fkey" FOREIGN KEY ("guild_id")
        REFERENCES "public"."guilds"("id") ON DELETE CASCADE,
    CONSTRAINT "vacation_weeks_character_id_fkey" FOREIGN KEY ("character_id")
        REFERENCES "public"."characters"("id") ON DELETE CASCADE,
    CONSTRAINT "vacation_weeks_created_by_fkey" FOREIGN KEY ("created_by")
        REFERENCES "auth"."users"("id") ON DELETE SET NULL
);

-- The unique key covers reads by guild. This one covers deleting a character.
CREATE INDEX IF NOT EXISTS "idx_vacation_weeks_character_id" ON "public"."vacation_weeks" ("character_id");

ALTER TABLE "public"."vacation_weeks" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Guild members can view vacation weeks" ON "public"."vacation_weeks";

CREATE POLICY "Guild members can view vacation weeks" ON "public"."vacation_weeks" FOR SELECT USING (
    "guild_id" IN (SELECT "public"."get_current_user_guild_ids"())
    OR EXISTS (SELECT 1 FROM "public"."guilds" "g" WHERE "g"."id" = "vacation_weeks"."guild_id" AND "g"."created_by" = (SELECT "auth"."uid"()))
);

REVOKE ALL ON TABLE "public"."vacation_weeks" FROM PUBLIC, "anon", "authenticated";

GRANT SELECT ON TABLE "public"."vacation_weeks" TO "authenticated";
GRANT ALL ON TABLE "public"."vacation_weeks" TO "service_role";

COMMENT ON TABLE "public"."vacation_weeks" IS 'The weeks raiders take off (GH #164). A raid missed in the seven days from week_start counts as made.';

CREATE OR REPLACE FUNCTION "public"."reset_guild_season"(
  "p_guild_id" "uuid",
  "p_clear_raids" boolean DEFAULT false,
  "p_clear_loot" boolean DEFAULT false,
  "p_clear_donations" boolean DEFAULT false
) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_raid_events integer := 0;
  v_attendance integer := 0;
  v_loot integer := 0;
  v_donations integer := 0;
BEGIN
  IF p_guild_id IS NULL THEN
    RAISE EXCEPTION 'p_guild_id is required';
  END IF;

  -- Loot awards first. The flags are independent — loot_history.raid_event_id
  -- is ON DELETE SET NULL, so clearing raids alone leaves the awards in place
  -- but orphaned from the night they dropped (and invisible to BLP, which only
  -- counts awards that still have a raid event).
  IF p_clear_loot THEN
    DELETE FROM loot_history WHERE guild_id = p_guild_id;
    GET DIAGNOSTICS v_loot = ROW_COUNT;
  END IF;

  IF p_clear_raids THEN
    DELETE FROM attendance_records
    WHERE raid_event_id IN (SELECT id FROM raid_events WHERE guild_id = p_guild_id);
    GET DIAGNOSTICS v_attendance = ROW_COUNT;

    DELETE FROM raid_events WHERE guild_id = p_guild_id;
    GET DIAGNOSTICS v_raid_events = ROW_COUNT;

    -- They were banked with the raids just removed. Left here, every raider who
    -- took one would start the new season owing it.
    DELETE FROM vacation_weeks WHERE guild_id = p_guild_id;
  END IF;

  IF p_clear_donations THEN
    DELETE FROM donation_records WHERE guild_id = p_guild_id;
    GET DIAGNOSTICS v_donations = ROW_COUNT;
  END IF;

  -- Carried credit was earned on the awards and raid nights just removed.
  IF p_clear_loot OR p_clear_raids THEN
    DELETE FROM blp_carryover WHERE guild_id = p_guild_id;
  END IF;

  -- BLP is derived from loot + attendance history, so it has to be rebuilt from
  -- whatever survived. With loot history gone this empties it entirely; with
  -- only attendance gone it drops the passes that attendance was proving.
  DELETE FROM blp_credits  WHERE guild_id = p_guild_id;
  DELETE FROM blp_tracking WHERE guild_id = p_guild_id;
  PERFORM recompute_blp_for_guild(p_guild_id);

  RETURN jsonb_build_object(
    'raid_events_deleted', v_raid_events,
    'attendance_records_deleted', v_attendance,
    'loot_awards_deleted', v_loot,
    'donation_records_deleted', v_donations
  );
END;
$$;

REVOKE ALL ON FUNCTION "public"."reset_guild_season"("uuid", boolean, boolean, boolean) FROM PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."reset_guild_season"("uuid", boolean, boolean, boolean) TO "service_role";
