-- Change Forever raids from Discovery needs to ranked items, in one step.
--
-- Problem
-- -------
-- A raid tier can leave Discovery only while nobody has ranked or won a need on
-- it (D-03). Every Forever guild that uses its lists is past that point, so no
-- guild can move to ranked items now that the raid drops are known, and
-- raiders ask to rank their own best in slot items. Changing list_mode alone
-- would also break the lists: they would still hold need rows the item editor
-- never shows, at ranks the raider needs for items.
--
-- Fix
-- ---
-- switch_raid_tiers_to_items(guild, tiers, user, note) does the whole change in
-- one transaction, for the tiers of one phase group:
--
--   1. locks the tiers and checks that they belong to the guild's Forever
--      expansion and that every raid the guild runs has items to rank
--   2. writes one audit_logs row per list with its status and its needs, so a
--      cleared list can be read back
--   3. releases the award slot locks that sit on a need
--   4. deletes the approved copies (snapshots) of those lists, because a revert
--      would put the needs back
--   5. deletes the need rows of the lists and returns the lists to draft, with
--      the note the raider sees
--   6. moves bad luck credit from each need to the items of the same slot and
--      armour type in the same raid (blp_carryover, 20261217120000)
--   7. sets list_mode to known and writes one audit_logs row per tier
--
-- Needs, need awards and the credit on the needs stay in place.
--
-- Why the slot decides the credit, and not the stat: Forever items have no stat
-- data. The raider chose the stat when they picked the need, and they choose
-- the item now, so slot and armour are enough. Credit that fits two needs (a
-- one-hand weapon fits main hand and off hand) takes the larger one.
--
-- Guards on existing tables
-- -------------------------
-- enforce_raid_tier_list_mode_rules: a ranked need still blocks leaving
-- Discovery for every role, so the function has to clear the lists first. A
-- need award now blocks only anon and authenticated sessions. The service role
-- may leave Discovery with awards on the tier.
--
-- enforce_need_ranking_discovery_only (new), BEFORE INSERT OR UPDATE on
-- loot_submission_items: a need can be ranked only while its tier is in
-- Discovery, for every role. Without it, a browser tab that was open before the
-- change would save the old needs into the new item list. It locks the tier row
-- FOR SHARE, so a save and the switch wait for each other. Item rows stop at
-- one primary key lookup. Rows that are being removed are not checked.
--
-- loot_list_slot_locks_release_reason_check gains list_mode_changed.
--
-- Readers and writers checked
-- ---------------------------
-- Writers of loot_submission_items: save_submission_items (the raider's save),
-- the revert route (its snapshots are deleted here) and the remove-item route
-- (a removed need row is deleted here, so it cannot be restored). Writers of
-- list_mode: PATCH /api/raid-tiers, need-row-seeder (known to discovery only)
-- and officers with a direct statement. No reader depends on release_reason.
--
-- Error contract
-- --------------
-- switch_raid_tiers_to_items raises SQLSTATE 23514 with 'raid tier has no items
-- to rank' and the tier id in DETAIL, SQLSTATE P0002 with 'raid tiers not found
-- for this guild', and SQLSTATE 22023 for missing arguments. Nothing is
-- written when it raises. A deadlock (40P01) or lock timeout (55P03) with a
-- raider who is saving rolls everything back, and the officer can try again.
-- Ranking a need on a tier that is not in Discovery raises SQLSTATE 23514. The
-- loot list page shows that message to the raider as it is, so it is written
-- for them.
--
-- Production safety
-- -----------------
-- No row changes when this deploys. The new check constraint is added NOT VALID
-- and then validated on a small table. Every statement can run again. SET LOCAL
-- lock_timeout gives up after 5 seconds instead of queueing.
--
-- Not changed
-- -----------
-- D-17 (Discovery only for Forever), D-12, D-24, D-26 and D-27, the tier delete
-- lock, save_submission_items, loot_history and the Loot Score engine.
--
-- Deploy
-- ------
-- Migration-only PR together with 20261217120000, before the code. The code
-- that is live today keeps its own stricter check, so nothing changes for a
-- guild until the code PR merges.
--
-- Rollback
-- --------
-- Revert the code first. Then run the CREATE OR REPLACE FUNCTION statement for
-- enforce_raid_tier_list_mode_rules from 20261020120000 again, and:
--
--   DROP FUNCTION IF EXISTS "public"."switch_raid_tiers_to_items"("uuid", "uuid"[], "uuid", "text");
--   DROP TRIGGER IF EXISTS "enforce_need_ranking_discovery_only" ON "public"."loot_submission_items";
--   DROP FUNCTION IF EXISTS "public"."enforce_need_ranking_discovery_only"();
--
-- The wider release_reason check can stay. A guild that already switched keeps
-- its item lists. Its old needs are in audit_logs.

SET LOCAL lock_timeout = '5s';

ALTER TABLE "public"."loot_list_slot_locks" DROP CONSTRAINT IF EXISTS "loot_list_slot_locks_release_reason_check";

ALTER TABLE "public"."loot_list_slot_locks" ADD CONSTRAINT "loot_list_slot_locks_release_reason_check" CHECK (("release_reason" IN ('removed_by_officer', 'award_reassigned', 'list_mode_changed'))) NOT VALID;

ALTER TABLE "public"."loot_list_slot_locks" VALIDATE CONSTRAINT "loot_list_slot_locks_release_reason_check";

CREATE OR REPLACE FUNCTION "public"."enforce_raid_tier_list_mode_rules"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_expansion_name text;
BEGIN
  IF NEW.list_mode = 'discovery' THEN
    -- D-17: Discovery runs only on tiers of the Forever expansion.
    SELECT e.name INTO v_expansion_name
    FROM public.expansions e
    WHERE e.id = NEW.expansion_id;

    IF v_expansion_name IS DISTINCT FROM 'Forever' THEN
      RAISE EXCEPTION USING
        MESSAGE = 'raid_tiers.list_mode discovery is only allowed for Forever raid tiers',
        ERRCODE = 'check_violation',
        DETAIL = format('raid_tier_id %s, expansion_id %s', NEW.id, NEW.expansion_id);
    END IF;

    RETURN NEW;
  END IF;

  -- D-03: the tier is leaving Discovery. A ranked need (removed or not) blocks
  -- every role, so no list is left holding needs the item editor never shows.
  -- An awarded need blocks browser sessions only: switch_raid_tiers_to_items
  -- keeps the award and moves the credit it caused.
  IF EXISTS (
    SELECT 1
    FROM public.loot_submission_items lsi
    JOIN public.loot_items li ON li.id = lsi.loot_item_id
    WHERE li.raid_tier_id = NEW.id AND li.kind = 'need'
  ) OR (
    coalesce(current_setting('role', true), '') IN ('anon', 'authenticated')
    AND EXISTS (
      SELECT 1
      FROM public.loot_history lh
      JOIN public.loot_items li ON li.id = lh.loot_item_id
      WHERE li.raid_tier_id = NEW.id AND li.kind = 'need'
    )
  ) THEN
    RAISE EXCEPTION USING
      MESSAGE = 'raid_tiers.list_mode cannot leave discovery while needs on the tier are ranked or awarded',
      ERRCODE = 'check_violation',
      DETAIL = format('raid_tier_id %s', NEW.id);
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION "public"."enforce_raid_tier_list_mode_rules"() IS 'D-17 and D-03. Called by two WHEN gated triggers on raid_tiers: a tier in discovery must belong to an expansion named exactly Forever, and a tier cannot leave discovery while a loot submission item (removed or not) points at one of its need rows. A loot history row on a need blocks anon and authenticated sessions only, because switch_raid_tiers_to_items handles it. Lifting D-17 means replacing this function and editing canSwitchToDiscovery together. SECURITY DEFINER with EXECUTE revoked from PUBLIC, anon and authenticated.';

REVOKE ALL ON FUNCTION "public"."enforce_raid_tier_list_mode_rules"() FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION "public"."enforce_need_ranking_discovery_only"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_tier uuid;
  v_mode text;
BEGIN
  SELECT li.raid_tier_id INTO v_tier
  FROM public.loot_items li
  WHERE li.id = NEW.loot_item_id AND li.kind = 'need';

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- FOR SHARE waits for a switch that is running and then reads its result.
  SELECT rt.list_mode INTO v_mode
  FROM public.raid_tiers rt
  WHERE rt.id = v_tier
  FOR SHARE;

  IF v_mode IS DISTINCT FROM 'discovery' THEN
    -- DRAFT copy: the loot list page shows this message to the raider.
    RAISE EXCEPTION USING
      MESSAGE = 'Your guild now ranks items for this raid. Refresh the page to make your new list.',
      ERRCODE = 'check_violation',
      DETAIL = format('raid_tier_id %s, loot_item_id %s', v_tier, NEW.loot_item_id);
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION "public"."enforce_need_ranking_discovery_only"() IS 'A need row can be ranked only while its raid tier is in Discovery, for every role including service_role. Keeps a browser tab that was open before switch_raid_tiers_to_items from saving old needs into an item list. SECURITY DEFINER with EXECUTE revoked from PUBLIC, anon and authenticated.';

REVOKE ALL ON FUNCTION "public"."enforce_need_ranking_discovery_only"() FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE TRIGGER "enforce_need_ranking_discovery_only" BEFORE INSERT OR UPDATE OF "loot_item_id", "removed_at" ON "public"."loot_submission_items" FOR EACH ROW WHEN (NEW.removed_at IS NULL) EXECUTE FUNCTION "public"."enforce_need_ranking_discovery_only"();

COMMENT ON TRIGGER "enforce_need_ranking_discovery_only" ON "public"."loot_submission_items" IS 'Needs are ranked only in Discovery tiers. Runs only for live rows. See public.enforce_need_ranking_discovery_only().';

CREATE OR REPLACE FUNCTION "public"."switch_raid_tiers_to_items"(
  "p_guild_id" "uuid",
  "p_tier_ids" "uuid"[],
  "p_user_id" "uuid",
  "p_note" "text" DEFAULT NULL
) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_found integer;
  v_tiers uuid[];
  v_empty uuid;
  v_lists uuid[];
  v_item uuid;
  v_carried integer := 0;
BEGIN
  IF p_guild_id IS NULL OR p_user_id IS NULL OR coalesce(cardinality(p_tier_ids), 0) = 0 THEN
    RAISE EXCEPTION USING
      MESSAGE = 'guild, user and raid tiers are required',
      ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Locked in id order, so two officers who switch at once wait for each other.
  PERFORM 1 FROM raid_tiers WHERE id = ANY (p_tier_ids) ORDER BY id FOR UPDATE;

  SELECT count(*), coalesce(array_agg(rt.id ORDER BY rt.id) FILTER (WHERE rt.list_mode = 'discovery'), '{}')
    INTO v_found, v_tiers
  FROM raid_tiers rt
  JOIN expansions e ON e.id = rt.expansion_id
  WHERE rt.id = ANY (p_tier_ids)
    AND e.guild_id = p_guild_id
    AND e.name = 'Forever';

  IF v_found <> (SELECT count(DISTINCT t) FROM unnest(p_tier_ids) AS t) THEN
    RAISE EXCEPTION USING
      MESSAGE = 'raid tiers not found for this guild',
      ERRCODE = 'no_data_found';
  END IF;

  -- The second of two officers finds nothing left to do.
  IF cardinality(v_tiers) = 0 THEN
    RETURN jsonb_build_object('tier_ids', '[]'::jsonb, 'lists_reset', 0, 'credits_carried', 0);
  END IF;

  -- A raid the guild turned off may be empty, because nobody ranks on it.
  SELECT rt.id INTO v_empty
  FROM raid_tiers rt
  WHERE rt.id = ANY (v_tiers)
    AND rt.is_guild_active IS TRUE
    AND NOT EXISTS (
      SELECT 1 FROM loot_items li
      WHERE li.raid_tier_id = rt.id AND li.kind = 'item' AND li.is_available IS TRUE
    )
  ORDER BY rt.id
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION USING
      MESSAGE = 'raid tier has no items to rank',
      ERRCODE = 'check_violation',
      DETAIL = format('raid_tier_id %s', v_empty);
  END IF;

  SELECT coalesce(array_agg(DISTINCT lsi.submission_id), '{}') INTO v_lists
  FROM loot_submission_items lsi
  JOIN loot_items li ON li.id = lsi.loot_item_id
  JOIN loot_submissions ls ON ls.id = lsi.submission_id
  WHERE li.raid_tier_id = ANY (v_tiers)
    AND li.kind = 'need'
    AND ls.guild_id = p_guild_id;

  PERFORM 1 FROM loot_submissions WHERE id = ANY (v_lists) ORDER BY id FOR UPDATE;

  INSERT INTO audit_logs (guild_id, table_name, record_id, action, user_id, old_data, new_data, changed_fields)
  SELECT
    p_guild_id, 'loot_submissions', ls.id, 'UPDATE', p_user_id,
    jsonb_build_object(
      'status', ls.status,
      'character_id', ls.character_id,
      'submitted_at', ls.submitted_at,
      'needs', (
        SELECT jsonb_agg(
          jsonb_build_object(
            'loot_item_id', lsi.loot_item_id,
            'name', li.name,
            'rank', lsi.rank,
            'slot', lsi.slot,
            'removed', lsi.removed_at IS NOT NULL
          ) ORDER BY lsi.rank DESC, lsi.slot
        )
        FROM loot_submission_items lsi
        JOIN loot_items li ON li.id = lsi.loot_item_id
        WHERE lsi.submission_id = ls.id AND li.kind = 'need' AND li.raid_tier_id = ANY (v_tiers)
      )
    ),
    jsonb_build_object('status', 'draft', 'character_id', ls.character_id, 'reason', 'list_mode_changed'),
    ARRAY['status', 'needs']
  FROM loot_submissions ls
  WHERE ls.id = ANY (v_lists);

  UPDATE loot_list_slot_locks l
  SET released_at = now(), released_by = p_user_id, release_reason = 'list_mode_changed'
  FROM loot_items li
  WHERE li.id = l.loot_item_id
    AND li.kind = 'need'
    AND li.raid_tier_id = ANY (v_tiers)
    AND l.guild_id = p_guild_id
    AND l.released_at IS NULL;

  DELETE FROM loot_submission_snapshots WHERE submission_id = ANY (v_lists);

  DELETE FROM loot_submission_items lsi
  USING loot_items li
  WHERE li.id = lsi.loot_item_id
    AND li.kind = 'need'
    AND li.raid_tier_id = ANY (v_tiers);

  -- The raider starts over, so nothing is left to compare, revert or remind.
  UPDATE loot_submissions
  SET status = 'draft',
      submitted_at = NULL,
      reviewed_at = NULL,
      reviewed_by = NULL,
      review_notes = p_note,
      change_rejected_at = NULL,
      resubmission_count = 0,
      resubmit_reminded_at = NULL,
      resubmit_reminder_count = 0,
      updated_at = now()
  WHERE id = ANY (v_lists);

  INSERT INTO blp_carryover (guild_id, character_id, loot_item_id, times_passed, carried_on)
  SELECT p_guild_id, bt.character_id, i.id, max(bt.times_passed), CURRENT_DATE
  FROM blp_tracking bt
  JOIN loot_items n ON n.id = bt.loot_item_id
  JOIN loot_items i ON i.raid_tier_id = n.raid_tier_id AND i.kind = 'item'
  WHERE bt.guild_id = p_guild_id
    AND bt.times_passed > 0
    AND n.kind = 'need'
    AND n.raid_tier_id = ANY (v_tiers)
    AND CASE split_part(n.need_key, '.', 1)
      WHEN 'two-hand-weapon' THEN i.item_slot = 'Two-Hand'
      WHEN 'main-hand-weapon' THEN i.item_slot IN ('Main Hand', 'One-Hand')
      WHEN 'off-hand-weapon' THEN i.item_slot IN ('Off Hand', 'One-Hand') AND i.weapon_type IS DISTINCT FROM 'Shield'
      WHEN 'ranged-weapon' THEN i.item_slot IN ('Ranged', 'Thrown')
      WHEN 'shield' THEN i.item_slot = 'Shield' OR (i.item_slot = 'Off Hand' AND i.weapon_type = 'Shield')
      WHEN 'relic' THEN i.item_slot IN ('Relic', 'Idol', 'Libram', 'Totem')
      -- The other needs carry the item's own slot name. An armour need also
      -- has an armour type. A tier token has neither, so its name decides.
      ELSE (i.item_slot = n.item_slot AND (n.armor_type IS NULL OR i.armor_type = n.armor_type))
        OR (
          i.item_slot = 'Token'
          AND n.armor_type IS NOT NULL
          AND n.item_slot = CASE substring(i.name FROM '^Corrupted (\w+) of the ')
            WHEN 'Helm' THEN 'Head'
            WHEN 'Pauldrons' THEN 'Shoulder'
            WHEN 'Chestguard' THEN 'Chest'
            WHEN 'Bracers' THEN 'Wrist'
            WHEN 'Gloves' THEN 'Hands'
            WHEN 'Belt' THEN 'Waist'
            WHEN 'Leggings' THEN 'Legs'
            WHEN 'Boots' THEN 'Feet'
          END
        )
    END
  GROUP BY bt.character_id, i.id
  ON CONFLICT (guild_id, character_id, loot_item_id)
    DO UPDATE SET times_passed = EXCLUDED.times_passed, carried_on = EXCLUDED.carried_on;

  GET DIAGNOSTICS v_carried = ROW_COUNT;

  -- One path writes the counters, so the score is right before the first drop.
  FOR v_item IN
    SELECT DISTINCT co.loot_item_id
    FROM blp_carryover co
    JOIN loot_items li ON li.id = co.loot_item_id
    WHERE co.guild_id = p_guild_id AND li.raid_tier_id = ANY (v_tiers)
  LOOP
    PERFORM recompute_blp_for_item(p_guild_id, v_item);
  END LOOP;

  UPDATE raid_tiers SET list_mode = 'known' WHERE id = ANY (v_tiers);

  INSERT INTO audit_logs (guild_id, table_name, record_id, action, user_id, old_data, new_data, changed_fields)
  SELECT
    p_guild_id, 'raid_tiers', t, 'UPDATE', p_user_id,
    jsonb_build_object('list_mode', 'discovery'),
    jsonb_build_object('list_mode', 'known'),
    ARRAY['list_mode']
  FROM unnest(v_tiers) AS t;

  RETURN jsonb_build_object(
    'tier_ids', to_jsonb(v_tiers),
    'lists_reset', cardinality(v_lists),
    'credits_carried', v_carried
  );
END;
$$;

COMMENT ON FUNCTION "public"."switch_raid_tiers_to_items"("p_guild_id" "uuid", "p_tier_ids" "uuid"[], "p_user_id" "uuid", "p_note" "text") IS 'Moves the Discovery tiers among p_tier_ids of the guild''s Forever expansion to ranked items in one transaction: saves each list''s needs to audit_logs, clears them, returns the lists to draft with p_note, releases award slot locks on needs, carries bad luck credit to items of the same slot and armour type, and sets list_mode to known. The caller checks manage_settings. Service role only.';

REVOKE ALL ON FUNCTION "public"."switch_raid_tiers_to_items"("p_guild_id" "uuid", "p_tier_ids" "uuid"[], "p_user_id" "uuid", "p_note" "text") FROM PUBLIC, "anon", "authenticated";

GRANT EXECUTE ON FUNCTION "public"."switch_raid_tiers_to_items"("p_guild_id" "uuid", "p_tier_ids" "uuid"[], "p_user_id" "uuid", "p_note" "text") TO "service_role";

DO $$
DECLARE
  v_function text;
BEGIN
  FOREACH v_function IN ARRAY ARRAY[
    'public.switch_raid_tiers_to_items(uuid, uuid[], uuid, text)',
    'public.enforce_need_ranking_discovery_only()',
    'public.enforce_raid_tier_list_mode_rules()'
  ] LOOP
    IF has_function_privilege('anon', v_function, 'EXECUTE')
       OR has_function_privilege('authenticated', v_function, 'EXECUTE') THEN
      RAISE EXCEPTION '% can be called from a browser session', v_function;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger tg
    WHERE tg.tgname = 'enforce_need_ranking_discovery_only'
      AND tg.tgrelid = 'public.loot_submission_items'::regclass
      AND NOT tg.tgisinternal
  ) THEN
    RAISE EXCEPTION 'trigger enforce_need_ranking_discovery_only is missing on loot_submission_items';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conname = 'loot_list_slot_locks_release_reason_check'
      AND c.conrelid = 'public.loot_list_slot_locks'::regclass
      AND c.convalidated
  ) THEN
    RAISE EXCEPTION 'constraint loot_list_slot_locks_release_reason_check is missing or not validated';
  END IF;
END
$$;
