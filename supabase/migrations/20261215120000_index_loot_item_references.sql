-- Index every foreign key that points at loot_items (GH #528).
--
-- Problem
-- -------
-- Deleting a guild deletes its expansions, which cascades to its raid tiers
-- and then to its loot items: 734 to 1,775 rows for each game version the
-- guild added, 435 need rows for a Forever guild. For every one of those
-- items Postgres looks for rows that still point at it, once per foreign key.
-- Five of those foreign key columns have no index, so each lookup reads the
-- whole table, over every guild's rows. loot_submission_items is the one that
-- matters most: it holds every ranking of every guild, removed ones included.
-- The cost of one delete is the guild's items times everybody's rankings, so
-- it keeps growing as other guilds use the app.
--
-- delete_guild runs as the signed in guild master, and Supabase ends a
-- statement of that role after 8 seconds by default. The call then rolls back
-- and the app answers "Couldn't delete guild. Try again.", and trying again
-- gives the same answer.
--
-- Measured on a local copy of this schema (PGlite, so slower than the live
-- database): 1,775 items against 60,000 rankings took 9.8 seconds, and 0.14
-- seconds with the first index below. The live row counts and timings were not
-- read.
--
-- Fix
-- ---
-- One plain index per column. No data, constraint, policy, grant or function
-- changes. Deleting a raid tier, an expansion or a single loot item gets
-- faster the same way.
--
-- Production safety
-- -----------------
-- deploy-migrations.sh sends the file as one implicit transaction, and CREATE
-- INDEX CONCURRENTLY is rejected inside a transaction, so the indexes are
-- built plainly. Each build blocks writes to its table, not reads, until the
-- file commits. lock_timeout gives up after 5 seconds instead of queueing,
-- which rolls the file back so the next deploy runs it again. Run it outside
-- raid hours. Every statement can be run again.
--
-- Rollback
-- --------
-- DROP INDEX for the five names below. Nothing depends on them.

SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS "idx_loot_submission_items_loot_item_id" ON "public"."loot_submission_items" USING "btree" ("loot_item_id");

CREATE INDEX IF NOT EXISTS "idx_blp_credits_loot_item_id" ON "public"."blp_credits" USING "btree" ("loot_item_id");

CREATE INDEX IF NOT EXISTS "idx_loot_list_slot_locks_loot_item_id" ON "public"."loot_list_slot_locks" USING "btree" ("loot_item_id");

CREATE INDEX IF NOT EXISTS "idx_loot_item_need_pins_item_id" ON "public"."loot_item_need_pins" USING "btree" ("item_id");

CREATE INDEX IF NOT EXISTS "idx_reserve_awards_loot_item_id" ON "public"."reserve_awards" USING "btree" ("loot_item_id");
