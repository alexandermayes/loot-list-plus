-- A raider can read only their own loot lists straight from the database.
--
-- Problem
-- -------
-- The read rules on loot lists let any active member of a guild read every
-- list in it: loot_submissions_select, loot_submission_items_select,
-- loot_submission_snapshots_select and loot_list_slot_locks_select. "Guild
-- members can view BLP" and "Guild members can view BLP credits" do the same
-- for bad luck protection, whose rows name an item a raider ranked. The Master
-- Sheet's own rules (Ranks turned off, no approved list for the phase yet,
-- hidden until the deadline) are applied by the server, so a raider asking the
-- database directly saw every rank those rules were hiding.
--
-- Fix
-- ---
-- get_loot_list_reader_guild_ids() returns the guilds where the signed-in user
-- may read every list: the ones they created, and the ones where an active
-- membership has an officer-rank role (position 50 or higher), or a role with
-- Manage submissions or Manage loot. A role name without a guild_roles row
-- counts as officer when it is Officer or Guild Master, as in the app
-- (utils/server-roles.ts, GH #111).
--
-- loot_submissions_select now allows those guilds only. "Users can view own
-- character submissions" already lets a raider read their own lists and stays
-- as it is. The items, snapshots and slot locks of a list follow the list: their
-- rules ask for a loot_submissions row the user can read. The two BLP rules
-- allow the raider's own rows and those same guilds.
--
-- View master sheet gives no direct access. The Master Sheet reads rankings and
-- BLP through the server for everyone, and only its Summary, which needs Manage
-- loot, reads these tables from the browser.
--
-- Readers and writers checked
-- ---------------------------
-- Browser sessions that need other raiders' rows: the Loot Submissions page and
-- POST /api/discord/send-notification (Manage submissions) and the Master Sheet
-- Summary (Manage loot). Both permissions keep direct access.
-- Browser sessions that read their own rows: Overview, My Loot List and the
-- Master Sheet's list of approved phases.
-- Moved to the server first, in the app PR: Overview's list positions and ties
-- (/api/master-sheet/visibility) and the setup guide's count of approved lists
-- (/api/loot-submissions/approved-count).
-- Every other reader is a service role route or a SECURITY DEFINER function. No
-- view, no function that runs as the caller and no policy on another table
-- reads these six tables.
-- Writers: no write policy changes. Saving a list (an upsert that returns the
-- row, then save_submission_items) needs only the raider's own rows.
--
-- Who gains access: a guild's creator without an active character in it, who
-- could read BLP but not the lists, now reads both, as in the app. A former
-- member can now read the items of their own old lists, not only the lists.
-- Who else loses access: the owner of an old list that names a user but no
-- character. Every page looks lists up by character, so none shows such a list.
--
-- Production safety
-- -----------------
-- No data changes. ALTER POLICY takes an ACCESS EXCLUSIVE lock on its table
-- until the file commits. SET LOCAL lock_timeout gives up after 5 seconds
-- instead of queueing behind a long query, and a timeout rolls the whole file
-- back so the next deploy runs it again. Every statement can run twice. The
-- function is called once per query, not once per row, because it does not
-- depend on the row.
--
-- Deploy
-- ------
-- Migration-only PR. The app PR (#632) must be live first, and has been since
-- 2026-12-30. An Overview tab opened before it still counts rankings itself, and
-- with only the raider's own rows to count it would say "you're #1" and "No
-- competition". Such a tab reloads the next time someone changes page
-- (DeploymentCheck), and a refresh fixes it at once.
--
-- Not changed
-- -----------
-- Every INSERT, UPDATE and DELETE policy, every table grant, the service role,
-- loot_submission_notes (no browser session can read it) and loot_history.
-- Officers can still read lists that are not submitted yet, as before.
--
-- Rollback
-- --------
-- Restores the previous rules, which let every active member read every list in
-- their guild. The app works with either set of rules, so nothing else has to be
-- reverted.
--
--   ALTER POLICY "loot_submissions_select" ON "public"."loot_submissions" USING ((EXISTS ( SELECT 1
--      FROM ("public"."character_guild_memberships" "cgm"
--        JOIN "public"."characters" "c" ON (("c"."id" = "cgm"."character_id")))
--     WHERE (("cgm"."guild_id" = "loot_submissions"."guild_id") AND ("c"."user_id" = "auth"."uid"()) AND ("cgm"."is_active" = true)))));
--   ALTER POLICY "loot_submission_items_select" ON "public"."loot_submission_items" USING ((EXISTS ( SELECT 1
--      FROM (("public"."loot_submissions" "ls"
--        JOIN "public"."character_guild_memberships" "cgm" ON (("cgm"."guild_id" = "ls"."guild_id")))
--        JOIN "public"."characters" "c" ON (("c"."id" = "cgm"."character_id")))
--     WHERE (("ls"."id" = "loot_submission_items"."submission_id") AND ("c"."user_id" = "auth"."uid"()) AND ("cgm"."is_active" = true)))));
--   ALTER POLICY "loot_submission_snapshots_select" ON "public"."loot_submission_snapshots" USING ((EXISTS ( SELECT 1
--      FROM (("public"."loot_submissions" "ls"
--        JOIN "public"."character_guild_memberships" "cgm" ON (("cgm"."guild_id" = "ls"."guild_id")))
--        JOIN "public"."characters" "c" ON (("c"."id" = "cgm"."character_id")))
--     WHERE (("ls"."id" = "loot_submission_snapshots"."submission_id") AND ("c"."user_id" = "auth"."uid"()) AND ("cgm"."is_active" = true)))));
--   ALTER POLICY "loot_list_slot_locks_select" ON "public"."loot_list_slot_locks" USING ((EXISTS ( SELECT 1
--      FROM (("public"."loot_submissions" "ls"
--        JOIN "public"."character_guild_memberships" "cgm" ON (("cgm"."guild_id" = "ls"."guild_id")))
--        JOIN "public"."characters" "c" ON (("c"."id" = "cgm"."character_id")))
--     WHERE (("ls"."id" = "loot_list_slot_locks"."submission_id") AND ("c"."user_id" = "auth"."uid"()) AND ("cgm"."is_active" = true)))));
--   ALTER POLICY "Guild members can view BLP" ON "public"."blp_tracking" USING (((EXISTS ( SELECT 1
--      FROM ("public"."character_guild_memberships" "cgm"
--        JOIN "public"."characters" "c" ON (("c"."id" = "cgm"."character_id")))
--     WHERE (("cgm"."guild_id" = "blp_tracking"."guild_id") AND ("c"."user_id" = "auth"."uid"()) AND ("cgm"."is_active" = true)))) OR (EXISTS ( SELECT 1
--      FROM "public"."guilds" "g"
--     WHERE (("g"."id" = "blp_tracking"."guild_id") AND ("g"."created_by" = "auth"."uid"()))))));
--   ALTER POLICY "Guild members can view BLP credits" ON "public"."blp_credits" USING ((EXISTS ( SELECT 1
--      FROM ("public"."character_guild_memberships" "cgm"
--        JOIN "public"."characters" "c" ON (("c"."id" = "cgm"."character_id")))
--     WHERE (("cgm"."guild_id" = "blp_credits"."guild_id") AND ("c"."user_id" = "auth"."uid"()) AND ("cgm"."is_active" = true)))));
--   COMMENT ON TABLE "public"."loot_list_slot_locks" IS 'Award slot locks: the rank and slot an awarded item held on an approved loot list, locked to that item for the rest of the tier while released_at is null. Written only by the server through the service role, readable by active members of the list guild, enforced by save_submission_items.';
--   DROP FUNCTION IF EXISTS "public"."get_loot_list_reader_guild_ids"();

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION "public"."get_loot_list_reader_guild_ids"() RETURNS SETOF "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT g.id
    FROM guilds g
   WHERE g.created_by = auth.uid()
  UNION
  SELECT cgm.guild_id
    FROM character_guild_memberships cgm
    JOIN characters c ON c.id = cgm.character_id
    LEFT JOIN guild_roles gr ON gr.guild_id = cgm.guild_id AND gr.name = cgm.role
   WHERE c.user_id = auth.uid()
     AND cgm.is_active = true
     AND (
       gr.position >= 50
       OR gr.permissions && ARRAY['manage_submissions', 'manage_loot']::text[]
       OR (gr.id IS NULL AND cgm.role IN ('Officer', 'Guild Master'))
     );
$$;

ALTER FUNCTION "public"."get_loot_list_reader_guild_ids"() OWNER TO "postgres";

REVOKE ALL ON FUNCTION "public"."get_loot_list_reader_guild_ids"() FROM PUBLIC;

-- anon too: the rules below run for signed-out requests, which must find no
-- rows rather than fail.
GRANT EXECUTE ON FUNCTION "public"."get_loot_list_reader_guild_ids"() TO "anon", "authenticated", "service_role";

COMMENT ON FUNCTION "public"."get_loot_list_reader_guild_ids"() IS 'Guilds where the signed-in user may read every loot list: created by them, or an active officer-rank role, Manage submissions or Manage loot. Used by the read policies of the loot list and BLP tables.';

ALTER POLICY "loot_submissions_select" ON "public"."loot_submissions"
  USING ("guild_id" IN ( SELECT "public"."get_loot_list_reader_guild_ids"()));

-- A list's items, snapshots and locks are readable when the list itself is: the
-- subquery sees only the loot_submissions rows the user can read.
ALTER POLICY "loot_submission_items_select" ON "public"."loot_submission_items"
  USING (EXISTS ( SELECT 1 FROM "public"."loot_submissions" "ls" WHERE "ls"."id" = "loot_submission_items"."submission_id"));

ALTER POLICY "loot_submission_snapshots_select" ON "public"."loot_submission_snapshots"
  USING (EXISTS ( SELECT 1 FROM "public"."loot_submissions" "ls" WHERE "ls"."id" = "loot_submission_snapshots"."submission_id"));

ALTER POLICY "loot_list_slot_locks_select" ON "public"."loot_list_slot_locks"
  USING (EXISTS ( SELECT 1 FROM "public"."loot_submissions" "ls" WHERE "ls"."id" = "loot_list_slot_locks"."submission_id"));

ALTER POLICY "Guild members can view BLP" ON "public"."blp_tracking"
  USING ("guild_id" IN ( SELECT "public"."get_loot_list_reader_guild_ids"()) OR "public"."character_belongs_to_user"("character_id"));

ALTER POLICY "Guild members can view BLP credits" ON "public"."blp_credits"
  USING ("guild_id" IN ( SELECT "public"."get_loot_list_reader_guild_ids"()) OR "public"."character_belongs_to_user"("character_id"));

COMMENT ON TABLE "public"."loot_list_slot_locks" IS 'Award slot locks: the rank and slot an awarded item held on an approved loot list, locked to that item for the rest of the tier while released_at is null. Written only by the server through the service role, readable by whoever can read the list, enforced by save_submission_items.';
