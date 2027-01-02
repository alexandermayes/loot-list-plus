-- Keys for the read-only loot history API (GH #271).
--
-- Problem
-- -------
-- Guilds want their loot history on their own website, in a spreadsheet or in
-- a bot. Until now that meant copying it out of the page by hand.
--
-- Fix
-- ---
-- guild_api_keys holds the keys a guild's officers create in Guild settings.
-- GET /api/v1/loot-history takes one as a Bearer token and answers with the
-- loot history of the key's own guild, and nothing else.
--
-- A key belongs to the guild, not to the officer who made it: it keeps working
-- when they leave, and any officer who can manage settings can delete it.
-- Only a sha256 hash is stored, so a key can be shown once and never again.
-- key_hint is its last four characters, to tell two keys apart in the list.
--
-- Access
-- ------
-- Row level security is on with no policy, and anon and authenticated hold no
-- privilege, so only the service role reads or writes the table. Officers go
-- through /api/guild-api-keys after the Manage settings check.
--
-- Production safety
-- -----------------
-- A new, empty table. The foreign keys take a short SHARE ROW EXCLUSIVE lock on
-- guilds and auth.users. SET LOCAL lock_timeout gives up after 5 seconds instead
-- of queueing. Every statement is re-runnable and no existing data changes.
-- Until the table exists the API and the settings card answer with an error, and
-- nothing else reads it.
--
-- Rollback
-- --------
-- Deploy an app version that does not use the table first, then:
--
--   DROP TABLE IF EXISTS "public"."guild_api_keys";

SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "public"."guild_api_keys" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "guild_id" uuid NOT NULL,
    "name" text NOT NULL,
    "key_hash" text NOT NULL,
    "key_hint" text NOT NULL,
    "created_by" uuid,
    "created_at" timestamptz DEFAULT now() NOT NULL,
    "last_used_at" timestamptz,
    CONSTRAINT "guild_api_keys_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "guild_api_keys_key_hash_key" UNIQUE ("key_hash"),
    CONSTRAINT "guild_api_keys_name_length_check" CHECK (char_length("name") BETWEEN 1 AND 60),
    CONSTRAINT "guild_api_keys_key_hash_check" CHECK ("key_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "guild_api_keys_key_hint_check" CHECK ("key_hint" ~ '^[0-9a-f]{4}$'),
    CONSTRAINT "guild_api_keys_guild_id_fkey" FOREIGN KEY ("guild_id")
        REFERENCES "public"."guilds"("id") ON DELETE CASCADE,
    CONSTRAINT "guild_api_keys_created_by_fkey" FOREIGN KEY ("created_by")
        REFERENCES "auth"."users"("id") ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS "idx_guild_api_keys_guild_id" ON "public"."guild_api_keys" ("guild_id");

ALTER TABLE "public"."guild_api_keys" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."guild_api_keys" FROM PUBLIC, "anon", "authenticated";

GRANT ALL ON TABLE "public"."guild_api_keys" TO "service_role";

COMMENT ON TABLE "public"."guild_api_keys" IS 'Keys for GET /api/v1/loot-history, one guild each. Service role only. Holds a sha256 hash, never the key.';
