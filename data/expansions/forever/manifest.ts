/**
 * The native WoW Forever manifest: three raids and their bosses. Every boss is
 * verified by a wago DungeonEncounter row on the raid's pinned map (D-15).
 *
 * Client-safe: the schema is imported type-only, so zod never reaches a client
 * bundle through this file. data/expansions/__tests__/manifest-gate.test.ts
 * parses it under ExpansionManifestSchema and compares it with an independent
 * transcription of the names.
 *
 * Every field is written out, including the defaulted ones, so the parse
 * output deep-equals this constant.
 *
 * Raid names are plain (D-04): a guild is one game version, so no "(Forever)"
 * suffix is needed to tell them apart from Classic raids. They are also the
 * stored raid_tiers names, so they stay as shipped even where the game's map
 * name differs ("The Barrow Deeps"); mapId is what ties a raid to the game data.
 */
import type { ExpansionManifest, ManifestBoss } from '@/domain/expansion/manifest-schema'
import { FOREVER_EXPANSION_NAME } from '@/domain/expansion/game'

const WAGO_SOURCE = "wago DungeonEncounter row on the raid's map, build 1.60.1.71427"

function wagoBoss(key: string, name: string, encounterId: number): ManifestBoss {
  return {
    key,
    name,
    verification: 'verified',
    verifiedBy: 'wago-dungeon-encounter',
    source: WAGO_SOURCE,
    encounterId,
  }
}

export const FOREVER_MANIFEST: ExpansionManifest = {
  slug: 'forever',
  storedName: FOREVER_EXPANSION_NAME,
  gameVersion: 'forever',
  // The live client's wago product since the Nov 4 launch; wow_classic_beta
  // stopped taking builds on 2026-10-22.
  reference: { product: 'wowf', buildPrefix: '1.60.' },
  raids: [
    {
      name: 'Barrow Deeps',
      previousNames: [],
      size: 10,
      opens_on: '2026-12-09',
      mapId: 3052,
      // Encounter order: DungeonEncounter.OrderIndex on the raid's map.
      bosses: [
        wagoBoss('chillhowl', 'Chillhowl', 3491),
        wagoBoss('well-of-sorrow', 'Well of Sorrow', 3483),
        wagoBoss('amethrax', 'Amethrax', 3484),
        wagoBoss('khalith-the-dreadspinner', 'Khalith the Dreadspinner', 3489),
        wagoBoss('elder-tangleclaw', 'Elder Tangleclaw', 3486),
        wagoBoss('torment-of-the-sayaad', 'Torment of the Sayaad', 3485),
        wagoBoss('dellynar-songwood', "Del'lynar Songwood", 3487),
        wagoBoss('sonya-darkhallow', 'Sonya Darkhallow', 3490),
        wagoBoss('umbrinoth', 'Umbrinoth', 3488),
      ],
    },
    {
      name: 'Hyjal Summit',
      previousNames: [],
      size: 20,
      opens_on: '2026-12-09',
      mapId: 2981,
      bosses: [
        wagoBoss('bandalar-summit-guardian', 'Bandalar, Summit Guardian', 3337),
        wagoBoss('old-gloomlurker', 'Old Gloomlurker', 3338),
        wagoBoss('time-lost-battalion', 'Time-Lost Battalion', 3339),
        wagoBoss('sylvestris-and-stormwraith', 'Sylvestris and Stormwraith', 3340),
        wagoBoss('priestess-of-the-eclipse', 'Priestess of the Eclipse', 3341),
        wagoBoss('the-restoration-of-alaro', "The Restoration of Ala'ro", 3342),
        wagoBoss('tracker-stillwind', 'Tracker Stillwind', 3343),
        wagoBoss('ancient-of-decay', 'Ancient of Decay', 3344),
        wagoBoss('gharalis-the-abyssal', 'Gharalis the Abyssal', 3345),
        wagoBoss('kathris-the-haunted', 'Kathris the Haunted', 3346),
        wagoBoss('council-of-thorns', 'Council of Thorns', 3347),
        wagoBoss('nythus-the-dreambound', 'Nythus the Dreambound', 3348),
        wagoBoss('the-wild-king', 'The Wild King', 3349),
      ],
    },
    {
      name: "Onyxia's Lair",
      previousNames: [],
      size: 40,
      opens_on: '2026-12-09',
      mapId: 249,
      bosses: [
        wagoBoss('onyxia', 'Onyxia', 1084),
      ],
    },
  ],
  items: {},
  tokenClasses: {},
}
