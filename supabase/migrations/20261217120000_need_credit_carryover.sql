-- Bad luck credit that moves from a Discovery need to the items it stood for.
--
-- Problem
-- -------
-- Bad luck protection is a derived value: recompute_blp_for_item deletes the
-- counter of one item and rebuilds it from that item's own awards. A raider in
-- a Discovery tier earns credit on a need ("Trinket, healing"). When the guild
-- changes the tier to ranked items (20261217120100) the raider ranks items
-- instead, and no item has any award history yet, so the credit would be lost.
-- Writing it into blp_tracking by hand does not help, because the next
-- recompute of the item deletes it.
--
-- Fix
-- ---
-- A small table, blp_carryover, holds the credit a raider brings to one item.
-- recompute_blp_for_item adds it to the passes it counts from history. The
-- credit ends for a raider when that raider wins the item, and a bad luck
-- reset anchor set after the move hides it, the same way both already work for
-- credit counted from awards.
--
-- recompute_blp_for_guild also visits items that only have carried credit,
-- and reset_guild_season clears the table when it clears raids or loot, because
-- that history is what the credit came from.
--
-- Guards
-- ------
-- Row level security is on with no policy, and only the service role holds any
-- privilege on the table. The three functions keep their definer rights, pinned
-- search_path and grants.
--
-- Readers and writers checked
-- ---------------------------
-- Readers of times_passed (GET /api/blp, the dashboard, the addon exports) read
-- blp_tracking and change nothing. The only writer of blp_carryover is
-- switch_raid_tiers_to_items, in the next migration. delete_guild, a deleted
-- character and a deleted item remove their rows through the foreign keys.
--
-- Error contract
-- --------------
-- No new error. A times_passed below 1 fails with SQLSTATE 23514 and
-- blp_carryover_times_passed_check.
--
-- Production safety
-- -----------------
-- The table starts empty, and with no row in it each function returns exactly
-- what it returned before, so no guild's score changes when this deploys.
-- Every statement can run again. SET LOCAL lock_timeout gives up after 5
-- seconds instead of queueing.
--
-- Not changed
-- -----------
-- recompute_blp_for_event (it calls recompute_blp_for_item), blp_credits,
-- which stays a journal of real raid nights and gets no row for carried credit,
-- and every setting of guild_settings.
--
-- Deploy
-- ------
-- Migration-only PR together with 20261217120100, before the code that calls
-- the switch.
--
-- Rollback
-- --------
-- Revert the code first. Run the CREATE OR REPLACE FUNCTION statements for
-- recompute_blp_for_item and recompute_blp_for_guild from 20260721000001 and
-- for reset_guild_season from 20260721000002 again, then:
--
--   DROP TABLE IF EXISTS "public"."blp_carryover";

SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "public"."blp_carryover" (
    "guild_id" "uuid" NOT NULL,
    "character_id" "uuid" NOT NULL,
    "loot_item_id" "uuid" NOT NULL,
    "times_passed" integer NOT NULL,
    "carried_on" "date" DEFAULT CURRENT_DATE NOT NULL,
    CONSTRAINT "blp_carryover_pkey" PRIMARY KEY ("guild_id", "character_id", "loot_item_id"),
    CONSTRAINT "blp_carryover_times_passed_check" CHECK ("times_passed" >= 1),
    CONSTRAINT "blp_carryover_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "public"."guilds"("id") ON DELETE CASCADE,
    CONSTRAINT "blp_carryover_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE CASCADE,
    CONSTRAINT "blp_carryover_loot_item_id_fkey" FOREIGN KEY ("loot_item_id") REFERENCES "public"."loot_items"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_blp_carryover_loot_item_id" ON "public"."blp_carryover" USING "btree" ("loot_item_id");

CREATE INDEX IF NOT EXISTS "idx_blp_carryover_character_id" ON "public"."blp_carryover" USING "btree" ("character_id");

ALTER TABLE "public"."blp_carryover" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."blp_carryover" FROM PUBLIC, "anon", "authenticated";

GRANT ALL ON TABLE "public"."blp_carryover" TO "service_role";

COMMENT ON TABLE "public"."blp_carryover" IS 'Bad luck credit a raider brought to an item from a Discovery need when the guild changed the raid to ranked items. Added to the passes recompute_blp_for_item counts from history, until the raider wins the item. Written by switch_raid_tiers_to_items, server only.';

COMMENT ON COLUMN "public"."blp_carryover"."carried_on" IS 'The day the credit moved. A guild_settings.blp_reset_at after this day hides the credit.';

CREATE OR REPLACE FUNCTION "public"."recompute_blp_for_item"(
  "p_guild_id" "uuid",
  "p_loot_item_id" "uuid"
) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_enabled boolean;
  v_includes_benched boolean;
  v_reset_at date;
  v_expansion_id uuid;
  v_rows integer;
BEGIN
  -- Read the guild's BLP settings. When BLP is disabled, leave existing rows
  -- untouched (the read path returns 0 regardless) and bail.
  SELECT blp_enabled, COALESCE(blp_includes_benched, false), blp_reset_at
    INTO v_enabled, v_includes_benched, v_reset_at
  FROM guild_settings
  WHERE guild_id = p_guild_id;

  IF v_enabled IS NOT TRUE THEN
    RETURN 0;
  END IF;

  -- expansion_id for the rebuilt rows (nullable, best-effort, matches the
  -- incremental functions).
  SELECT rt.expansion_id INTO v_expansion_id
  FROM loot_items li
  JOIN raid_tiers rt ON rt.id = li.raid_tier_id
  WHERE li.id = p_loot_item_id
  LIMIT 1;

  -- Clear prior derived state for this (guild, item); rebuilt below from history.
  DELETE FROM blp_credits  WHERE guild_id = p_guild_id AND loot_item_id = p_loot_item_id;
  DELETE FROM blp_tracking WHERE guild_id = p_guild_id AND loot_item_id = p_loot_item_id;

  -- Rebuild journal + counter in one statement. No deletes here (done above), so
  -- there is no same-statement delete/insert hazard on the unique constraints.
  WITH contenders AS (
    SELECT DISTINCT ls.character_id
    FROM loot_submission_items lsi
    JOIN loot_submissions ls ON ls.id = lsi.submission_id
    WHERE lsi.loot_item_id = p_loot_item_id
      AND lsi.removed_at IS NULL
      AND ls.guild_id = p_guild_id
      AND ls.status = 'approved'
      AND ls.character_id IS NOT NULL
  ),
  -- Raid events where this item was awarded to someone (one row per event).
  -- Events before the guild's BLP reset anchor are invisible to the whole
  -- computation — that is what makes the reset stick across recomputes.
  award_events AS (
    SELECT lh.raid_event_id, re.raid_date
    FROM loot_history lh
    JOIN raid_events re ON re.id = lh.raid_event_id
    WHERE lh.guild_id = p_guild_id
      AND lh.loot_item_id = p_loot_item_id
      AND lh.raid_event_id IS NOT NULL
      AND (v_reset_at IS NULL OR re.raid_date >= v_reset_at)
    GROUP BY lh.raid_event_id, re.raid_date
  ),
  -- Who won the item at each event (an item can drop more than once a night).
  winners AS (
    SELECT DISTINCT lh.raid_event_id, lh.character_id
    FROM loot_history lh
    WHERE lh.guild_id = p_guild_id
      AND lh.loot_item_id = p_loot_item_id
      AND lh.raid_event_id IS NOT NULL
      AND lh.character_id IS NOT NULL
  ),
  -- Each contender's most recent win date for this item (NULL = never won).
  last_win AS (
    SELECT w.character_id, MAX(ae.raid_date) AS last_win_date
    FROM winners w
    JOIN award_events ae ON ae.raid_event_id = w.raid_event_id
    JOIN contenders c ON c.character_id = w.character_id
    GROUP BY w.character_id
  ),
  -- Qualifying pass-events: contender was eligible at the event, did not win the
  -- item there, and the event falls after their most recent win of it.
  passes AS (
    SELECT c.character_id, ae.raid_event_id
    FROM contenders c
    CROSS JOIN award_events ae
    JOIN attendance_records ar
      ON ar.raid_event_id = ae.raid_event_id
     AND ar.character_id = c.character_id
     AND (ar.attended = true OR (v_includes_benched AND ar.was_benched = true))
    LEFT JOIN winners w
      ON w.raid_event_id = ae.raid_event_id
     AND w.character_id = c.character_id
    LEFT JOIN last_win lw
      ON lw.character_id = c.character_id
    WHERE w.character_id IS NULL
      AND (lw.last_win_date IS NULL OR ae.raid_date > lw.last_win_date)
  ),
  counts AS (
    SELECT character_id, count(*)::int AS times_passed
    FROM passes
    GROUP BY character_id
  ),
  -- Credit brought over from a Discovery need. Not limited to contenders: a
  -- raider makes the new list after the move, and the credit has to be there
  -- when they do. It ends with the raider's first win of the item.
  carried AS (
    SELECT co.character_id, co.times_passed
    FROM blp_carryover co
    WHERE co.guild_id = p_guild_id
      AND co.loot_item_id = p_loot_item_id
      AND (v_reset_at IS NULL OR co.carried_on >= v_reset_at)
      AND NOT EXISTS (
        SELECT 1
        FROM loot_history lh
        WHERE lh.guild_id = p_guild_id
          AND lh.loot_item_id = p_loot_item_id
          AND lh.character_id = co.character_id
      )
  ),
  totals AS (
    SELECT both_sources.character_id, sum(both_sources.times_passed)::int AS times_passed
    FROM (
      SELECT character_id, times_passed FROM counts
      UNION ALL
      SELECT character_id, times_passed FROM carried
    ) both_sources
    GROUP BY both_sources.character_id
  ),
  ins_credits AS (
    INSERT INTO blp_credits (guild_id, character_id, loot_item_id, raid_event_id, expansion_id)
    SELECT p_guild_id, character_id, p_loot_item_id, raid_event_id, v_expansion_id
    FROM passes
    RETURNING 1
  )
  INSERT INTO blp_tracking (guild_id, character_id, loot_item_id, times_passed, expansion_id, last_updated_at)
  SELECT p_guild_id, character_id, p_loot_item_id, times_passed, v_expansion_id, NOW()
  FROM totals;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$$;

REVOKE ALL ON FUNCTION "public"."recompute_blp_for_item"("p_guild_id" "uuid", "p_loot_item_id" "uuid") FROM PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."recompute_blp_for_item"("p_guild_id" "uuid", "p_loot_item_id" "uuid") TO "service_role";

CREATE OR REPLACE FUNCTION "public"."recompute_blp_for_guild"(
  "p_guild_id" "uuid"
) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_item uuid;
  v_items integer := 0;
BEGIN
  -- An item with only carried credit has no award yet, so it is not in
  -- loot_history. UNION removes duplicates.
  FOR v_item IN
    SELECT loot_item_id
    FROM loot_history
    WHERE guild_id = p_guild_id
      AND loot_item_id IS NOT NULL
    UNION
    SELECT loot_item_id
    FROM blp_carryover
    WHERE guild_id = p_guild_id
  LOOP
    PERFORM recompute_blp_for_item(p_guild_id, v_item);
    v_items := v_items + 1;
  END LOOP;

  RETURN v_items;
END;
$$;

REVOKE ALL ON FUNCTION "public"."recompute_blp_for_guild"("p_guild_id" "uuid") FROM PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."recompute_blp_for_guild"("p_guild_id" "uuid") TO "service_role";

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

DO $$
DECLARE
  v_function text;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.blp_carryover'::regclass) THEN
    RAISE EXCEPTION 'row level security is off on blp_carryover';
  END IF;

  IF has_table_privilege('anon', 'public.blp_carryover', 'SELECT, INSERT, UPDATE, DELETE')
     OR has_table_privilege('authenticated', 'public.blp_carryover', 'SELECT, INSERT, UPDATE, DELETE') THEN
    RAISE EXCEPTION 'blp_carryover is open to browser sessions';
  END IF;

  FOREACH v_function IN ARRAY ARRAY[
    'public.recompute_blp_for_item(uuid, uuid)',
    'public.recompute_blp_for_guild(uuid)',
    'public.reset_guild_season(uuid, boolean, boolean, boolean)'
  ] LOOP
    IF has_function_privilege('anon', v_function, 'EXECUTE')
       OR has_function_privilege('authenticated', v_function, 'EXECUTE') THEN
      RAISE EXCEPTION '% can be called from a browser session', v_function;
    END IF;
  END LOOP;
END
$$;
