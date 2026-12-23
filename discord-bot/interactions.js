const { fetchScore, fetchPriority } = require('./lootlist-api');
const { handleHelp } = require('./help');

const EMBED_COLOR_ORANGE = 0xff8000;
const EMBED_COLOR_RED = 0xd73a4a;
const DEFAULT_PREMIUM_URL = 'https://www.getlootlist.com/premium';
const MAX_GUILD_NAME_LENGTH = 64;
// Mirrors lib/billing/trial-ending.ts UNSAFE_GUILD_NAME_CHARS: brackets and
// parens (link syntax), @ (mentions), and the emphasis/code characters
// (* _ ~ ` |). The bot is a separate deploy and cannot import app code.
const UNSAFE_GUILD_NAME_CHARS = /[[\]()@*_~`|]/g;

function errorEmbed(message) {
  return { color: EMBED_COLOR_RED, description: message };
}

/**
 * guilds.name is user text interpolated into a public Discord embed
 * description, which renders Discord markdown (links, mentions, emphasis).
 * Mirrors lib/billing/trial-ending.ts sanitizeGuildName: strips the unsafe
 * characters, collapses whitespace, trims, and caps at 64 characters.
 * Returns null when nothing usable is left, or when name isn't a non-empty
 * string.
 */
function safeGuildName(name) {
  if (typeof name !== 'string' || name.length === 0) return null;
  const cleaned = name
    .replace(UNSAFE_GUILD_NAME_CHARS, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_GUILD_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Builds the embed for a 403 { error: 'premium_required' } answer from
 * either lookup route (UE3, D-02). Orange, description only: no title, no
 * footer. The guild name is cleaned for Discord markdown (safeGuildName);
 * an empty or fully-unsafe name falls back to C-5b. The URL is the route's
 * premium_url when it looks like an https link, else DEFAULT_PREMIUM_URL.
 */
function premiumRequiredEmbed(body) {
  const url =
    typeof body?.premium_url === 'string' && body.premium_url.startsWith('https://')
      ? body.premium_url
      : DEFAULT_PREMIUM_URL;
  const name = safeGuildName(body?.guild_name);
  const description = name
    ? `Bot lookups are part of LootList+ Premium. An officer can upgrade **${name}** at ${url}.`
    : `Bot lookups are part of LootList+ Premium. An officer can upgrade your guild at ${url}.`;
  return { color: EMBED_COLOR_ORANGE, description };
}

function notLinkedEmbed() {
  return errorEmbed(
    "This Discord server isn't linked to a LootList+ guild yet. An officer can link it from **Guild Settings → Discord** in the app.",
  );
}

function scoreEmbed(payload) {
  const a = payload.attendance;
  const fmt = (n) => Number.isInteger(n) ? n.toString() : n.toFixed(2);
  const title = payload.team_name
    ? `${payload.character_name}: Loot Score (${payload.team_name})`
    : `${payload.character_name}: Loot Score`;
  const lines = [
    `**Attendance credit:** ${fmt(a.score)} / ${fmt(a.max_score)} (${a.score_percent}%)`,
    `**Raids attended:** ${a.raids_attended} of ${a.raids_in_window} tracked (last ${payload.rolling_weeks} weeks)`,
  ];
  return {
    color: EMBED_COLOR_ORANGE,
    title,
    description: lines.join('\n'),
    footer: { text: `${payload.guild_name} · LootList+` },
  };
}

// The server decides the item link (GET /api/bot/priority sends item_url: a
// Forever guild gets wowhead.com/forever). This strict shape check keeps
// anything else out of a public markdown embed (same idea as
// premiumRequiredEmbed's https check). An older app that sends no item_url
// still works: the link is then built from item_wowhead_id as before.
const WOWHEAD_ITEM_URL = /^https:\/\/www\.wowhead\.com\/(?:[a-z0-9-]+\/)?item=\d+$/;

function priorityEmbed(payload) {
  const itemUrl =
    typeof payload.item_url === 'string' && WOWHEAD_ITEM_URL.test(payload.item_url)
      ? payload.item_url
      : payload.item_wowhead_id
        ? `https://www.wowhead.com/item=${payload.item_wowhead_id}`
        : null;
  const itemLine = itemUrl
    ? `[**${payload.item_name}**](${itemUrl})`
    : `**${payload.item_name}**`;
  if (!payload.raiders || payload.raiders.length === 0) {
    return {
      color: EMBED_COLOR_ORANGE,
      title: `Top priority: ${payload.item_name}`,
      description: `${itemLine}\n\n_No raiders have ranked this item._`,
    };
  }
  // Raiders who gave the item the same rank share a place: 1, 1, 3. The list
  // comes sorted by rank, and the app shares places on a tie the same way.
  let place = 1;
  const lines = payload.raiders.map((r, i) => {
    if (i > 0 && r.rank !== payload.raiders[i - 1].rank) place = i + 1;
    const classPart = r.class ? ` *(${r.class})*` : '';
    return `\`#${place}\` **${r.name}**${classPart} · rank ${r.rank}`;
  });
  return {
    color: EMBED_COLOR_ORANGE,
    title: `Top priority: ${payload.item_name}`,
    description: `${itemLine}\n\n${lines.join('\n')}`,
    footer: { text: 'Sorted by loot list rank. Loot Scores are on the Master Sheet.' },
  };
}

function rankingsHiddenEmbed(itemName) {
  return {
    color: EMBED_COLOR_ORANGE,
    description: `Rankings for **${itemName}** are hidden right now. An officer can turn on **Ranks** for its raid tier in Guild Settings.`,
  };
}

