export type UpdateCategory = 'feature' | 'improvement' | 'fix'

export interface UpdateItem {
  category: UpdateCategory
  title: string
  description?: string
}

export interface UpdateEntry {
  date: string
  version?: string
  items: UpdateItem[]
}

export const updates: UpdateEntry[] = [
  // The newest entry goes to Discord within the hour of a deploy, once per date,
  // so leave a published date alone. Discord refuses a post over 25 items or
  // 6,000 characters in all.
  {
    date: 'January 1, 2027',
    items: [
      {
        category: 'feature',
        title: 'Ranked items for WoW Forever',
        description: 'Raiders can now rank the real drops from Barrow Deeps, Hyjal Summit and Onyxia\'s Lair, including recipes. New guilds start this way. If yours still uses gear needs, officers can set List mode to Ranked items under Raid Tiers in Guild Settings. Switching clears the needs raiders already picked for those raids, so tell them first.',
      },
      {
        category: 'feature',
        title: 'Paste your BiS list',
        description: 'On a WoW Forever ranked list, Paste BiS list reads Wowhead links, item names or a WowSims export and ranks the items for you. You see every rank, and anything left off and why, before your list changes.',
      },
      {
        category: 'feature',
        title: 'Raid loot on Loot Lists',
        description: 'WoW Forever guilds that use gear needs get a Raid loot view next to Your 5. It shows what each boss drops, based on what players have reported so far, with item levels, Wowhead links and a slot filter.',
      },
      {
        category: 'feature',
        title: 'Record loot on a raid day',
        description: 'Officers who manage loot can click Record loot on any raid day in Raid Tracking, then pick the boss, the item and who got it. The window stays open for the next drop, and today\'s raid opens by itself.',
      },
      {
        category: 'feature',
        title: 'Raiders on several raid teams',
        description: 'A character can now be on more than one raid team. Each team\'s Master Sheet counts that team\'s raids, and a raid with another of their teams can cover one they missed. To score all their teams together, change Raiders on several raid teams in Loot settings.',
      },
      {
        category: 'feature',
        title: 'Hide rankings until the deadline',
        description: 'Officers can hide a phase\'s rankings from raiders until its submission deadline. When it passes, every raid with Ranks on opens by itself.',
      },
      {
        category: 'feature',
        title: 'Notes to officers on loot lists',
        description: 'Raiders can add a note when they submit a loot list, to say what they changed and why. Only officers see it, when they review the list.',
      },
      {
        category: 'improvement',
        title: 'Easier to invite your raiders',
        description: 'The setup guide on Overview now gives officers an invite link to copy. Guild owners can also link a Discord server in Guild Settings, so its members can join without a code.',
      },
      {
        category: 'improvement',
        title: 'Painted art across the app',
        description: 'Pages and dialogs now have the painted art from our website, and the main buttons are no longer orange.',
      },
      {
        category: 'improvement',
        title: 'Clearer ties on the Master Sheet',
        description: 'Raiders with the same Loot Score now share a place, and eligible raiders tied for the lead are marked as tied. Ties still go to a roll. When you ask Why?, the score ahead of yours now says Leading instead of Winner.',
      },
      {
        category: 'improvement',
        title: 'See what saved and what counted',
        description: 'Ranked loot lists now say whether your changes are saved, with Try again if a save fails. On Attendance, open Which raids counted? to see each of your raids and whether it counts.',
      },
      {
        category: 'improvement',
        title: 'More gear needs for hybrid specs',
        description: 'Enhancement Shamans, Retribution and Protection Paladins, Warriors and Guardian Druids can now pick WoW Forever gear needs from more than one role, such as spell damage for Enhancement.',
      },
      {
        category: 'improvement',
        title: 'Easier to read on phones and in light theme',
        description: 'Raid mode on the Master Sheet now fits a phone screen and follows kill order. Status text and badges are darker in light theme, so they are easier to read. The small info icons that explain scores and attendance now open on tap, too.',
      },
      {
        category: 'improvement',
        title: 'See what you already won',
        description: 'Items a raider has received now show Won and the date on their ranked loot list. Officers see the same mark when they review it.',
      },
      {
        category: 'improvement',
        title: 'Fuller answers from /help in Discord',
        description: '/help now reads whole help articles instead of only the start of each one, so it can give you every step. Help also has a new guide, Using Gargul with LootList+.',
      },
      {
        category: 'improvement',
        title: 'Suicide Kings on the Compare page',
        description: 'The loot system comparison now covers Suicide Kings, next to That\'s My BiS, DKP, EPGP and loot council.',
      },
      {
        category: 'fix',
        title: 'Marks missing from bonus raid days',
        description: 'In guilds with raid teams, attendance and loot marked on a bonus raid day could disappear from Raid Tracking and stop counting. New marks now stay on a raid day you can see.',
      },
      {
        category: 'fix',
        title: 'Loading problems no longer look like missing data',
        description: 'When the Master Sheet couldn\'t load, it could look like nobody had ranked anything, or show scores with bonuses missing. It now shows an error with Try again. Attendance, Raid Tracking and Loot Submissions do the same when your raid teams can\'t load, instead of mixing every team together. The Loot history tab also shows an error instead of looking empty.',
      },
      {
        category: 'fix',
        title: 'Attendance scores that didn\'t match',
        description: 'The same raider could have a different attendance score on Overview, Attendance, the Master Sheet, Discord and in the addon. They now count the same raids, on the right raid days for each team. Raiders on no team also get credit for team raids they attend. Some scores went up or down because of this.',
      },
      {
        category: 'fix',
        title: 'First and last names in WoW Forever',
        description: 'LootList+ refused WoW Forever characters with a first and last name. You can now add them, with up to 12 letters in each name.',
      },
      {
        category: 'fix',
        title: 'Gear sync from Battle.net',
        description: 'Syncing a character\'s gear from Battle.net failed with an error. It now works for linked characters. If a character still won\'t sync, link it again.',
      },
      {
        category: 'fix',
        title: 'Raid teams that raid on the same night',
        description: 'Deleting a raid team, or moving raids to one, could fail when two raids fell on the same night. Deleting now merges those raids and keeps their attendance and loot. Moving tells you which dates stayed behind.',
      },
      {
        category: 'fix',
        title: 'Gear needs picks you hadn\'t sent',
        description: 'Leaving the page before sending your five gear needs lost your picks. They now stay on your device until you send them.',
      },
    ],
  },
  // Copy signed off 2026-11-11 (04-19). The entry shipped on 2026-11-11, one day
  // after the date below. The date stays: the Discord updates cron keys its
  // once-only post on it (updates:posted:<date-slug>), so changing it after the
  // merge would post the entry a second time.
  {
    date: 'November 10, 2026',
    items: [
      {
        category: 'feature',
        title: 'Discovery lists for WoW Forever',
        description: 'Raiders pick five gear needs in about a minute, with a short question flow that works on a phone. One list covers every Forever raid of the phase, and officers review it as usual.',
      },
      {
        category: 'feature',
        title: 'Loot style presets',
        description: 'Pick Reward attendance, Even rotation or Officers decide when you set up a guild. The score advises, and Fine-tune keeps every setting open if you want to change one.',
      },
      {
        category: 'improvement',
        title: 'Standing and interest on every score',
        description: 'Each score now shows what you bring and how much you want the item, with one plain sentence for each. Totals are unchanged.',
      },
    ],
  },
  {
    date: 'October 28, 2026',
    items: [
      {
        category: 'feature',
        title: 'Lock awarded ranks',
        description: 'A new guild setting, off by default. With it on, when a raider receives an item from their approved loot list, the rank it sat in stays locked to that item for the rest of the tier, so the points it used stay spent. The rest of the list stays editable. Officers release a lock by removing the item, and undoing the award releases it too. Off-spec and roll awards never lock.',
      },
      {
        category: 'improvement',
        title: 'Sync gear from Manage Characters',
        description: 'Characters linked to Battle.net now have a Sync gear button in the edit character window, so gear imported before October 27 can pick up item levels without re-importing.',
      },
    ],
  },
  {
    date: 'October 27, 2026',
    items: [
      {
        category: 'feature',
        title: 'Equipped item level in the candidate panel',
        description: 'Officers who open an item on the master sheet now see an Equipped column: each ranked player\'s item level in the slot that item fills, from their last Battle.net gear sync. Rings and trinkets use the lower of the two slots, and tier tokens match the slot in the token name. It is display only, so Loot Score and rankings are unchanged.',
      },
      {
        category: 'improvement',
        title: 'Gear syncs now record item levels',
        description: 'Syncing or re-linking a character from Battle.net stores the base item level of every equipped piece. Players who have not synced show Not synced until they do, and Mists of Pandaria upgrades are not reflected yet.',
      },
    ],
  },
  {
    date: 'October 5, 2026',
    items: [
      {
        category: 'feature',
        title: 'Discord bot lookups join Premium',
        description: 'The /score and /priority commands in Discord now need LootList+ Premium, and guilds on a free trial have them too. /help, loot announcements and raid summaries stay free for every guild. Officers can upgrade from the sidebar or Guild Settings.',
      },
    ],
  },
  {
    date: 'September 27, 2026',
    items: [
      {
        category: 'feature',
        title: 'WoW Forever guilds',
        description: 'Create a guild for World of Warcraft: Forever. Pick WoW Forever at signup and choose your region and ruleset instead of a realm. Forever raids aren\'t in LootList+ yet, and we\'ll keep updating as we learn more.',
      },
      {
        category: 'fix',
        title: 'Missing Classic raid loot',
        description: 'Tier tokens, trash drops and several boss drops were missing from the Classic raids, including Carapace of the Old God and Ring of the Martyr. They are now in the item picker for every Classic guild, and the AQ40 and Zul\'Gurub tokens list the right classes.',
      },
      {
        category: 'fix',
        title: 'Naxxramas Tier 3 token names',
        description: 'The 24 Desecrated tokens from Naxxramas now show their correct names and the right classes.',
      },
      {
        category: 'fix',
        title: 'Current week missing from raid tracking',
        description: 'In guilds with raid teams, this week\'s raids could be missing when an officer had never picked a team. Officers now start on the guild\'s default team, so the current week shows up.',
      },
      {
        category: 'fix',
        title: 'Attendance stuck at 0 of 0 raids',
        description: 'A raid team with its attendance window set to 0 weeks showed every raider at 0 of 0 raids. Those teams now use the guild\'s window, and team windows must be between 1 and 52 weeks.',
      },
      {
        category: 'fix',
        title: 'Blank logos when creating a guild',
        description: 'The expansion logos on the create a guild page could show up blank. They now load reliably.',
      },
    ],
  },
  {
    date: 'August 25, 2026',
    items: [
      {
        category: 'feature',
        title: 'LootList+ Premium',
        description: 'Run multiple raid teams with separate schedules, attendance, and loot views, and follow every loot award, roster move, and setting change in the officer activity feed. One subscription covers your whole guild: $4.99 a month or $39 a year. Officers can upgrade from the sidebar or guild settings.',
      },
      {
        category: 'improvement',
        title: 'Out of beta',
        description: 'The beta tag is gone. LootList+ has been running real raids for months.',
      },
      {
        category: 'fix',
        title: 'Raid days that refused to be skipped',
        description: 'A rare bug could create two copies of the same raid day, so skipping one left the other showing as active. Existing duplicates are merged, new ones can\'t be created, and the skip button now tells you when it fails.',
      },
      {
        category: 'fix',
        title: 'Broken pages right after an update',
        description: 'If you had LootList+ open while a new version shipped, some pages could fail to load until you refreshed. The app now detects this and reloads itself once automatically.',
      },
    ],
  },
  {
    date: 'July 22, 2026',
    items: [
      {
        category: 'feature',
        title: 'Reset bad luck protection',
        description: 'Clear the BLP your raiders banked while testing the loot system. A hard reset sets an anchor date, so raids before it stop counting and everyone starts from zero. Your loot and attendance history stay intact, and clearing the anchor brings the old values back. Officers set it under bad luck prevention in loot settings.',
      },
      {
        category: 'feature',
        title: 'Reset guild data',
        description: 'Wipe the raid history, attendance, loot awards, and donations left over from testing so every raider starts fresh, while keeping your members, their loot lists, roles, and settings. Choose exactly what to clear. Guild Masters do this from the Danger Zone in guild settings, and it cannot be undone.',
      },
    ],
  },
  {
    date: 'July 21, 2026',
    items: [
      {
        category: 'fix',
        title: 'List the same ring or trinket twice',
        description: 'Rings and trinkets that are not Unique-Equipped can now appear twice on your loot list, since you equip two of each. In TBC that means the three Black Temple rings: Blessed Band of Karabor, Ring of Ancient Knowledge, and Band of Devastation. Previously only one-handed weapons could be listed twice.',
      },
    ],
  },
  {
    date: 'July 16, 2026',
    items: [
      {
        category: 'feature',
        title: 'Discord /help command',
        description: 'Ask questions in your guild\'s Discord with /help and get answers from a searchable knowledge base that grows as officers add to it.',
      },
      {
        category: 'fix',
        title: 'Black Temple, Hyjal, and Sunwell loot',
        description: 'Trash loot now shows for Black Temple and Hyjal Summit, and 15 missing Black Temple and Sunwell Plateau items were added to their loot lists.',
      },
      {
        category: 'fix',
        title: 'WoWSims website gear imports',
        description: 'Importing gear from a WoWSims website export now works. It previously failed with an unknown class error or reported no gear selected.',
      },
      {
        category: 'fix',
        title: 'Warcraft Logs linking for Anniversary guilds',
        description: 'Auto-linking a Warcraft Logs report by date now works for TBC Anniversary and Fresh Classic guilds, which used to return no matching report.',
      },
      {
        category: 'fix',
        title: 'Gargul export keeps new members',
        description: 'The Gargul export no longer drops newly added raiders who are not on a roster yet.',
      },
      {
        category: 'fix',
        title: 'Loot History phase filter',
        description: 'Filter Loot History by content phase from a dropdown, with more reliable results.',
      },
    ],
  },
  {
    date: 'June 23, 2026',
    items: [
      {
        category: 'fix',
        title: 'Serpentshrine Cavern trash loot grouping',
        description: 'Five SSC trash drops (Pendant of the Perilous, Totem of the Maelstrom, Serpentshrine Shuriken, Boots of Courage Unending, and Spyglass of the Hidden Fleet) were listed under Hydross and The Lurker Below. They now sit under Trash where they belong.',
      },
    ],
  },
  {
    date: 'June 1, 2026',
    items: [
      {
        category: 'feature',
        title: 'Per-raider bonuses and penalties',
        description: 'Give a specific raider a bonus or penalty on every item\'s Loot Score. Make it permanent or set it to fall off at the next weekly reset, like a -2 for the week when someone shows up without consumes. Raiders can stack more than one. Set amounts on the Priorities tab, then turn it on under priority systems in loot settings.',
      },
      {
        category: 'improvement',
        title: 'Bad luck protection can cover benched raiders',
        description: 'New per-guild setting counts benched raiders toward bad luck protection. They got sat by the officers, so they keep banking protection on items they ranked even though they couldn\'t roll. Off by default. Turn it on under bad luck prevention in loot settings.',
      },
    ],
  },
  {
    date: 'May 28, 2026',
    items: [
      {
        category: 'feature',
        title: 'Drag-and-drop loot list reordering',
        description: 'Rearrange ranked items by dragging them. You no longer have to delete and re-add an item to fix a slot.',
      },
      {
        category: 'feature',
        title: 'Donations bonus on Loot Score',
        description: 'Officers can credit bank donations as a configurable Loot Score bonus. Set the rules in the Donations tab under loot management.',
      },
      {
        category: 'feature',
        title: 'Discord slash commands',
        description: 'Use /score and /priority in your guild\'s Discord to check your Loot Score, attendance ratio, and next-in-line items without opening the app.',
      },
      {
        category: 'feature',
        title: 'Loot awards posted to Discord',
        description: 'Awarded items now announce to a configurable channel in your guild\'s Discord with the item link, winner, and source.',
      },
      {
        category: 'feature',
        title: 'Bonus raid days',
        description: 'Add one-off raid sessions outside your regular schedule. They appear on raid tracking and feed into attendance.',
      },
      {
        category: 'feature',
        title: 'Per-character role and team',
        description: 'Assign role and raid team per character, not per account. Alt-tanks and split rosters now score correctly, and individual characters can be removed from the guild without touching the rest.',
      },
      {
        category: 'feature',
        title: 'Team-aware attendance scoring',
        description: 'Master sheet, overview, attendance grid, addon export, and Discord /score now compute attendance per raid team instead of pooling all raid days.',
      },
      {
        category: 'improvement',
        title: 'Big performance pass',
        description: 'The overview, loot list, master sheet, loot management, attendance, profile and submissions pages all load noticeably faster.',
      },
      {
        category: 'improvement',
        title: 'Reset week excluded from attendance',
        description: 'The in-progress reset week no longer counts toward your attendance score, so prio doesn\'t shuffle mid-raid on reset day.',
      },
      {
        category: 'improvement',
        title: 'Late penalty applies in all attendance modes',
        description: 'Late raids now reduce attendance credit under linear and breakpoint modes, not just the legacy mode.',
      },
      {
        category: 'improvement',
        title: 'Raid tracking week headers',
        description: 'Week headers show a date range, a "This week" or "Last week" tag, and a raid, attendance and loot summary. The top 2 weeks open by default, and actions for each raid moved into a menu. The Import button shows a spinner while it prepares.',
      },
      {
        category: 'improvement',
        title: 'Number-key shortcuts in attendance grid',
        description: 'Hover any cell and press 1-5 to set the status.',
      },
      {
        category: 'improvement',
        title: 'Alts always visible in member manager',
        description: 'Alts now have their own rows instead of being tucked under a main. The toolbar stays at the top and alts are collapsed by default.',
      },
      {
        category: 'improvement',
        title: 'Complete data for large guilds',
        description: 'Attendance, master sheet, overview, dashboard and loot management stopped reading after 1000 rows, so large guilds were missing data. They now load everything.',
      },
      {
        category: 'improvement',
        title: 'Bosses ordered by pull progression',
        description: 'WotLK, Cataclysm, and MoP raids now list bosses in the order most guilds clear them, not alphabetically.',
      },
      {
        category: 'improvement',
        title: 'Item dropdown stays on screen',
        description: 'Item search dropdowns near the bottom of the page now open upward instead of getting cut off.',
      },
      {
        category: 'improvement',
        title: 'Report bugs from Discord',
        description: 'React with 🐛 or 💡 to any message in the LootList+ Discord and the bot files a GitHub issue with a thread link. It also stamps (FIXED) or (CLOSED) on the thread title when the issue ships.',
      },
      {
        category: 'fix',
        title: 'Best-rank wins on Overview',
        description: 'When the same item appears at two ranks on your loot list, the Overview now picks the higher rank for "next in line" instead of the lower one.',
      },
      {
        category: 'fix',
        title: 'Item classifications under custom role names',
        description: 'Editing item classifications no longer fails for officers whose role name was customized away from the default.',
      },
      {
        category: 'fix',
        title: 'Tier 16 Heroic tokens cost an allocation point',
        description: 'Heroic Siege of Orgrimmar tier tokens are now Limited, matching the rest of the tier 16 ruleset.',
      },
      {
        category: 'fix',
        title: 'Tier token class coverage',
        description: 'Backfilled missing class assignments on Wrath T8 Wayward, T9 Regalia, Death Knight Vanquisher, Monk Protector, and several MoP Int/Agi specs. If a token wasn\'t showing up for your class, it should now.',
      },
      {
        category: 'fix',
        title: 'Wildfury Greatstaff source',
        description: 'No longer appears in both SSC and TK, just where it actually drops.',
      },
      {
        category: 'fix',
        title: 'Discord connection status',
        description: 'The guild Discord link now shows whether it is connected, and lets you reconnect if the sign-in drops partway through.',
      },
    ],
  },
  {
    date: 'May 18, 2026',
    items: [
      {
        category: 'feature',
        title: 'Guild recruitment blog post',
        description: '"How to Recruit for Your WoW Guild" is live on the blog.',
      },
      {
        category: 'improvement',
        title: 'Class-colored submission DMs',
        description: 'Discord submission notifications are now colored by the submitter\'s class, for both the raider\'s receipt and the officer alert.',
      },
      {
        category: 'improvement',
        title: 'Submission alerts follow the permission',
        description: 'Anyone with the manage submissions permission now gets pinged for new submissions, not just Officers and Guild Masters.',
      },
      {
        category: 'improvement',
        title: 'More Warcraft Logs URL formats',
        description: 'Paste your guild\'s profile, reports list, calendar, or ID page from WCL and we\'ll link the matching report. The error message is also clearer when a URL can\'t be read.',
      },
      {
        category: 'improvement',
        title: 'Attendance window respects expansion start',
        description: 'Attendance ratios now begin counting from each expansion\'s raid start date, so seasons that have just launched don\'t show stale numbers.',
      },
      {
        category: 'improvement',
        title: 'Award decisions in the audit log',
        description: 'Each loot award is now recorded in the audit log with the details behind the decision, so you can review exactly what was awarded.',
      },
      {
        category: 'fix',
        title: 'Stable pagination',
        description: 'Tables no longer shuffle rows when you change pages.',
      },
      {
        category: 'fix',
        title: 'Item counts on submissions and history',
        description: 'Submissions and master sheet history now show the correct item counts. Some views were previously displaying 0 or wrong totals.',
      },
      {
        category: 'fix',
        title: 'Master sheet capacity and orphans',
        description: 'Master sheet no longer drops raiders past 1000 items or hides raiders whose submissions referenced removed characters.',
      },
      {
        category: 'fix',
        title: 'Loot pill overlap on raid tracking',
        description: 'Long lists of inline loot pills are now capped so they no longer overlap other content on the raid tracking page.',
      },
      {
        category: 'fix',
        title: 'Auto-reject submissions for removed characters',
        description: 'When a character is removed from your active raid roster, their pending submissions are now auto-rejected instead of staying stuck in review.',
      },
      {
        category: 'fix',
        title: 'Twinblade of the Phoenix slot',
        description: 'Now correctly listed as a two-handed weapon. It was showing as one-handed in TBC loot lists.',
      },
    ],
  },
  {
    date: 'May 13, 2026',
    items: [
      {
        category: 'feature',
        title: 'Configurable bracket limits',
        description: 'Officers can now customize allocation point caps, token limits, and per-category restrictions for each loot list bracket. Defaults still match the standard 50-39 ranking system.',
      },
      {
        category: 'feature',
        title: 'Auto-promote trial members',
        description: 'Turn on "new members start as trial" in guild settings and members automatically promote to full status when their trial period ends.',
      },
      {
        category: 'feature',
        title: 'Two new blog posts',
        description: '"How to Run Loot Without a Spreadsheet" and "How to Handle Loot Drama Without Losing Raiders" are live on the blog.',
      },
      {
        category: 'improvement',
        title: 'Auto-save loot settings',
        description: 'Phase deadlines, raid tier toggles, and loot rules now save as you change them. The save status moved into the modal header.',
      },
      {
        category: 'improvement',
        title: 'Audit log redesigned',
        description: 'The audit log is now an activity feed, with related events grouped together.',
      },
      {
        category: 'improvement',
        title: 'Onboarding updates',
        description: 'The welcome screen is redesigned, the setup guide steps are clearer, and closing the first-character window now works correctly.',
      },
      {
        category: 'improvement',
        title: 'Smoother loading states',
        description: 'Pages now show their layout while data loads, instead of a logo spinner.',
      },
      {
        category: 'improvement',
        title: 'Separate submission permission',
        description: 'Manage submissions is now a separate permission from manage loot. Officers can review submissions without getting access to settings and roster management.',
      },
      {
        category: 'improvement',
        title: 'Sidebar updates',
        description: 'Give feedback moved from a floating button to the sidebar. The sidebar also fades at the bottom when there is more to scroll to.',
      },
      {
        category: 'improvement',
        title: 'Faster page loads',
        description: 'Pages make fewer sign-in checks, and team and role changes show up right away.',
      },
      {
        category: 'fix',
        title: 'Trial penalty missing on master sheet',
        description: 'Trial penalties were being left out because of a permissions bug, so trial members showed inflated scores. They are now applied everywhere.',
      },
      {
        category: 'fix',
        title: 'Off-spec bracket items',
        description: 'The off-spec bracket now shows all items your class can equip, not just a filtered subset.',
      },
      {
        category: 'fix',
        title: 'Submission item counts',
        description: 'Loot submissions occasionally showed 0 items in large guilds. Counts now load correctly whatever the size.',
      },
      {
        category: 'fix',
        title: 'Deadline timezone drift',
        description: 'Setting a phase deadline could shift the displayed date by a day in some timezones. Now stored and shown consistently.',
      },
      {
        category: 'fix',
        title: 'Custom role permissions',
        description: 'Renaming a custom role now updates it everywhere it appears, and a missing default role no longer locks members out.',
      },
      {
        category: 'fix',
        title: 'Roster management for non-officers',
        description: 'Members with the manage roster permission can now add and remove characters from the guild, not just officers.',
      },
      {
        category: 'fix',
        title: 'Modal layout fixes',
        description: 'Modal backdrops cover the whole screen even when content scrolls, and the table header in the submission detail modal stays in place.',
      },
    ],
  },
  {
    date: 'May 5, 2026',
    items: [
      {
        category: 'feature',
        title: 'Filter loot submissions by raid team',
        description: 'Officers can now filter the Loot Submissions page by raid team, so you only see submissions from the team you manage.',
      },
      {
        category: 'feature',
        title: 'Permissions per officer',
        description: 'Guild Masters can now assign specific permissions to officers (manage loot, attendance, roster, settings) instead of all-or-nothing access.',
      },
      {
        category: 'feature',
        title: 'Reserve run management from the join page',
        description: 'Reserve run creators can now manage submissions, toggle visibility, and update settings directly from the join page without leaving it.',
      },
      {
        category: 'improvement',
        title: 'Any guild member can create reserve runs',
        description: 'Reserve runs are no longer restricted to officers. Any member can create and manage their own runs.',
      },
      {
        category: 'improvement',
        title: 'Missed raid dates on the overview',
        description: 'Your attendance widget now shows which specific raids you missed, with dates and reasons (absent, late, excused).',
      },
      {
        category: 'improvement',
        title: 'Revamped member list',
        description: 'The guild members list now includes search, sorting, class icons, and raid team assignments for easier management.',
      },
      {
        category: 'improvement',
        title: 'Reserve join page auto-refreshes',
        description: 'The reserve join page now checks for new submissions every 15 seconds, so you see updates without refreshing.',
      },
      {
        category: 'improvement',
        title: 'Small visual fixes',
        description: 'Smoother modal animations, headings that wrap evenly, and score digits that line up in columns.',
      },
    ],
  },
  {
    date: 'April 28, 2026',
    items: [
      {
        category: 'feature',
        title: 'Crafting materials in loot tables',
        description: 'Raid loot tables now include crafting materials so you can rank them on your loot list alongside gear.',
      },
      {
        category: 'feature',
        title: 'Dual-wield weapon listing',
        description: 'Classes that can dual-wield can now list the same one-handed weapon twice on their loot list.',
      },
      {
        category: 'feature',
        title: 'Score breakdown for all members',
        description: 'Click any member\'s score on the Master Sheet to see a full breakdown, not just your own. Gap explanations show how far each player is from the one above.',
      },
      {
        category: 'improvement',
        title: 'Faster page loads across the app',
        description: 'Pages across the app load faster, especially the loot list, loot settings and dashboard.',
      },
      {
        category: 'improvement',
        title: 'Faster landing page',
        description: 'Landing page images went from 21MB to 3.7MB, so the first load is much quicker.',
      },
      {
        category: 'improvement',
        title: 'Reserve run creation wizard',
        description: 'Creating a reserve run is now a step-by-step wizard with defaults filled in, instead of a single long form.',
      },
      {
        category: 'improvement',
        title: 'Gargul SoftRes export',
        description: 'Reserve run exports now use the real Gargul SoftRes format for direct addon import.',
      },
      {
        category: 'fix',
        title: 'Auth redirect loop resolved',
        description: 'Old sign-in cookies could cause a login redirect loop. Sessions now clean up correctly across devices.',
      },
      {
        category: 'fix',
        title: 'Reserve submission reliability',
        description: 'Reserve submissions were failing for some users. They now save.',
      },
      {
        category: 'fix',
        title: 'Attendance import no longer deletes no-shows',
        description: 'Importing loot-only data for a raid no longer wipes existing no-show attendance records.',
      },
      {
        category: 'fix',
        title: 'Login button visible on mobile',
        description: 'The login button on the landing page is now visible on small screens.',
      },
    ],
  },
  {
    date: 'April 9, 2026',
    items: [
      {
        category: 'feature',
        title: 'Reserve runs',
        description: 'Create soft reserve runs for any raid, share a public link, and players reserve items without needing a LootList+ account. Includes per-item caps, class restrictions, hard reserves, Gargul and WeakAura exports, CSV, audit log, and a raid leader token so co-leaders can lock and award without full officer access.',
      },
      {
        category: 'feature',
        title: 'Logged-in users auto-fill their reserves',
        description: 'If you have a character in the run\'s guild, the reserve form pre-selects it with class color and spec. Pick "+ Use a different character" in the dropdown to submit as a guest alt that isn\'t tracked in LootList+.',
      },
      {
        category: 'feature',
        title: 'Reserve links unfurl in Discord',
        description: 'Pasting a reserve share link in Discord now shows the raid icon, guild name, raid time, and lock status as a link preview.',
      },
      {
        category: 'feature',
        title: 'Locked reserve board',
        description: 'When a run locks, the public page switches to a reserve board grouped by item, most contested first, with awards shown in place. A "By player" toggle keeps the old view, and your own submission is highlighted in both.',
      },
      {
        category: 'improvement',
        title: 'Award flow upgrades',
        description: 'The Item Candidate modal now has keyboard shortcuts, a top-2 comparison card, inline score explanations, award notes, and BLP status. Recent awards can be undone from a toast, and the award button is now primary and visible on hover.',
      },
      {
        category: 'improvement',
        title: 'Master Sheet tied and gap indicators',
        description: 'Tied scores show a dice badge on every tied candidate, and the table now shows how far each player is from the next one above them. Both work on the mobile card view too.',
      },
      {
        category: 'improvement',
        title: 'Overview page redesign',
        description: 'The overview now leads with your next-in-line item, current Loot Score, and upcoming raid night.',
      },
      {
        category: 'improvement',
        title: 'Item priorities now add points directly',
        description: 'Guild item priorities now add points straight to the Loot Score instead of acting as a separate tiebreaker, so officers can see how much weight they are applying.',
      },
      {
        category: 'improvement',
        title: 'Faster landing page on mobile',
        description: 'The landing page loads much faster on phones.',
      },
      {
        category: 'improvement',
        title: 'Security updates',
        description: 'We updated the framework LootList+ runs on, closed 12 code-scanning alerts, fixed every known dependency vulnerability, and added a responsible disclosure policy.',
      },
      {
        category: 'fix',
        title: 'Attendance correctness fixes',
        description: 'Attendance is capped at 100% so fill-ins can\'t go over it, raid event dates no longer drift between timezones, and the tracked raids count matches the overview.',
      },
    ],
  },
  {
    date: 'April 3, 2026',
    items: [
      {
        category: 'improvement',
        title: 'Landing page items',
        description: 'Floating items now react to your mouse, click to interact with them, and stay contained on ultra-wide monitors. Items updated to iconic WoW legendaries.',
      },
      {
        category: 'feature',
        title: 'New blog post: DKP Is Dead',
        description: 'What Classic guilds are running instead of DKP in 2026, and why more of them are moving to priority lists.',
      },
    ],
  },
  {
    date: 'April 1, 2026',
    items: [
      {
        category: 'feature',
        title: 'Personalized greetings',
        description: 'The overview greeting now adapts to your faction, class, and time of day. Horde players see Horde greetings, Alliance see Alliance, and your class gets its own lines too.',
      },
      {
        category: 'feature',
        title: 'Boss quotes on the Master Sheet',
        description: 'Expanding a boss section now shows an iconic quote from that boss. Over 100 quotes from Classic through Mists of Pandaria.',
      },
      {
        category: 'feature',
        title: 'Loot award glow',
        description: 'Newly awarded items in loot history now glow briefly when they first appear.',
      },
      {
        category: 'feature',
        title: 'Tied score indicator',
        description: 'When players have the same Loot Score on the Master Sheet, a dice icon now appears next to their score.',
      },
      {
        category: 'improvement',
        title: 'Hearthstone logout',
        description: 'Logging out now shows a hearthstone cast bar instead of a generic loading spinner.',
      },
      {
        category: 'improvement',
        title: 'Dynamic overview subtitle',
        description: 'The overview subtitle now shows upcoming raid nights, Loot List deadlines, pending reviews, or your #1 priority item.',
      },
      {
        category: 'improvement',
        title: 'Help page tips',
        description: 'The help page now shows a random loading-screen-style tip about LootList+ features below the search bar.',
      },
      {
        category: 'improvement',
        title: 'Better empty states and toast messages',
        description: 'Empty states and success notifications across the app now tell you what to do next.',
      },
      {
        category: 'improvement',
        title: 'Landing page redesign',
        description: 'The landing page has a new layout, animations, and feature previews you can click through.',
      },
      {
        category: 'improvement',
        title: 'Faster page loading',
        description: 'The app layout now appears right away while your data loads, instead of a fullscreen spinner.',
      },
      {
        category: 'feature',
        title: 'Hidden surprises',
        description: 'We hid a few things around the app for you to find.',
      },
      {
        category: 'fix',
        title: 'Multi-device logout fixed',
        description: 'Logging out on one device no longer causes auth errors on other devices. Sessions are now properly cleaned up.',
      },
      {
        category: 'fix',
        title: 'Character switching fully reloads page data',
        description: 'Switching characters now reloads all the data on the page, the same way switching guilds does.',
      },
    ],
  },
  {
    date: 'March 30, 2026',
    items: [
      {
        category: 'fix',
        title: 'Candidate comparison shows correct recent awards',
        description: 'The "Recent awards" section in the item comparison modal was showing random recent loot. It now shows awards for the item you opened.',
      },
      {
        category: 'fix',
        title: 'Navigation stays fresh after updates',
        description: 'Clicking between pages after a site update no longer shows old or broken content. The app spots the new version and refreshes itself.',
      },
    ],
  },
  {
    date: 'March 29, 2026',
    items: [
      {
        category: 'fix',
        title: 'Bad luck protection now works',
        description: 'BLP was only updating from one of the seven ways to award loot. Now every loot award raises BLP for non-winners and resets it for the winner.',
      },
      {
        category: 'improvement',
        title: 'BLP display clarified',
        description: 'BLP no longer appears as one number in the score breakdown, because it is tracked per item. It now shows on each item in your "Next in line" section.',
      },
      {
        category: 'improvement',
        title: 'Help center updated',
        description: 'New FAQ articles for "What is Bad Luck Protection?" and "Why can\'t I select an item?" plus updated articles covering Raid Mode, excused absences, priorities, and more.',
      },
      {
        category: 'improvement',
        title: 'Comma and semicolon attendance import',
        description: 'Paste attendance names separated by commas, semicolons, or one per line. Previously only newlines worked despite the placeholder saying otherwise.',
      },
      {
        category: 'fix',
        title: 'Shamans blocked from Mail items',
        description: 'Items with "gauntlets" in the name were incorrectly classified as Plate armor, preventing Mail-wearing classes from selecting them.',
      },
      {
        category: 'fix',
        title: 'Navigation breaking after overnight tab',
        description: 'Leaving the app open in a background tab overnight no longer requires a hard refresh. The app now detects expired sessions and redirects to login automatically.',
      },
      {
        category: 'fix',
        title: 'Rejecting a never-approved resubmission',
        description: 'Officers could not reject a list that was edited and resubmitted before first approval. Now falls back to a normal rejection instead of showing "No snapshot found."',
      },
      {
        category: 'fix',
        title: 'Wildfury Greatstaff boss fix',
        description: 'Moved from Leotheras the Blind to Trash drops where it belongs.',
      },
      {
        category: 'improvement',
        title: 'Faster page loads',
        description: 'Overview and Loot Management pages load faster. Stats and character card render immediately while score insights load in the background.',
      },
    ],
  },
  {
    date: 'March 27, 2026',
    items: [
      {
        category: 'feature',
        title: 'Item candidate comparison',
        description: 'Officers can click any item on the Master Sheet to see all ranked candidates with full score breakdowns, eligibility badges, priority rules, and recent award history.',
      },
      {
        category: 'feature',
        title: 'Raid mode',
        description: 'New compact view on the Master Sheet for use during raids. Searchable item list with top 3 candidates per item. Click to open the full comparison.',
      },
      {
        category: 'feature',
        title: 'Setup guide for new guilds',
        description: 'Officers see a 5-step progress tracker on the Overview page that auto-checks as you invite raiders, set raid days, get loot lists, and log your first raid.',
      },
      {
        category: 'improvement',
        title: 'Role-aware onboarding',
        description: 'The welcome tutorial now shows different content for officers (admin checklist) and raiders (how to submit your first loot list).',
      },
      {
        category: 'improvement',
        title: 'Smarter empty states',
        description: 'Empty Master Sheet and Loot List pages now show role-specific guidance. Officers see "check submissions," raiders see "create my loot list."',
      },
      {
        category: 'fix',
        title: 'Audit log search accuracy',
        description: 'Search was matching unrelated logs when any character name appeared in results. Now matches only the specific log entry. Search window also increased from 200 to 2000 entries.',
      },
      {
        category: 'fix',
        title: 'Priority list showing only your own character',
        description: 'The individual raiders dropdown in loot management only showed the current user. Now shows all guild members.',
      },
      {
        category: 'fix',
        title: 'Date handling corrections',
        description: 'Fixed a timezone issue where loot award dates could shift by one day for users in US timezones.',
      },
    ],
  },
  {
    date: 'March 25, 2026',
    items: [
      {
        category: 'feature',
        title: 'Officer diagnostic tool',
        description: 'Officers can now check a raider\'s data to troubleshoot a score: character info, submission status, attendance records, and the computed score.',
      },
      {
        category: 'feature',
        title: 'Score breakdown on Master Sheet',
        description: 'Officers can click any raider on the Master Sheet to see a full breakdown of how their Loot Score was calculated, including ranking, attendance, and modifiers.',
      },
      {
        category: 'improvement',
        title: 'Priorities tab search',
        description: 'The search bar on the Priorities tab no longer disappears, and now includes a clear button.',
      },
      {
        category: 'fix',
        title: 'Attendance score showing 0 for some raiders',
        description: 'Your own attendance score could show 0 even when the guild table showed the correct value. Both now use the same calculation.',
      },
      {
        category: 'fix',
        title: 'Attendance calculation for new members',
        description: 'The "fair" new member mode wasn\'t using your join date, counting raids from before you joined against your attendance. Fixed.',
      },
      {
        category: 'fix',
        title: 'Loot settings not saving',
        description: 'Phase deadlines, raid tier toggles, and loot item changes weren\'t persisting due to a permissions issue. All fixed.',
      },
      {
        category: 'fix',
        title: 'Guild owner role editing',
        description: 'Guild owners couldn\'t edit their own role name or position. Now works correctly.',
      },
    ],
  },
  {
    date: 'March 21, 2026',
    items: [
      {
        category: 'feature',
        title: 'Excused absences',
        description: 'Officers can now mark raiders as excused for a raid. That raid is left out of their attendance, so it won\'t hurt their Loot Score.',
      },
      {
        category: 'feature',
        title: 'Attendance points override',
        description: 'Officers can set a manual points override on any attendance record, replacing the calculated value for that raid.',
      },
      {
        category: 'feature',
        title: 'Setup checklist for new guilds',
        description: 'New guild officers see a progress checklist on the overview page showing what to set up: expansion, raid schedule, loot settings, roster, and first raid.',
      },
      {
        category: 'feature',
        title: 'First-time loot list guidance',
        description: 'Raiders who haven\'t ranked any items yet see a banner explaining how to start their loot list.',
      },
      {
        category: 'improvement',
        title: 'Class filtering by expansion',
        description: 'Character creation now only shows classes available in your guild\'s active expansion. No more Death Knights in Classic.',
      },
      {
        category: 'improvement',
        title: 'Guild creation without leaving the page',
        description: 'Creating a new guild now opens a modal instead of navigating to a separate page.',
      },
      {
        category: 'improvement',
        title: 'Faster page loads',
        description: 'Pages load faster, and move around less while they do.',
      },
      {
        category: 'fix',
        title: 'Master Sheet sorting',
        description: 'Summary view now correctly sorts players by highest item rank, and collapsed groups show the right top entries.',
      },
      {
        category: 'fix',
        title: 'Sheet import column warnings',
        description: 'Import now warns when Item #1 or Item #2 columns are completely empty, catching misconfigured spreadsheets before they cause blank lists.',
      },
      {
        category: 'fix',
        title: 'Submission diff accuracy',
        description: 'The "what changed" comparison on resubmissions now correctly snapshots the list at approval time, not at resubmission time.',
      },
    ],
  },
  {
    date: 'March 18, 2026',
    items: [
      {
        category: 'feature',
        title: 'Resubmission review for officers',
        description: 'When a raider resubmits their loot list, officers now see "Approve changes" and "Reject changes" buttons. Rejecting reverts the list to its previously approved state.',
      },
      {
        category: 'feature',
        title: 'New help articles',
        description: 'Added FAQs for how to record loot awards (Gargul or manual import) and how to create loot lists for new phases.',
      },
      {
        category: 'fix',
        title: 'Cleared loot list reappearing',
        description: 'Fixed a bug where clearing all rankings from a loot list (especially after a WowSims import) would repopulate the deleted list on refresh.',
      },
      {
        category: 'fix',
        title: 'Tooltip positioning',
        description: 'Info tooltips no longer appear offset from their icon when the page or table is scrolled.',
      },
      {
        category: 'improvement',
        title: 'Loot management pagination',
        description: 'The item list now scrolls to the top when changing pages, and the pagination bar takes up less space.',
      },
      {
        category: 'fix',
        title: 'Guild creation and permissions',
        description: 'Fixed guild creation failing when Discord auto-verification was missing, and fixed officer permissions when the membership record was out of sync.',
      },
    ],
  },
  {
    date: 'March 15, 2026',
    items: [
      {
        category: 'feature',
        title: 'Remove items from approved loot lists',
        description: 'Officers can now remove individual items from a raider\'s approved loot list without requiring a full resubmission.',
      },
      {
        category: 'improvement',
        title: 'Mobile layout fixes',
        description: 'Fixed guild cards overlapping on the profile page, improved overview page for smaller screens, and prevented background scrolling when modals are open (including iOS).',
      },
      {
        category: 'improvement',
        title: 'Faster page loads',
        description: 'Pages load faster, and move around less while they do.',
      },
      {
        category: 'improvement',
        title: 'Cleaner Master Sheet ranks',
        description: 'Simplified rank display in the Master Sheet summary view.',
      },
    ],
  },
  {
    date: 'March 11, 2026',
    items: [
      {
        category: 'fix',
        title: 'Raid tracking reliability',
        description: 'Fixed attendance entered on the raid tracking page not appearing on the attendance page. Resolved an issue where the first scheduled raid day of the week could disappear from both pages.',
      },
      {
        category: 'improvement',
        title: 'Guardian conversion banner',
        description: 'The officer banner now lists unconverted Feral Druids by name with quick actions to convert or dismiss each one.',
      },
    ],
  },
  {
    date: 'March 10, 2026',
    items: [
      {
        category: 'feature',
        title: 'Role-based score modifiers',
        description: 'Officers can assign score bonuses or penalties by role (tank, healer, physical DPS, caster DPS), for example to attract a role you\'re short on.',
      },
      {
        category: 'feature',
        title: 'Guardian Druid',
        description: 'Guardian is now a separate spec from Feral. Existing Feral Druids are prompted to choose between DPS (Feral) and Tank (Guardian).',
      },
      {
        category: 'feature',
        title: 'Death Knight and Monk',
        description: 'Full class and spec support for WotLK and MoP expansions.',
      },
      {
        category: 'improvement',
        title: 'Faster page loads',
        description: 'The raid tracking page and item icons load faster.',
      },
      {
        category: 'improvement',
        title: 'Full loot in Discord summaries',
        description: 'Raid summaries posted to Discord now show all awarded items instead of truncating.',
      },
      {
        category: 'fix',
        title: 'Master Sheet accuracy',
        description: 'Fixed awarded items not being removed from the sheet, and the wrong entry being removed when the same item appeared at multiple ranks.',
      },
      {
        category: 'fix',
        title: 'Guild settings region',
        description: 'Fixed realm region reverting to US when saving other guild settings.',
      },
      {
        category: 'fix',
        title: 'Overview filtering',
        description: 'Fixed awarded items still appearing in "Next in line" across tiers.',
      },
      {
        category: 'fix',
        title: 'Stale data on guild switch',
        description: 'Switching between guilds no longer shows leftover data from the previous guild.',
      },
    ],
  },
  {
    date: 'March 9, 2026',
    items: [
      {
        category: 'feature',
        title: 'Cataclysm and Mists of Pandaria',
        description: 'Full loot data for both expansions. 978 items across 5 Cata raids and 1,705 items across 5 MoP raids.',
      },
      {
        category: 'feature',
        title: 'Character aliases',
        description: 'Map alternate names (alts, name changes) so imported attendance and loot go to the right member. If a name doesn\'t match, the import asks you who it is.',
      },
      {
        category: 'improvement',
        title: 'Boss and tier icons',
        description: 'Added boss portraits and raid tier icons for WotLK, Cataclysm and Mists of Pandaria.',
      },
      {
        category: 'improvement',
        title: 'Karazhan loot data',
        description: 'Added 19 missing items from Karazhan.',
      },
      {
        category: 'fix',
        title: 'Date fixes',
        description: 'Fixed 12 timezone bugs that caused dates to shift by a day in US timezones.',
      },
      {
        category: 'fix',
        title: 'Loot history reliability',
        description: 'Fixed loot history and Master Sheet showing zero results for some guilds.',
      },
      {
        category: 'fix',
        title: 'Officer data writes',
        description: 'Attendance, signups and loot imports were failing for officers without an error. They now save.',
      },
      {
        category: 'fix',
        title: 'Onboarding modal in Firefox',
        description: 'Fixed the close button being unclickable in Firefox.',
      },
    ],
  },
  {
    date: 'March 8, 2026',
    items: [
      {
        category: 'feature',
        title: 'Wrath of the Lich King',
        description: 'Full loot data for all 5 phases, from Naxxramas through Ruby Sanctum. 1,353 items across 8 raids.',
      },
      {
        category: 'feature',
        title: 'Submission diff tracking',
        description: 'Officers can see exactly what changed when a raider resubmits their loot list. Added items, removed items and rank changes are highlighted.',
      },
      {
        category: 'improvement',
        title: 'Loot submissions grouped by phase',
        description: 'Pending submissions are now organized by phase group with raid icons for easier review.',
      },
      {
        category: 'fix',
        title: 'Attendance scores for imported raids',
        description: 'Members with retroactively imported attendance now get proper credit. Fair mode no longer ignores raids that happened before a member joined the app.',
      },
      {
        category: 'fix',
        title: 'Loot history loading',
        description: 'Fixed an issue where the loot history tab showed zero results despite imported loot existing.',
      },
      {
        category: 'fix',
        title: 'Item slot swap on submissions',
        description: 'Fixed items in the same rank appearing flip-flopped (Item #1 and #2 swapped) when officers reviewed a submission.',
      },
    ],
  },
  {
    date: 'February 28, 2026',
    items: [
      {
        category: 'feature',
        title: 'First character prompt',
        description: 'New guild members without a character now see a creation modal automatically on first login.',
      },
      {
        category: 'fix',
        title: 'TBC loot data overhaul',
        description: 'Fixed 10 incorrect item tooltips across SSC and TK, removed encounter-phase weapons that aren\'t real drops, and verified all P3-P5 items.',
      },
      {
        category: 'fix',
        title: 'Loot history access',
        description: 'Fixed an issue where new guild members couldn\'t view loot history.',
      },
      {
        category: 'fix',
        title: 'Guild settings reliability',
        description: 'Officer changes to guild settings now save consistently.',
      },
      {
        category: 'fix',
        title: 'Item classification permissions',
        description: 'Guild creators can now manage item classifications without needing an explicit officer role.',
      },
    ],
  },
  {
    date: 'February 27, 2026',
    items: [
      {
        category: 'feature',
        title: 'Invite code join flow',
        description: 'Invite links now show a guild preview on the login page. Sign in with Discord and you\'re in.',
      },
      {
        category: 'feature',
        title: 'Info tooltips',
        description: 'Hover over score components, brackets and stats for quick explanations of how they work.',
      },
      {
        category: 'feature',
        title: 'Help center glossary',
        description: 'Quick definitions for common terms like Loot Score, BLP and allocation points.',
      },
      {
        category: 'feature',
        title: 'Warcraft Logs integration',
        description: 'Link your guild\'s WCL page to auto-attach reports to raid summaries.',
      },
      {
        category: 'improvement',
        title: 'Guild Master promotion safety',
        description: 'Promoting to Guild Master now shows a confirmation and automatically demotes the current GM to Officer.',
      },
      {
        category: 'improvement',
        title: 'Smarter raid tracking dates',
        description: 'New guilds no longer see phantom weeks from before the guild was created.',
      },
      {
        category: 'improvement',
        title: 'Invite code management',
        description: 'Generate codes in a modal, remove codes with one click, and see status badges for expired or maxed-out codes.',
      },
      {
        category: 'fix',
        title: 'Loot list resubmission',
        description: 'The submit button no longer gets stuck after auto-save. Changes are properly detected for resubmission.',
      },
      {
        category: 'fix',
        title: 'Battle.net character import',
        description: 'Characters imported from Battle.net are now correctly created as mains instead of alts.',
      },
      {
        category: 'fix',
        title: 'Login page stability',
        description: 'Fixed a page flickering issue that affected users across all browsers.',
      },
      {
        category: 'fix',
        title: 'Guild icon display',
        description: 'Discord server icons now load correctly for new guilds.',
      },
    ],
  },
  {
    date: 'February 17, 2026',
    items: [
      {
        category: 'feature',
        title: 'Loot Council items',
        description: 'Officers can mark items as Loot Council. LC items are visible on the master sheet and loot list but cannot be ranked by raiders.',
      },
      {
        category: 'feature',
        title: 'Dashboard insight widgets',
        description: 'New overview widgets for score breakdown, attendance, trial progress, upcoming raids and competition on your items.',
      },
      {
        category: 'feature',
        title: 'Attendance trend sparkline',
        description: 'A mini chart in the attendance widget showing your weekly attendance over the last 8 weeks.',
      },
      {
        category: 'feature',
        title: 'BLP highlights on priority items',
        description: 'See your Bad Luck Protection bonus directly on each priority item.',
      },
      {
        category: 'feature',
        title: 'Low-competition callout',
        description: 'See which items on your list have little or no competition.',
      },
      {
        category: 'improvement',
        title: 'Loot efficiency stat',
        description: 'The "Recently received" section now shows how many items you\'ve won out of your total list.',
      },
      {
        category: 'improvement',
        title: 'Simplified raid attendance UI',
        description: 'Attendance tracking now uses a checkbox with status cycle instead of separate controls.',
      },
    ],
  },
  {
    date: 'February 11, 2026',
    items: [
      {
        category: 'feature',
        title: 'Officer DM notifications',
        description: 'Officers now receive a Discord DM when a raider submits or resubmits their loot list.',
      },
      {
        category: 'feature',
        title: 'Automatic Discord update posts',
        description: 'App updates are now automatically posted to the LootList+ Discord on each deploy.',
      },
      {
        category: 'improvement',
        title: 'Redesigned sign-in page',
        description: 'New split-layout login page with a cleaner look.',
      },
      {
        category: 'improvement',
        title: 'Faster member management',
        description: 'Promoting, demoting and removing members now updates instantly.',
      },
      {
        category: 'fix',
        title: 'Officer notification reliability',
        description: 'Officer notifications were sometimes not sent for submissions from non-officers. They now go out.',
      },
    ],
  },
  {
    date: 'February 2, 2026',
    items: [
      {
        category: 'feature',
        title: 'Accent color customization',
        description: 'Pick an accent color from the WoW item quality colors (Legendary, Epic, Rare and more).',
      },
      {
        category: 'feature',
        title: 'Trial/probation system',
        description: 'Track new guild members with automatic score penalties that decay over time.',
      },
      {
        category: 'feature',
        title: 'Loot history tracking',
        description: 'Record who received loot and when.',
      },
      {
        category: 'improvement',
        title: 'Timezone support for deadlines',
        description: 'Submission deadlines now respect your guild timezone setting.',
      },
      {
        category: 'improvement',
        title: 'Per-expansion raid schedules',
        description: 'Configure different raid days for each expansion your guild is playing.',
      },
      {
        category: 'improvement',
        title: 'Simplified admin navigation',
        description: 'The admin menu went from 7 items to 3.',
      },
    ],
  },
  {
    date: 'February 1, 2026',
    items: [
      {
        category: 'feature',
        title: 'Audit log for officers',
        description: 'See every loot award and admin action in your guild.',
      },
    ],
  },
  {
    date: 'January 31, 2026',
    items: [
      {
        category: 'improvement',
        title: 'Multiple WowSims export formats',
        description: 'Import gear from various WowSims export formats.',
      },
      {
        category: 'fix',
        title: 'Loot submission deletion',
        description: 'Fixed an issue where deleting loot submissions was not working.',
      },
      {
        category: 'fix',
        title: 'Security audit fixes',
        description: 'Fixed the issues found in our database security audit.',
      },
    ],
  },
  {
    date: 'January 30, 2026',
    items: [
      {
        category: 'feature',
        title: 'BIS import',
        description: 'Import your Best in Slot list directly into your loot list.',
      },
      {
        category: 'feature',
        title: 'Class proficiency filtering',
        description: 'Filter loot items by which classes can use them.',
      },
      {
        category: 'feature',
        title: 'Community consensus indicator',
        description: 'See how other players rank items in the loot dropdown.',
      },
      {
        category: 'improvement',
        title: 'API performance',
        description: 'Pages load faster.',
      },
      {
        category: 'improvement',
        title: 'Privacy improvements',
        description: 'We ask Discord for fewer permissions when you sign in.',
      },
    ],
  },
  {
    date: 'January 29, 2026',
    items: [
      {
        category: 'feature',
        title: '"Why didn\'t I get this item?" comparison',
        description: 'Compare your score against the winner\'s to see why they got the item.',
      },
      {
        category: 'feature',
        title: 'Officer loot list summary',
        description: 'Officers can view a summary of all submitted loot lists.',
      },
      {
        category: 'feature',
        title: 'Custom 404 page',
        description: 'Lost? Our friendly gnome will help you find your way.',
      },
      {
        category: 'improvement',
        title: 'Mobile sidebar',
        description: 'Improved navigation with close button and header icons on mobile.',
      },
      {
        category: 'improvement',
        title: 'Character names with class colors',
        description: 'Your character name now shows in your class color on the loot list.',
      },
      {
        category: 'improvement',
        title: 'Onboarding wizard',
        description: 'A step-by-step guide for new users.',
      },
      {
        category: 'fix',
        title: 'Security fix',
        description: 'Fixed a bug that could let a member promote themselves further than they should.',
      },
    ],
  },
  {
    date: 'January 28, 2026',
    items: [
      {
        category: 'feature',
        title: 'Score breakdown modal',
        description: 'Click any score on the Master Sheet to see exactly how it was calculated.',
      },
      {
        category: 'feature',
        title: 'Gargul DFT export',
        description: 'Export loot priorities to Gargul addon format for in-game use.',
      },
      {
        category: 'feature',
        title: 'Account deletion',
        description: 'Delete your account and all associated data from the profile page.',
      },
      {
        category: 'feature',
        title: 'Bug report button',
        description: 'Floating feedback button to quickly report issues to our GitHub.',
      },
      {
        category: 'improvement',
        title: 'Smart item classification defaults',
        description: 'Items now get a default classification based on their type.',
      },
      {
        category: 'improvement',
        title: 'Toast notifications',
        description: 'Browser alerts are now in-app notifications.',
      },
      {
        category: 'improvement',
        title: 'Performance optimizations',
        description: 'Fixed slow spots found in load testing.',
      },
    ],
  },
]
