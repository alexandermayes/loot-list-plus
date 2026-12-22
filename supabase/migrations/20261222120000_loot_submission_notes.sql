-- A raider's note to the officers who review their loot list.
--
-- Problem
-- -------
-- A raider can change and resubmit a loot list but has nowhere to say what
-- changed or why. loot_submissions.review_notes is the officer's note to the
-- raider, and submitting clears it.
--
-- Fix
-- ---
-- loot_submission_notes holds at most one note per list: the one sent with
-- the latest submission. POST /api/loot-submissions/submit writes it, or
-- removes the old one when the raider sends none.
--
-- Why a table and not a column on loot_submissions
-- ------------------------------------------------
-- Every active member of a guild can read that guild's loot_submissions rows
-- through their own session (loot_submissions_select), so a column there
-- would show the note to every raider. The raider is told that only officers
-- see it. Column privileges cannot hide one column here, because the loot list
-- page reads the whole row back when it saves a draft.
--
-- A column would also be writable by the raider's own session at any time,
-- including on a list officers are already reviewing, unless
-- enforce_loot_submission_status_rules learned about it. That trigger and
-- every policy on loot_submissions are unchanged.
--
-- Access
-- ------
-- Row level security is on with no policy, and anon and authenticated hold no
-- privilege, so only the service role reads or writes the table. Officers
-- read notes through GET /api/loot-submissions/notes after the Manage
-- submissions check.
--
-- Production safety
-- -----------------
-- The foreign key takes a SHARE ROW EXCLUSIVE lock on loot_submissions.
-- SET LOCAL lock_timeout gives up after 5 seconds instead of queueing, and a
-- timeout rolls the whole file back so the next deploy runs it again. Every
-- statement is idempotent and no existing data changes.
--
-- Deploy
-- ------
-- The submit route needs this table, so the migration has to be applied
-- before the app change is live. Merging to main applies it.
--
-- Rollback
-- --------
-- Deploy an app version that does not use the table first, then:
--
--   DROP TABLE IF EXISTS "public"."loot_submission_notes";

SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "public"."loot_submission_notes" (
    "submission_id" "uuid" NOT NULL,
    "note" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "loot_submission_notes_pkey" PRIMARY KEY ("submission_id"),
    CONSTRAINT "loot_submission_notes_note_length_check" CHECK (("char_length"("note") >= 1) AND ("char_length"("note") <= 500)),
    CONSTRAINT "loot_submission_notes_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "public"."loot_submissions"("id") ON DELETE CASCADE
);

ALTER TABLE "public"."loot_submission_notes" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."loot_submission_notes" FROM PUBLIC, "anon", "authenticated";

GRANT ALL ON TABLE "public"."loot_submission_notes" TO "service_role";

COMMENT ON TABLE "public"."loot_submission_notes" IS 'The raider''s note to officers sent with the latest submission of a loot list, at most one per list. Service role only: written by POST /api/loot-submissions/submit, read by GET /api/loot-submissions/notes after the Manage submissions check.';