// GH #626: the phase hides its rankings until the submission deadline. Discord
// shows <t:...:f> in each reader's own timezone. opensAt is null when the
// officers have not set a deadline.
function rankingsHeldEmbed(itemName, opensAt) {
  const seconds = typeof opensAt === 'string' ? Math.floor(Date.parse(opensAt) / 1000) : NaN;
  const until = Number.isNaN(seconds) ? 'the submission deadline' : `<t:${seconds}:f>, the submission deadline`;
  return {
    color: EMBED_COLOR_ORANGE,
    description: `Rankings for **${itemName}** are hidden until ${until}.`,
  };
}

/**
 * Builds the embed for a /priority answer (GH #325). Pure: takes the route's
 * result and the raw item text the raider typed, returns one embed.
 * - no_guild_linked: the existing "server isn't linked" embed.
 * - item_not_found, no_items_in_expansion or no_active_expansion: the existing
 *   "couldn't find an item matching" embed (retrying a no-raids expansion can't help).
 * - rankings_hidden (403): the item's raid tier has Ranks off (COPY C-1), or, with
 *   hidden_until_deadline, its phase is hidden until the submission deadline (GH #626).
 * - premium_required (403, UE3): the guild needs LootList+ Premium (C-5/C-5b).
 * - any other non-ok answer: the existing generic "try again" embed.
 * - ok: the existing priorityEmbed, with a footer naming the sort order (COPY C-2)
 *   when at least one raider is listed; the empty state is unchanged.
 */
function priorityReply(res, itemQuery) {
  if (res.status === 404 && res.body?.error === 'no_guild_linked') {
    return notLinkedEmbed();
  }
  if (
    res.status === 404 &&
    (res.body?.error === 'item_not_found' ||
      res.body?.error === 'no_items_in_expansion' ||
      res.body?.error === 'no_active_expansion')
  ) {
    return errorEmbed(`Couldn't find an item matching **${itemQuery}**.`);
  }
  if (res.status === 403 && res.body?.error === 'rankings_hidden') {
    return res.body.hidden_until_deadline === true
      ? rankingsHeldEmbed(res.body.item_name, res.body.opens_at)
      : rankingsHiddenEmbed(res.body.item_name);
  }
  if (res.status === 403 && res.body?.error === 'premium_required') {
    return premiumRequiredEmbed(res.body);
  }
  if (!res.ok) {
    return errorEmbed("LootList+ couldn't run that lookup. Try again in a sec.");
  }
  return priorityEmbed(res.body);
}

/**
 * Builds the embed for a /score answer (UE3). Pure: takes the route's
 * result and the character name the raider typed, returns one embed.
 * - no_guild_linked: the existing "server isn't linked" embed.
 * - character_not_found: the existing "couldn't find a character named" embed.
 * - premium_required (403): the guild needs LootList+ Premium (C-5/C-5b).
 * - any other non-ok answer: the existing generic "couldn't load that score" embed.
 * - ok: the existing scoreEmbed.
 */
function scoreReply(res, characterName) {
  if (res.status === 404 && res.body?.error === 'no_guild_linked') {
    return notLinkedEmbed();
  }
  if (res.status === 404 && res.body?.error === 'character_not_found') {
    return errorEmbed(`Couldn't find a character named **${characterName}** in this guild.`);
  }
  if (res.status === 403 && res.body?.error === 'premium_required') {
    return premiumRequiredEmbed(res.body);
  }
  if (!res.ok) {
    return errorEmbed("LootList+ couldn't load that score. Try again in a sec.");
  }
  return scoreEmbed(res.body);
}

async function handleScore(interaction) {
  const characterName = interaction.options.getString('character', true);
  if (!interaction.guildId) {
    await interaction.editReply({ embeds: [errorEmbed('Slash commands only work inside a server.')] });
    return;
  }
  const res = await fetchScore(interaction.guildId, characterName);
  await interaction.editReply({ embeds: [scoreReply(res, characterName)] });
}

async function handlePriority(interaction) {
  const itemQuery = interaction.options.getString('item', true);
  if (!interaction.guildId) {
    await interaction.editReply({ embeds: [errorEmbed('Slash commands only work inside a server.')] });
    return;
  }
  const res = await fetchPriority(interaction.guildId, itemQuery);
  await interaction.editReply({ embeds: [priorityReply(res, itemQuery)] });
}

async function handleInteractionCreate(interaction) {
  if (!interaction.isChatInputCommand?.()) return;

  // Defer immediately so we don't hit Discord's 3s response window when the
  // API call is slow. Public: anyone reading the channel can see the reply.
  try {
    await interaction.deferReply();
  } catch (err) {
    console.warn('[interactions] deferReply failed:', err.message);
    return;
  }

  try {
    switch (interaction.commandName) {
      case 'score':
        await handleScore(interaction);
        break;
      case 'priority':
        await handlePriority(interaction);
        break;
      case 'help':
        await handleHelp(interaction);
        break;
      default:
        await interaction.editReply({ embeds: [errorEmbed(`Unknown command: ${interaction.commandName}`)] });
    }
  } catch (err) {
    console.error('[interactions] handler error:', err);
    try {
      await interaction.editReply({
        embeds: [errorEmbed('Something went sideways running that command. Try again in a sec.')],
      });
    } catch {}
  }
}

module.exports = { handleInteractionCreate, priorityReply, scoreReply };
