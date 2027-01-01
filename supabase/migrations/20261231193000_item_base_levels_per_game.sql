-- Cache base item levels per game, not once for every Classic game.
--
-- Problem
-- -------
-- item_base_levels holds one level per wowhead id, always read from the
-- Cataclysm/MoP item data (namespace static-classic-{region}). Some items have
-- another level in Classic Era and TBC Anniversary: Idol of Brutality (23198)
-- is 65 there and 53 in Cataclysm. Officers saw the Cataclysm level for Era
-- and Anniversary characters. Found on 2026-12-31: 4 of 70 synced items.
--
-- Fix
-- ---
-- A column that names the item data a level came from, as Battle.net names it
-- in its namespaces: classic (Cataclysm/MoP), classic1x (Classic Era) or
-- classicann (TBC Anniversary). It joins the primary key, so one item can hold
-- a level per game. Every existing row was read from static-classic, so the
-- default of 'classic' is right for all of them.
--
-- Readers and writers checked
-- ---------------------------
-- Only lib/battlenet-item-levels.ts reads and writes this table, through the
-- service-role client, for sync-gear, the Battle.net import and link-battlenet.
--
-- Deploy
-- ------
-- Ships with the code that uses it, and is live before that code. Until then
-- the running code can't save new levels, because its ON CONFLICT (wowhead_id)
-- no longer matches a key: it logs that, and the gear sync still succeeds.
-- Every statement is re-runnable. The table is a small cache, so the key is
-- rebuilt at once.
--
-- Not changed
-- -----------
-- Access stays service role only: RLS on, no policies, no grants added.
-- Levels already copied to character_equipped_items stay until the character's
-- next gear sync.
--
-- Rollback
-- --------
-- The table is only a cache, so a forward migration can empty it and restore
-- the old key:
--
--   DELETE FROM "public"."item_base_levels" WHERE "item_database" <> 'classic';
--   ALTER TABLE "public"."item_base_levels" DROP CONSTRAINT IF EXISTS "item_base_levels_pkey";
--   ALTER TABLE "public"."item_base_levels" DROP COLUMN IF EXISTS "item_database";
--   ALTER TABLE "public"."item_base_levels" ADD CONSTRAINT "item_base_levels_pkey" PRIMARY KEY ("wowhead_id");

ALTER TABLE "public"."item_base_levels" ADD COLUMN IF NOT EXISTS "item_database" text DEFAULT 'classic' NOT NULL;

ALTER TABLE "public"."item_base_levels" DROP CONSTRAINT IF EXISTS "item_base_levels_item_database_known";

ALTER TABLE "public"."item_base_levels" ADD CONSTRAINT "item_base_levels_item_database_known" CHECK ("item_database" IN ('classic', 'classic1x', 'classicann'));

ALTER TABLE "public"."item_base_levels" DROP CONSTRAINT IF EXISTS "item_base_levels_pkey";

ALTER TABLE "public"."item_base_levels" ADD CONSTRAINT "item_base_levels_pkey" PRIMARY KEY ("wowhead_id", "item_database");

COMMENT ON TABLE "public"."item_base_levels" IS 'Base item level per wowhead id and game (item_database: classic, classic1x or classicann) from the Battle.net Game Data item endpoint, cached by the server gear sync, service role only, MoP upgrades not included.';
