/**
 * Help Center Content
 *
 * All help articles and categories are defined here.
 * To add a new article, add it to the appropriate category's articles array.
 */

export interface HelpArticle {
  slug: string
  title: string
  description: string
  content: string // Markdown content
}

export interface HelpCategory {
  id: string
  title: string
  description: string
  icon: string // HugeIcon name (we'll map to actual icons in the component)
  articles: HelpArticle[]
}

export const helpCategories: HelpCategory[] = [
  {
    id: 'getting-started',
    title: 'Getting Started',
    description: 'Join a guild, create a character and set up your account',
    icon: 'RocketIcon',
    articles: [
      {
        slug: 'welcome',
        title: 'Welcome to LootList+',
        description: 'What LootList+ does and how a raid week works',
        content: `
# Welcome to LootList+

LootList+ is a loot priority system for World of Warcraft guilds. Raiders rank the items they want, and when one drops, everyone can see who is next in line and why.

- **Loot Lists** - Raiders rank items by priority before raids
- **Attendance tracking** - Attendance counts toward your Loot Score automatically
- **Loot Score** - Adds up your ranking, attendance and role modifiers
- **Master Sheet** - Officers see everyone's priorities during raids

## How it works

1. **Join a guild** using an invite code or Discord
2. **Create a character** and pick your class and spec
3. **Submit your Loot List** ranking items from 50 (highest) to 1 (lowest)
4. **Officers review** and approve your list
5. **During raids**, the Master Sheet shows who gets priority on each drop

## Your dashboard

The **Overview** page shows:

- Your Loot Score breakdown (ranking + attendance + modifiers)
- Attendance snapshot and progress
- Top 5 items you're next in line for
- Recently received loot
- Any Loot Lists that need your attention

        `,
      },
      {
        slug: 'joining-a-guild',
        title: 'Joining a guild',
        description: 'Join an existing guild with an invite code or through Discord',
        content: `
# Joining a guild

If your guild already uses LootList+, you can join with an invite code or through Discord.

## Using an invite code

1. Ask your guild officer for an invite code
2. On the welcome screen, paste the code into the **Join with code** field
3. Click **Join**

## Using Discord

If your guild has Discord integration enabled:

1. Click **Select guild** on the welcome screen
2. LootList+ checks which Discord servers you're in and matches them with guilds
3. Pick your guild and click **Join**

If no guilds appear, your Discord servers may not have LootList+ linked yet. Ask your guild officer to enable Discord integration or give you an invite code.

## After joining

Once you're in a guild:

1. Create a character using the character selector in the sidebar
2. Submit your Loot Lists for active raid phases
3. Check the **Overview** page to see your Loot Score and priorities

## Multiple guilds

You can be a member of multiple guilds. Switch between them using the guild selector at the top of the sidebar. Each guild has its own Loot Lists, attendance and settings.
        `,
      },
      {
        slug: 'creating-a-character',
        title: 'Creating a character',
        description: 'Add your WoW characters to LootList+',
        content: `
# Creating a character

You submit Loot Lists and build priority on a character, so you need at least one.

## Adding a new character

1. Click the **character selector** in the sidebar
2. Click **Create character**
3. Fill in your details:
   - **Name** - Your character's in-game name
   - **Class** - Your WoW class (warrior, paladin, etc.)
   - **Specialization** - Your spec (holy, arms, etc.)
   - **Main or alt** - Toggle whether this is your primary raider
4. Click **Create**

Your character is automatically added to your active guild and becomes your selected character.

## Main vs alt

Your **main** character is the one you raid on most. It comes first in the character selector and is used for guild-wide views. You can change which character is your main anytime from the manage characters page.

## Managing characters

Open the character selector in the sidebar and click **Manage characters** to:

- Edit character details (class, spec, name)
- Switch between main and alt designation
- See which guilds each character belongs to

## Multiple characters in one guild

If you raid on alts, each character gets its own Loot List and attendance record. Use the character selector to switch between them.

## Adding a character to another guild

If a character exists but isn't in your current guild, it appears under "Not in [Guild Name]" in the character selector. Click the add button to join them to the guild.
        `,
      },
      {
        slug: 'profile-settings',
        title: 'Profile and preferences',
        description: 'Change your account settings, theme and accent color',
        content: `
# Profile and preferences

Access your profile by clicking your name at the bottom of the sidebar.

## Account tab

- **Discord connection** - Shows your linked Discord account and verification status
- **Log out** - Log out of LootList+
- **Danger zone** - Disconnect Discord or permanently delete your account

## Preferences tab

- **Theme** - Choose between System, Light or Dark mode
- **Accent color** - Pick from 6 WoW item quality colors:
  - Legendary (orange, default)
  - Epic (purple)
  - Rare (blue)
  - Uncommon (green)
  - Artifact (gold)
  - Heirloom (cyan)

Your accent color applies to buttons, links, active states and focus rings across the app.

## Guilds tab

View all guilds you belong to, your role in each and leave guilds you no longer need. Guild Masters can't leave directly. Transfer ownership or delete the guild from Guild Settings first.
        `,
      },
      {
        slug: 'multiple-characters-and-guilds',
        title: 'Multiple characters and guilds',
        description: 'How characters, alts and multiple guilds fit together',
        content: `
# Multiple characters and guilds

Each character keeps its own Loot Lists, attendance and Loot Score, mains and alts alike.

## Switching characters

Use the character switcher in the top bar to move between your characters. Your Loot List, Overview and scores all change to the character you have selected.

## Mains and alts

When you create a character you can mark it as a **main** or an **alt**. Some guilds apply different rules to alts (for example a separate raid team or attendance handling), so check with your officers how alts are treated.

## Belonging to multiple guilds

A single character can belong to more than one guild. Each guild has its own loot rules, scoring and Master Sheet, so your Loot Score in one guild doesn't affect another. Use the guild switcher to change which guild you're viewing.

Your list of guilds (and the ability to leave one) lives under **Profile → Guilds**.
        `,
      },
      {
        slug: 'linking-battlenet',
        title: 'Linking Battle.net',
        description: 'Connect Battle.net to import your characters and gear',
        content: `
# Linking Battle.net

Linking your Battle.net account lets LootList+ pull your character list and current gear straight from Blizzard, so you don't have to enter everything by hand.

## How to link

1. Go to **Profile → Account**
2. Click **Connect Battle.net**
3. Authorize LootList+ on Blizzard's login page (scope: \`wow.profile\`)

## What it's used for

- Importing your characters (name, class, level) so you can add them quickly
- Pulling your equipped gear to help build a Best-in-Slot list

Battle.net is optional. You can always create characters by hand.
        `,
      },
    ],
  },
  {
    id: 'loot-lists',
    title: 'Loot Lists',
    description: 'Rank the items you want and send them for review',
    icon: 'ScrollIcon',
    articles: [
      {
        slug: 'submitting-loot-list',
        title: 'Submitting a Loot List',
        description: 'How to rank items and submit your loot preferences',
        content: `
# Submitting a Loot List

Your Loot List tells officers which items you want and how badly you want them.

## How ranking works

Rank items from **50 (highest priority) to 1 (lowest priority)**. Each rank has 2 item slots. Higher number = higher priority.

## Creating your list

1. Go to **Loot List** from the sidebar
2. Select the phase you want to submit for
3. Browse items organized into bracket sections
4. Use the item dropdowns to place items into rank slots
5. Click **Submit for Review** when you're done. You can add a note that tells officers what you changed and why

Your list auto-saves as a draft while you work.

## Brackets

Your list is divided into bracket sections, each with specific rules:

- **Brackets 1-4** (ranks 50-39) - Your highest priority items with allocation limits
- **No bracket** (ranks 38-25) - Main-spec items with no allocation limits
- **Off-spec** (ranks 24-1) - Lower priority items for guild flexibility

### Bracket rules (brackets 1-4 only)

Each bracket has an **allocation point limit** (default 3, configurable by officers):
- **Reserved** items cost 1 point
- **Limited** items cost 1 point
- **Unlimited** items cost 0 points

You can also only have 1 item of each type per bracket (no duplicate weapon types), and Reserved items must be alone at their rank (no companion item in slot 2).

## Item classifications

Officers assign classifications to each item:

- **Reserved** - High-demand items. 1 allocation point, must be alone at rank.
- **Limited** - Moderate-demand items. 1 allocation point.
- **Unlimited** - Freely available items. 0 allocation points.

## Submission statuses

After submitting, your list goes through review:

- **Draft** - Saved but not submitted to officers
- **Pending** - Waiting for officer review
- **Approved** - Your list is active and counts toward priority
- **Needs revision** - Officers left feedback. Check review notes and resubmit.
- **Rejected** - The submission was rejected. Revise and resubmit.

## Tips

- **Rank honestly** based on actual upgrade value
- **Focus on your spec** and prioritize items that benefit your role
- **Check classifications** before spending allocation points
- **You don't need to fill every slot.** Only rank items you genuinely want.
- Use the **unranked items** sidebar (from the menu) to see what you haven't ranked yet
- Use **Import BIS** to pull your best-in-slot gear from WowSims
        `,
      },
      {
        slug: 'understanding-priority',
        title: 'Understanding Loot Score',
        description: 'How your Loot Score is calculated',
        content: `
# Understanding Loot Score

Your Loot Score decides where you stand in line for each item. You can open it on any item to see how it was added up.

## The formula

\`Loot Score = Rank + Attendance Score + Role Modifier - Trial Penalty + Bad Luck Bonus\`

### Rank

How high you ranked the item on your Loot List. Rank 50 = 50 points, rank 1 = 1 point. This is the biggest factor.

### Attendance score

Based on your raid attendance over a rolling window (e.g., last 4 weeks). Higher attendance = more points, up to a configurable max (commonly 8 points).

If your guild uses **attendance tiers**, reaching milestones (like "High" tier) unlocks bonus points.

### Role modifier

Guild-configured bonuses or penalties based on your role. Officers and Guild Masters may receive a small bonus.

### Trial penalty

New members marked as trials receive a score penalty. This resets once you're promoted to full member.

### Bad luck bonus

If enabled, you gain extra points the longer you go without receiving loot. Resets when you receive an item.

## Viewing your score

Check your Loot Score in several places:

- **Overview** - Score breakdown widget shows each component. BLP is shown per item in your "Next in line" section.
- **Master Sheet** - Officers can click any item name to see a full candidate comparison with score breakdowns for all players wanting it.
- **Next in line** - Your overview shows your top 5 priority items with individual BLP values.

## Bad luck protection details

BLP is tracked **per item**. Each item you've been passed over for gets its own bonus. When loot is awarded through raid tracking and you don't win, your BLP for that specific item increases by the guild's configured increment. When you receive the item, your BLP for it resets to zero.

## Ties

When players have the same Loot Score, they're tied for the item. Ties are broken by /roll.

## Improving your score

- **Show up to raids.** Attendance is the easiest way to boost your score.
- **Put your high ranks on the items you want most.** A few high ranks beat spreading thin.
- **Wait it out.** Your priority goes up as others receive their items and your Bad Luck Protection builds up.
        `,
      },
      {
        slug: 'item-classifications',
        title: 'Reserved, Limited and Unlimited items',
        description: 'What the three item classifications mean and cost',
        content: `
# Reserved, Limited and Unlimited items

Every item on your Loot List has a **classification** set by your officers. It controls how many points it costs to rank the item and whether you can pair it with another.

## The three types

- **Reserved**: high-demand items. Costs **1 allocation point**, and it must sit **alone at its rank** (no companion item in the second slot).
- **Limited**: also costs **1 allocation point**, but it *can* share a rank with another item.
- **Unlimited**: costs **0 points**. Rank as many as you like.

## Allocation points

Each bracket gives you a limited pool of allocation points (default **3** per bracket, configurable by your guild). Reserved and Limited items draw from that pool; Unlimited items don't. You have to choose which high-demand items go in your top ranks.

## Why it matters

Without classifications, everyone would stack every big-ticket item at the top. Spend your points where you most want priority, and fill the rest with Unlimited items.
        `,
      },
      {
        slug: 'submission-statuses',
        title: 'Loot List submission statuses',
        description: 'What draft, pending, approved, revision and rejected mean',
        content: `
# Loot List submission statuses

After you submit a Loot List, an officer reviews it. These are the statuses you can see:

- **Draft**: you're still editing. Nothing is submitted yet.
- **Pending review**: submitted and waiting for an officer to look at it.
- **Approved**: an officer accepted it. It now counts on the Master Sheet.
- **Revision requested**: an officer wants changes. Open the list to read their notes, edit, and resubmit.
- **Rejected**: the list wasn't accepted. Check the review notes for why.

## Review notes

When an officer requests a revision or rejects a list, they can leave notes explaining what to fix. You'll see them at the top of the list.

## Do I get notified?

If your guild has Discord notifications enabled, you'll get a message when your list needs attention (for example, a revision request or a reminder to resubmit). You can also check the status any time on your **Loot List** page and **Overview**.

## Locked ranks

If your guild turns on **Lock awarded ranks**, an item you receive from your approved list stays at its rank for the rest of the tier. That rank shows a lock icon, and you can't move, replace or remove the item there. The rest of your list stays editable as usual, and the item keeps counting toward its bracket's allocation points. An officer can release a lock by removing the item from your list.
        `,
      },
      {
        slug: 'importing-bis',
        title: 'Importing a Best-in-Slot list',
        description: 'Build your Loot List from a BiS import',
        content: `
# Importing a Best-in-Slot list

Instead of adding items one at a time, you can bulk-import a Best-in-Slot (BiS) set and rank from there.

## How to import

1. Open your **Loot List**
2. Click **Import BiS** (the BiS import modal)
3. Follow the prompts to bring your items in

Imported items land on your list so you can drag them into the ranks and brackets you want. Importing doesn't submit anything. Arrange your priorities, then submit for review when you're ready.

Allocation points still apply. Reserved and Limited items cost points in each bracket, so you may need to trim a raw BiS import at the top ranks.
        `,
      },
    ],
  },
  {
    id: 'guild-management',
    title: 'Guild Management',
    description: 'For officers: configure your guild and manage loot',
    icon: 'Settings01Icon',
    articles: [
      {
        slug: 'guild-setup',
        title: 'Setting up your guild',
        description: 'What to set up first in a new guild',
        content: `
# Setting up your guild

This guide is for guild officers setting up LootList+ for the first time.

## Setup Guide

When you create a guild, you'll see a **Setup Guide** on your Overview page. It tracks 5 steps and links to each one. It hides itself once everything is done.

## Step 1: Create the guild

1. On the welcome screen, click **Create a guild**
2. Enter your guild name, realm, faction and expansion
3. You'll automatically become the Guild Master
4. An **invite code** is auto-generated so you can share immediately

## Step 2: Invite members

Your invite code was created automatically. Find it in **Guild Settings** (gear icon in the sidebar). Share it with your raiders, or link your Discord server so its members can join without a code. The guild owner does that in **Guild Settings → Guild information**: under **Discord server**, pick the server and save.

## Step 3: Configure your raid schedule

1. Open **Guild Settings** (gear icon next to your guild name in the sidebar)
2. Set your **raid schedule** (days per week, specific days)
3. Enable the raid tiers your guild is progressing through
4. Toggle **Loot** to include a tier in Loot Lists and **Ranks** to show rankings on the Master Sheet
5. Set a **submission deadline** for the phase, and turn on **Hide rankings until the deadline** if raiders shouldn't see rankings before then

## Step 4: Configure loot items

1. Go to **Loot Management** in the sidebar (officer-only section)
2. Browse items by raid tier
3. Set item classifications: Reserved, Limited or Unlimited
4. Assign primary and secondary specs to items (controls which classes can rank them)
5. Use the **Priorities** tab to set role, class or individual priority bonuses on specific items

## Step 5: Review and approve

Once members submit their Loot Lists:

1. Go to **Loot Submissions** in the sidebar
2. Review each submission and check the rankings make sense
3. Approve, reject or request revisions with review notes
        `,
      },
      {
        slug: 'managing-members',
        title: 'Managing members',
        description: 'Roles, trials and member administration',
        content: `
# Managing members

Change roles, set trials, and add or remove people.

## Roles

- **Guild Master** - Full control over everything. Can delete the guild and transfer ownership.
- **Officer** - Can manage loot, approve submissions, track raids and manage members below their rank.
- **Member** - Can submit Loot Lists, view priorities and track attendance.

You can create custom roles that sit between Officer and Member, each with its own permissions.

## Adding members

Members join via:

- **Invite codes** - Generate in Guild Settings with optional expiration and max uses
- **Discord** - Members of your linked Discord server can find and join the guild without a code

## Managing members

1. Open **Guild Settings** (gear icon next to your guild name in the sidebar)
2. The members list shows all characters with their class, spec, role and trial status

From here you can:

- **Change roles** - Use the role dropdown (you can only assign roles below your own rank)
- **Toggle trial status** - Set new members as trials (they receive a Loot Score penalty) or promote to full member
- **Remove members** - Kick from the guild. They can rejoin with a new invite code.

## Trial system

Trial members receive a Loot Score penalty to give established raiders priority. The trial duration is tracked automatically. Officers can promote trials to full members at any time.

## Role manager

Open the role manager from Guild Settings to:

- Create custom roles (up to 10 total)
- Reorder role hierarchy
- Edit role names and colors
- Delete custom roles

## Danger zone (Guild Master only)

- **Transfer ownership** - Hand the guild to another member. You'll be demoted to Officer.
- **Delete guild** - Permanently removes the guild, all members, Loot Lists and attendance data. Requires typing the guild name to confirm.
        `,
      },
      {
        slug: 'reviewing-submissions',
        title: 'Reviewing loot submissions',
        description: 'Check and approve Loot Lists from your raiders',
        content: `
# Reviewing loot submissions

A Loot List doesn't count on the Master Sheet until an officer approves it.

## Finding submissions

1. Go to **Loot Submissions** in the sidebar (officer-only section)
2. Filter by phase or status: All, Pending, Approved, Rejected
3. Click a submission to view the full ranked list

## What to check

- **The raider's note** - If they left one, it's at the top of the list. Only officers can see it
- **Rankings make sense for the class/spec** - A holy priest ranking a melee weapon is suspicious
- **Item classifications respected** - Reserved items should be high-priority picks
- **Reasonable spread** - Are they ranking enough items or only going for one thing?

## Actions

- **Approve** - The list becomes active and shows on the Master Sheet
- **Reject** - For invalid or problematic submissions
- **Review notes** - Add feedback in the text area before approving or rejecting. The raider sees these notes on their Loot List page.

## Bulk actions

- **Delete pending** - Remove all pending submissions at once
- **Delete all** - Clear all submissions for the selected phase

## Tips

- Review submissions soon after they come in, so raiders can see their priority
- Give everyone the same kind of feedback
- Tell raiders your ranking guidelines before the submission deadline
        `,
      },
      {
        slug: 'loot-management',
        title: 'Loot Management',
        description: 'Set classifications, specs and priorities for each item',
        content: `
# Loot Management

On the Loot Management page, officers choose which items are available and how they're classified.

## Accessing loot management

Go to **Loot Management** in the sidebar. This page is only visible to officers.

## Item classifications

An item's classification decides how raiders can rank it:

- **Reserved** (1 allocation point) - High-demand items. Must be placed alone at a rank (no companion item). Shown with a red badge.
- **Limited** (1 allocation point) - Moderate-demand items. Can share a rank with another item. Shown with an orange badge.
- **Unlimited** (0 allocation points) - Freely available items. No ranking restrictions. Shown with a green badge.

## Spec assignments

For each item, you can assign:

- **Primary specs** - The specs this item is intended for. Shown with green badges.
- **Secondary specs** - Alternative specs that can use the item. Shown with orange badges.

Raiders see which items are meant for their spec.

## Priorities tab

Switch to the **Priorities** tab to set score bonuses on specific items:

- **Role priority** - Give bonus points to tanks, healers, or DPS for specific items
- **Class/spec priority** - Give bonus points to specific specs (e.g., Restoration Shaman gets +3 for a healing mace)
- **Individual priority** - Give bonus points to specific raiders (rarely used, for edge cases)
- **Officer notes** - Explain why the priority is set this way. Notes are visible in the item candidate comparison on the Master Sheet.

Priority values are added directly to the score. A +1 priority adds exactly 1 point. Role, class/spec, and character priorities stack.

## Disabling items

Toggle items off to prevent raiders from selecting them. Disabled items won't appear in anyone's loot list. Changes take effect when raiders refresh their page.

## Stats dashboard

The top of the page shows:
- Total items count
- Items with priorities
- Items without priorities
- Guild raiders count

## Filtering

Use the search bar to find items by name or boss, and filter by raid tier.

## Lock awarded ranks

Turn on **Lock awarded ranks** in the Loot list rules settings to keep an awarded item at the rank it held for the rest of the tier. A rank locks when a raider receives an item from their approved list, whether you award it on the Master Sheet, import it or record it with the addon. Off-spec and roll awards don't lock. The item keeps its allocation cost in its bracket, so the points it used stay spent.

To release a lock, remove the item from the raider's list on the Loot Submissions page. Deleting the award also releases it, and moving an award to another raider releases the first raider's lock without locking anything for the new raider.
        `,
      },
      {
        slug: 'raid-teams',
        title: 'Raid teams',
        description: 'Split a guild into teams with their own raid days, attendance and Master Sheet',
        content: `
# Raid teams

Raid teams let a single guild run more than one roster, for example a Tuesday team and a Thursday team, or a main team and an alt team. Each team has its own roster, raid days, attendance and Master Sheet. A character has one Loot List, whichever teams they raid with.

## Creating a team

Officers with the **Manage roster** permission can create teams from **Raid Teams** in the sidebar, then assign members to each team.

## What's separate per team

- The roster and the raid days
- Attendance and the rolling window
- The Master Sheet, and the attendance part of each Loot Score

Loot Lists and loot received are shared. An item won with one team counts as received on every team's Master Sheet.

## Can someone be on multiple teams?

Yes. Add the character to each team's roster from **Raid Teams**, or tick more than one team next to their name in the member list. Adding someone to a second team leaves them on the first, so to move them, take them off the old team too.

**Attendance.** Each team's Master Sheet counts that team's raids, plus raids with no team. If a raider misses one, a raid with another of their teams covers it, up to that team's raid days per week.

**One score.** Overview, the **All teams** view, Discord and the addon show a single score. For a raider on several teams, that is their score with their best team, unless your guild scores all their teams together.

**Two teams on one night.** The raider is listed on both raids in Raid Tracking, and the mark stays on the raid where you made it. Attendance sent by the addon goes to the team with the most of those players on its roster.

## Scoring all of a raider's teams together

By default, missing a 10-man never lowers a raider's score for the 40-man. To make every team count, open **Loot settings** and, under Attendance, set **Raiders on several raid teams** to **Score teams together**. Each raider then has the same attendance on every Master Sheet, Overview, Discord and the addon.

- Raiders only owe the raids of the teams they are on. Someone on the 40-man alone loses nothing for a 10-man.
- A raid with one of their teams no longer covers a miss with another. A raid with a team they are not on still does.
- When two of their teams raid the same night, their better mark counts.
- Every score uses the guild's number of weeks, even for a team with its own.
- Adding a raider to a team also counts the raids it held earlier in the attendance period. Mark the ones from before they joined as Excused.
- With **Points per raid**, a raider at the most points can still miss raids. Choose **Linear** to make every miss count.
        `,
      },
      {
        slug: 'custom-roles-and-permissions',
        title: 'Custom roles and permissions',
        description: 'Give members only the officer permissions they need',
        content: `
# Custom roles and permissions

Beyond Guild Master and Officer, you can create **custom roles** with the permissions you pick, so trusted members can help without full officer access.

## Permissions

Roles can grant any combination of:

- **Manage submissions**: review and approve Loot Lists
- **Manage loot**: award loot, edit history, set item classifications
- **Manage attendance**: record attendance, create raid events
- **Manage members**: change roles, set trial status, remove members
- **Manage settings**: edit guild rules and loot config
- **Manage roster**: create raid teams and assign members
- **Manage reserves**: create and manage reserve runs
- **View audit log** and **View hidden Master Sheet**

## Setting it up

Go to **Guild Settings → Roles** to create a role, tick its permissions, and set its position in the hierarchy. Then assign the role to members under **Guild Settings → Members**.

The **Guild Master** always has every permission and can't be locked out.
        `,
      },
      {
        slug: 'inviting-members',
        title: 'Inviting members',
        description: 'Invite codes vs. Discord auto-join',
        content: `
# Inviting members

Players can join your guild on LootList+ in two ways.

## Invite codes

Generate a code under **Guild Settings → Invite Codes** and share it. New members paste it into the **Join with code** field on the welcome screen. You can set usage limits and expiry, and revoke a code any time.

## Discord auto-join

If your Discord server is linked, members of that server can find and join your guild without a code.

Use invite codes when you want to control who joins, and Discord auto-join when you want your whole server in.
        `,
      },
      {
        slug: 'reserve-runs',
        title: 'Reserve runs (soft reserves)',
        description: 'Create and share soft-reserve runs for a raid night',
        content: `
# Reserve runs (soft reserves)

Reserve runs let raiders soft-reserve items for a specific raid, separate from their standing Loot List. Use one for a pug night or a one-off run.

## Creating a run

Officers with **Manage reserves** create a run from the **Reserve** page for a given raid date, then share it.

## Locking and completing

- **Lock** a run to freeze submissions once reserves are in.
- Mark it **Complete** after the raid.
- Filter runs by status (open / locked / completed).

## Sharing and joining

Each run has a share link (token). Send it to your raiders, including people who aren't full guild members, and they can submit their reserves without full access.
        `,
      },
      {
        slug: 'discord-integration',
        title: 'Discord integration',
        description: 'Link Discord, use the bot, and configure announcements',
        content: `
# Discord integration

Linking Discord connects your guild to the LootList+ bot for slash commands, announcements and feedback.

## Linking your server

Only the guild owner can link or change the server.

1. Open **Guild Settings** and find **Discord server** under **Guild information**
2. Click **Choose server** (or **Change server**) and pick one. You need to own the server or have Manage Server in it
3. Click **Save changes**

LootList+ Bot has to be in the server too, so it can post and read commands. If it isn't, the same field has a button to add it.

If you change servers, pick the raid summary channel again. The old one is cleared so nothing posts to your old server.

## Slash commands

- \`/score <character>\`: show a raider's Loot Score breakdown
- \`/priority <item>\`: show who ranks an item highest
- \`/help <question>\`: ask the help bot a question

\`/score\` and \`/priority\` answer for guilds with LootList+ Premium, including guilds on a free trial. \`/help\` works for every guild.

## Announcements

Under **Guild Settings → Discord** you can pick channels for **loot announcements** and **raid summaries**, and turn notifications on or off.

## Bug reports and feedback

Officers can react to any message with 🐛 (bug) or 💡 (feature) to file it to the LootList+ tracker. The bot replies with a link and follows up when it's resolved.
        `,
      },
      {
        slug: 'loot-history-api',
        title: 'The loot history API',
        description: "Read your guild's loot history from your own website, spreadsheet or bot",
        content: `
# The loot history API

The API lets your own website, spreadsheet or bot read your guild's loot history. It only reads: nothing that uses it can change your guild. It needs LootList+ Premium.

## Create a key

1. Open **Guild Settings** and find **API keys**
2. Click **Create key** and name it after the place that will use it
3. Copy the key. You only see it once

You need the **Manage settings** permission. A guild can have 5 keys. If one gets out, delete it there and it stops working right away.

## Get your loot history

Send a GET request with the key in the Authorization header:

\`\`\`
curl "https://www.lootlistplus.com/api/v1/loot-history?limit=50" \\
  -H "Authorization: Bearer YOUR_KEY"
\`\`\`

Keep the **www** in the address. Without it you get redirected, and most tools drop the key on the way.

You can add:

- \`from\` and \`to\`: only raid nights between these dates, both included, like \`from=2027-01-01\`
- \`limit\`: how many awards you get at once, from 1 to 500. You get 100 if you leave it out
- \`cursor\`: the \`next_cursor\` of the last answer, to get the awards after it

## What you get back

Awards come newest raid night first.

\`\`\`json
{
  "guild": { "id": "b1f2...", "name": "Your Guild" },
  "data": [
    {
      "id": "7c9e...",
      "awarded_on": "2027-01-05",
      "recorded_at": "2027-01-06T03:12:44+00:00",
      "character": { "name": "Thrallson", "class": "Shaman" },
      "item": {
        "name": "Perdition's Blade",
        "wowhead_id": 18816,
        "slot": "Weapon",
        "boss": "Ragnaros",
        "raid": "Molten Core"
      },
      "raid_team": "Main raid"
    }
  ],
  "next_cursor": null
}
\`\`\`

- Keep asking with the new \`next_cursor\` until it is \`null\`. That was the last page
- \`class\` is \`null\` for someone who isn't in LootList+
- \`wowhead_id\` and \`boss\` are \`null\` when a Discovery raid award names a kind of gear instead of an item
- \`raid_team\` is \`null\` when the award isn't linked to a team's raid
- Officers' notes on awards are never included

## When it doesn't work

- **401**: the key is missing, mistyped or deleted
- **403**: your guild doesn't have Premium. Your keys work again once it does
- **400**: something in the address is wrong. The answer says what
- **429**: too many requests. You can send 60 a minute

## Keep the key private

Anyone with the key can read your guild's loot history. Don't put it in the code of a public web page, where visitors can find it. Have your server read the history and show the result.
        `,
      },
      {
        slug: 'guild-transfer-and-deletion',
        title: 'Transferring or deleting a guild',
        description: 'Hand off ownership or remove a guild entirely',
        content: `
# Transferring or deleting a guild

Both actions live under **Guild Settings** and are limited to the guild's owner.

## Transferring ownership

Use **Transfer ownership** to make another officer the Guild Master, for example when a guild leader steps down. The new owner gets full permissions and you become a regular officer.

## Deleting a guild

**Delete guild** permanently removes the guild and its data (Loot Lists, attendance, history). This can't be undone, so export anything you want to keep first. Only the guild creator can delete it, and if you're the Guild Master you must transfer ownership or delete the guild before you can leave it.
        `,
      },
    ],
  },
  {
    id: 'raids',
    title: 'Raids & Attendance',
    description: 'Track attendance and manage raid nights',
    icon: 'Calendar01Icon',
    articles: [
      {
        slug: 'attendance-tracking',
        title: 'Attendance tracking',
        description: 'How attendance counts toward your Loot Score',
        content: `
# Attendance tracking

The more raids you attend, the more attendance points you get toward your Loot Score.

## How it works

Your guild tracks raid attendance over a **rolling window** (e.g., last 4 weeks). Only raids inside that window count.

## Attendance statuses

Officers mark each raider with one of these statuses per raid:

- **Attended** - You were at the raid (full credit)
- **Late** - You showed up but arrived late (reduced credit if late penalty is enabled)
- **Benched** - You were online but sat out (full credit, same as attended)
- **Excused** - Excused absence (excluded from your score entirely, doesn't count against you)
- **Signed up** - You signed up but didn't attend
- **No-show** - Missed without notice
- **Vacation** - You missed it in a vacation week (counts as made)

Officers can also set a **points override** on any individual attendance record, replacing the calculated value for that raid.

## Viewing your attendance

Check your attendance in two places:

- **Overview** - Shows your attendance percentage, raids attended count and progress toward the next tier (if your guild uses attendance tiers)
- **Attendance** page - Shows the full attendance grid with raids grouped by week

## Attendance tiers

If your guild uses the breakpoint attendance mode, reaching milestones unlocks bonus points:

- **High tier** - Maximum attendance bonus (e.g., +8 pts)
- **Mid tier** - Moderate bonus (e.g., +5 pts)
- **Low tier** - Small bonus (e.g., +2 pts)

Your Overview page shows how many more raids you need to reach the next tier.

## Vacation weeks

Your guild can reward steady attendance with a week off. Make every raid for a number of weeks in a row and you bank one. Any raid you miss in the week you use it for counts as made.

The **Attendance** page shows what you have banked and how close you are to the next one, under **Vacation weeks**. Ask an officer when you want to use one. It can be:

- a past week you missed a raid in, as long as it still counts toward your score
- this week
- any of the next 12 weeks

What counts toward banking one:

- Late and benched raids count as made. An excused raid is left out.
- If your guild has a weekly minimum, making that many raids is enough.
- Missing more than that starts the count over. A vacation week doesn't.
- Once you have as many banked as your guild allows, new weeks don't count until you use one.

Banked weeks start over when your guild moves to a new expansion.

## New member handling

Guilds can configure how new members are scored:

- **Raw** - Count all raids from the start of the rolling window
- **Fair** - Only count raids after you joined
- **Minimum gate** - Only count after joining, with a minimum raid threshold

## For officers

Track attendance from the **Raid Tracking** page in the sidebar. Create raid events, mark attendance for each member and record loot drops.

To let raiders bank weeks off, open **Loot settings** and, under Attendance, set **Vacation weeks** to **Raiders can bank weeks off**. Choose how many weeks in a row bank one, and how many a raider can have at once. Weeks already raided this expansion count.

Then use a raider's banked week for them on the **Attendance** page, or take one back. That needs the Manage attendance permission. If you turn the setting off, raids missed in those weeks count as missed again.
        `,
      },
      {
        slug: 'raid-tracking',
        title: 'Raid tracking for officers',
        description: 'How to log raids, track attendance and record loot',
        content: `
# Raid tracking for officers

Officers use the Raid Tracking page to log raids, record attendance and record who won what.

## Accessing raid tracking

Go to **Raid Tracking** in the sidebar. This page is only visible to officers.

## Creating raid events

Log each raid night with:

- **Date** - When the raid happened
- **Notes** - Optional details about the run
- **Skip raid** - Mark a scheduled raid as cancelled with a reason

## Recording attendance

Import attendance by pasting character names into the import field. Supports **one per line**, **comma-separated**, or **semicolon-separated** formats. Names are auto-matched to guild members and aliases.

For each raid event, mark every member's status:

- **Signed up** - Member signed up for the raid
- **Attended** - Member was present
- **No-show** - Member didn't show without notice
- **Late** - Member arrived late (configurable penalty)
- **Benched** - Member was available but sat out (counts as attended)
- **Excused** - Excused absence (excluded from score calculation)

You can also set a **points override** on individual records for special cases.

## Recording loot

Each raid day has a **Record loot** button. Use it as items drop, or after the raid:

1. Pick the **boss**
2. Pick the **item** that dropped
3. Pick **who got it** (raiders marked as attending are listed first)

The window stays open so you can record the next drop from the same boss. The item then shows next to that raider on the raid day and in **Loot history**.

Other ways to record loot:

- **Import data** on a raid day pastes a whole night at once, for example a Gargul export
- The **Master Sheet** lets you award an item straight from its ranked candidates
- The **LootList+ addon** records awards in-game and the companion app sends them here

**Bad Luck Protection** updates automatically when loot is awarded (non-winners gain BLP, winner's BLP resets).

## Loot history

The loot history tab shows all awarded items with:

- Character name (colored by class)
- Item name with Wowhead tooltip
- Award date
- Who awarded the item

## Raid schedule

Configure your raid schedule in **Guild Settings** under the expansion section:

- Days per week (1-5)
- Specific raid days
- Guild timezone

The attendance system uses this schedule to calculate the rolling attendance window.
        `,
      },
      {
        slug: 'master-sheet',
        title: 'Using the Master Sheet',
        description: 'See who has priority on every item during a raid',
        content: `
# Using the Master Sheet

The Master Sheet puts every approved Loot List in one view. Officers use it during raids to see who is next for each item.

## Accessing the Master Sheet

Click **Master Sheet** in the sidebar. It's available to all guild members (when officers enable visibility for a raid tier).

## How it's organized

- **Tabs** for each raid tier (Molten Core, Blackwing Lair, etc.)
- **Collapsible boss sections** within each tier
- **Items listed under each boss** with all players who ranked them

## What you see for each item

- Player name (colored by class)
- Their **rank** (position on their list)
- Their **Loot Score** (the combined priority number)
- Whether they're **tied** with other players

Players are sorted by Loot Score, highest first.

## Item candidate comparison (officers)

Officers can click any **item name** on the Master Sheet to open a full candidate comparison. This shows:

- **All ranked candidates** sorted by score (not just the top 5)
- **Full score breakdown** per candidate (rank, attendance, role modifier, priority bonus, BLP, trial penalty)
- **Eligibility badges** for trial members and ineligible players
- **"Has item" indicators** for players who already received the item
- **Priority summary** showing which roles, specs or characters have officer-set priority
- **Recent awards** for the item (who got it last time, when, and who awarded it)
- **"Edit priority"** link to adjust priority rules

## Raid Mode (officers)

Switch to **Raid Mode** using the view toggle at the top (Rankings / Summary / Raid mode). It's for the middle of a raid, when 25 people are waiting:

- **Searchable item list** so you can type the item name and find it instantly
- **Top 3 candidates** per item with scores and class colors
- **Click to expand** any item into the full candidate comparison

## Score breakdown

Officers can click on any player's score to see the component breakdown. Members can click **"Why?"** on items where they're not #1 to see a side-by-side comparison with the current leader.

## Officer views

Officers see additional views:
- **Summary** view showing total demand for each item across all raiders
- **Raid Mode** for fast loot decisions during raids
- **Score popovers** on any player's score value

## Visibility

Officers control which raid tiers are visible on the Master Sheet using the **Loot** and **Ranks** toggles in Guild Settings. This lets you phase out old content or hide upcoming tiers.

To keep raiders from changing their lists around everyone else's, turn on **Hide rankings until the deadline** for the phase. It sits under the phase's submission deadline on the same page. Raiders can't see that phase's rankings until the deadline passes, then every raid with **Ranks** on opens by itself. Officers can see the rankings the whole time.
        `,
      },
      {
        slug: 'using-gargul',
        title: 'Using Gargul with LootList+',
        description: 'Send priorities to the Gargul addon before a raid and bring the loot back after',
        content: `
# Using Gargul with LootList+

[Gargul](https://www.curseforge.com/wow/addons/gargul) is a free in-game loot addon. LootList+ works with it in two directions:

- **Before the raid**, you copy your guild's priorities from LootList+ into Gargul, so the master looter sees who is next in line on every item's tooltip
- **After the raid**, you copy the night's loot from Gargul into LootList+, so scores and Bad Luck Protection update

Each direction is a copy and a paste, about a minute each.

## What you need

- **Gargul**, installed on the master looter's character. Get it from [CurseForge](https://www.curseforge.com/wow/addons/gargul) or [Wago](https://addons.wago.io/addons/gargul). Your raiders do not need it
- An officer in LootList+ with the **Manage loot** permission
- **Approved Loot Lists**. A list that is still a draft or waiting for review is not included

## Before the raid: send priorities to Gargul

1. In LootList+, open the **Master Sheet**
2. Click **Export to Gargul**. The priorities for every raid in your current expansion are copied to your clipboard, and a message tells you how many items were copied
3. In game, type \`/gl dft\`
4. Paste into the box (Ctrl+V) and click **Import**

For each item, the export lists the raiders who ranked it, highest Loot Score first. A raider who already received an item is left off it. If they ranked it twice, they stay on it once.

The export is a snapshot. Scores move with attendance and with every item awarded, so **export again before each raid**.

If \`/gl dft\` shows the priorities from last time and no box to paste into, Gargul still holds the old data. Clear it in that window, then import the new export.

## During the raid: hand out loot

- **Hover an item** to see its priority list in the tooltip, under the heading **LootList+ Score**. Gargul lists the raiders who are in your raid group
- **Alt + click** an item to roll it out to the raid
- **Alt + Shift + click** an item to award it to a player

Both clicks work on items in the loot window, in your bags and in chat links. You can change them in \`/gl\` under **Shortcut Keys**.

Award every item **through Gargul**. Gargul keeps a history of what it awarded, and that history is what you bring back to LootList+.

## After the raid: bring the loot back

In game:

1. Type \`/gl export\`
2. The first time only: click **Settings** in the export window and set the format to **DFT-Fight-Club**. The US and the EU date format both work
3. Pick the raid's date in the list on the left. The newest date is picked for you
4. Copy the text. Each line looks like this:

\`\`\`
12/17/2026;[16859];Zev
\`\`\`

In LootList+:

5. Go to **Raid Tracking** and find the raid day
6. Click **Import data**
7. Paste into the **Loot** box
8. Check the counts under the box, then click **Import all**

The loot is saved on the raid day you opened, whatever date the lines carry. Export and import **one raid night at a time**.

### What the counts mean

- **Linked**: the item and the raider were both found. Nothing more to do
- **Unlinked**: the item was found, but the name is not a character in your guild. It is usually a pug or an alt. The award is saved under that name, with no link to a raider
- **Failed**: the line is not in the format above, or the item is not in your loot table

If every line fails, the export is in another format. Set Gargul's export format to **DFT-Fight-Club** and copy it again.

## Soft reserve runs

A **Reserve run** has its own export. On the run's page, click **Copy for Gargul**, then in game type \`/gl sr\`, paste, and click **Import**.

## Gargul or the LootList+ addon?

You can use either. You do not need both.

- **Gargul** is a general loot addon. It runs rolls and awards, and it works with LootList+ through the copy and paste steps above
- **The LootList+ addon** shows suggestions from your guild's rankings, and the companion app sends awards and attendance to the website for you. See **The addon and companion app**

## When something goes wrong

- **"Invalid TMB or DFT data provided" in Gargul**: the paste was cut short or changed. Click **Export to Gargul** again and paste it straight into Gargul
- **"No ranked items found to export" in LootList+**: no Loot List is approved yet. Approve your raiders' lists, then export again
- **A raider is missing from a tooltip**: check that they are in the raid group, that their Loot List is approved, and that they have not already received the item. Then export again
- **Scores in game look old**: the export is a snapshot. Export and import again
        `,
      },
      {
        slug: 'attendance-window',
        title: 'The attendance window',
        description: 'How the rolling window and reset weeks affect your score',
        content: `
# The attendance window

Your attendance score is based on a **rolling window**, a recent stretch of raids (for example the last 4 weeks). Raids older than that don't count, so scores show who is turning up *now*.

## How it works

Only raids inside the window count toward your attendance score. As new weeks pass, old raids drop out the back. Your officers set the window length in **Guild Settings → Attendance**.

## Joining mid-expansion

If you join partway through, your window starts counting from the raids that fall inside it. You're not penalized for raids that happened before you joined.

## Reset weeks

Some scoring modes (fair and minimum-gate) support **reset weeks**, which restart attendance at a date you pick. You can use one at the start of a new tier or season so everyone begins fresh.

## Excused absences

An **excused absence** set by an officer is left out of your score entirely, so it doesn't lower your attendance percentage.

A raid you miss in a **vacation week** counts as made instead. See **Attendance tracking**.
        `,
      },
      {
        slug: 'attendance-statuses',
        title: 'Attendance statuses',
        description: 'What present, absent, bench, standby and excused mean',
        content: `
# Attendance statuses

Officers mark each raider with a status per raid, and the status determines how the raid affects your score.

- **Present / Attended**: you were there. Full attendance credit.
- **Absent**: you missed it. Counts against your attendance percentage.
- **Bench / Standby**: you were available but not in the active roster. Whether bench counts toward your score (and Bad Luck Protection) is a guild setting.
- **Excused**: an officer excused you. Excluded from scoring entirely.
- **Vacation**: you missed it in a vacation week, if your guild uses them. Counts as made.

If a status looks wrong, ask an officer. They can change it, and Loot Scores recalculate automatically.
        `,
      },
      {
        slug: 'importing-attendance-warcraftlogs',
        title: 'Importing attendance from WarcraftLogs',
        description: 'Pull raid attendance from a WCL report',
        content: `
# Importing attendance from WarcraftLogs

Officers can import attendance from a WarcraftLogs (WCL) report instead of marking everyone by hand.

## How to import

1. Go to **Raid Tracking → Import**
2. Paste the WarcraftLogs report URL (or code)
3. LootList+ reads the participants and matches them to your roster
4. Review the matches and confirm to log attendance for that raid

## Tips

- Add your guild's WCL page under **Guild Settings → WarcraftLogs** for quicker import hints.
- If a raider doesn't match automatically (name spelling, server), match them manually before confirming.
- Importing creates or updates the raid event, so attendance and Loot Scores update right after.
        `,
      },
    ],
  },
  {
    id: 'faq',
    title: 'FAQ',
    description: 'Common questions about how loot priority works',
    icon: 'HelpCircleIcon',
    articles: [
      {
        slug: 'how-ties-are-broken',
        title: 'How ties are broken',
        description: 'What happens when two raiders have the same Loot Score',
        content: `
# How ties are broken

When two or more players have the same Loot Score for an item, it's settled by **/roll**. Highest roll wins.

## Why ties happen

Ties are most common when players rank an item at the same position and have similar attendance. The more raiders in your guild, the more likely you'll see ties on popular items.

## Recent loot and fairness

Getting an item earlier in the night doesn't automatically disqualify you from winning another piece. There is no hard "one item per night" rule. If your Loot Score is higher (or you win the tiebreak roll), the item is yours.
        `,
      },
      {
        slug: 'ranking-strategy',
        title: 'Ranking strategy tips',
        description: 'How to approach ranking items on your Loot List',
        content: `
# Ranking strategy tips

Rank the items you actually want. These are the questions raiders ask most.

## Should I rank non-BiS items high?

Yes, if they're a big upgrade. Don't avoid ranking a strong item high because you're worried it'll "cost" you your BiS later.

If an item is a major upgrade for you now, rank it high. Your priority on other items isn't affected by winning something else (unless your guild uses Bad Luck Bonus, which resets on loot).

## What if I only want a few items?

That's fine. You don't need to fill every slot. A list with 10-15 items you really want beats one padded with things you don't care about.

## Can I rank the same item twice?

Usually not. Most items can appear once, even if more than one boss drops them. The exceptions:

- **Rings, trinkets and one-handed weapons** that aren't Unique can appear twice.
- **Tokens** can appear once for each gear slot they turn into, plus the same again in Off-spec.

If you want a specific piece badly, rank it high.

## Should I spread my rankings or stack the top?

Both work:

- **Stacking the top** means your best items get maximum priority, but you may miss mid-tier upgrades
- **Spreading out** gives you decent priority across more items

Most raiders do best with a mix: put the pieces you need most in your top bracket, then fill in solid upgrades in the middle ranks.
        `,
      },
      {
        slug: 'token-ranking',
        title: 'How to rank tokens',
        description: 'Rules for ranking tier tokens and set pieces',
        content: `
# How to rank tokens

Tier tokens (like Conqueror, Protector, Vanquisher) are ranked the same way as other items, with a few notes.

## Main-spec tokens

Rank tokens for your main spec in your regular brackets just like any other item. Place them based on how much you want the set piece.

## Off-spec tokens

If you want a token for an off-spec set, rank it in the off-spec bracket (ranks 24 and below). This keeps main-spec tokens prioritized for players who need them for their primary role.

## Token classifications

Officers classify tokens the same way as other items (Reserved, Limited, Unlimited). Check the classification before ranking to understand the allocation cost.

## Multiple set pieces from the same token

Some tier tokens unlock multiple set slots. If you want the 4-piece bonus, you'll need to rank each token that drops from different bosses. Spread them across your list based on which set pieces matter most to your build.
        `,
      },
      {
        slug: 'loot-council-role',
        title: 'When does Loot Council step in?',
        description: 'When officers override the Loot Score',
        content: `
# When does Loot Council step in?

Rarely. The Loot Score settles almost every drop, and officers step in only when following it would hurt the raid.

## LC is an override, not a tiebreaker

Ties are handled by /roll. Loot Council is separate. It lets officers redirect loot when the numbers alone would hurt the raid, in situations like:

- **Key upgrades** - A tank weapon drops during progression and it needs to go to the right person
- **Emergency swaps** - A player is about to bench their character or leave the guild
- **Progression bottlenecks** - Gearing a specific role would help the raid clear content

## Check the numbers yourself

All Loot Scores are visible on the Master Sheet, so you can see where you stand for every item. If you disagree with a decision, start there.

## What if an item isn't on anyone's list?

If an item drops and nobody ranked it, it goes to free roll. /roll determines the winner, same as any other unlisted loot.
        `,
      },
      {
        slug: 'how-to-record-loot',
        title: 'How do I award loot on the website?',
        description: 'How loot distribution is recorded in LootList+',
        content: `
# How do I award loot on the website?

There are four ways to record who got what. Pick whichever fits how your guild runs loot.

## Record loot on the raid day

1. Go to **Raid Tracking** and find the raid day (today's raid opens by itself)
2. Click **Record loot**
3. Pick the boss, the item that dropped and who got it

The window stays open for the next drop. This is the quickest way to log a night by hand.

## Award from the Master Sheet

Open the **Master Sheet**, click the item that dropped and award it to one of the ranked raiders. Use this when you want to see scores side by side before you decide.

## Using the LootList+ addon

The in-game addon records awards as you hand out loot, and the companion app sends them to the website. See **The addon and companion app**.

## Importing from Gargul

1. Use the [Gargul](https://www.curseforge.com/wow/addons/gargul) addon during your raid to handle loot distribution
2. After the raid, type \`/gl export\` in game and copy the night's loot. The export format must be **DFT-Fight-Club**
3. Go to **Raid Tracking** in LootList+ and click **Import data** on the raid day
4. Paste the export into the **Loot** box and click **Import all**

**Using Gargul with LootList+** walks through every step.

## Manual import

You can also paste loot data by hand using this format:

\`\`\`
DD/MM/YYYY;[itemId];CharacterName
\`\`\`

For example:
\`\`\`
15/03/2026;[29764];Memer
15/03/2026;[29753];Jrocbaby
15/03/2026;[28783];Bpie
\`\`\`

Find item IDs on [Wowhead](https://www.wowhead.com) (the number in the item's URL).
        `,
      },
      {
        slug: 'why-cant-i-select-item',
        title: "Why can't I select an item on my Loot List?",
        description: 'Common reasons an item might not appear in your item picker',
        content: `
# Why can't I select an item on my Loot List?

If an item isn't showing up in your loot list item picker, check these first.

## The item is disabled

Officers can toggle items off in **Loot Management**. Disabled items won't appear in anyone's item picker. Ask your officer if the item should be available.

## Armor type restriction

You can only rank items your class can equip. For example, shamans can wear Mail but not Plate, so Plate items won't appear for them. This is enforced automatically based on WoW's armor proficiency rules.

## The raid tier isn't enabled

Items only appear from raid tiers that are enabled for loot lists. Check with your officers that the raid tier containing the item has "Loot" toggled on in Guild Settings.

## You're on the wrong phase

Each phase has its own loot list. Make sure you've selected the correct phase at the top of the Loot List page. For example, Black Temple items are in Phase 3, not Phase 2.

## The item was recently disabled

If an officer disabled the item while you had the page open, your browser may still show it. Refresh the page to pick up the latest changes.
        `,
      },
      {
        slug: 'what-is-blp',
        title: 'What is Bad Luck Protection?',
        description: 'How BLP works, when it triggers, and how to enable it',
        content: `
# What is Bad Luck Protection?

Bad Luck Protection (BLP) is an optional per-item bonus for raiders who keep losing out on an item they want.

## How it works

BLP is tracked **per item**. Each item you've been passed over for gets its own bonus that grows over time.

When loot is awarded through **Raid Tracking** and you were in the running (had the item ranked + attended the raid) but didn't win, your BLP for that specific item increases by the guild's configured increment.

When you finally receive the item, your BLP for it resets to zero.

## Example

With an increment of 0.5 and a max of 5:
- You lose a roll on Warglaive → your BLP for Warglaive goes to +0.5
- You lose again next week → your BLP goes to +1.0
- You finally win the Warglaive → your BLP resets to 0

Meanwhile, your BLP on other items is tracked separately.

## Enabling BLP

Officers enable BLP in **Guild Settings** under the scoring section:
- **Increment** - How many points to add each time (e.g., 0.5)
- **Maximum** - The cap on BLP bonus (e.g., 5)

## Resetting BLP

If your guild accrued BLP during testing, officers can zero it with **Hard reset** in the bad luck prevention settings. It sets an anchor date. Raids before that date stop counting toward BLP, so everyone restarts at zero.

Nothing is deleted: loot and attendance history stay intact, and clearing the anchor brings the old values back.

To wipe the underlying test data as well, the guild owner can use **Reset guild data** in the Guild Settings danger zone. That clears raid history, attendance, loot awards and donations while keeping members, their loot lists, roles and settings.

## Where to see BLP

- **Overview** page - Your "Next in line" items show individual BLP values (e.g., "+1.50 BLP")
- **Master Sheet** - The item candidate comparison shows BLP as part of each candidate's score breakdown

## Important notes

- BLP only triggers when loot is **awarded through Raid Tracking**, not when items drop in-game
- You must have the item on your **approved** loot list and have **attended** the raid to be eligible
- BLP is per item, so winning one item doesn't reset your BLP on other items
        `,
      },
      {
        slug: 'how-to-create-list-for-new-phase',
        title: 'How do I make a Loot List for a new phase?',
        description: 'How to enable new raid tiers and create lists for Phase 2 and beyond',
        content: `
# How do I make a Loot List for a new phase?

If you only see Phase 1 items on your Loot List, your guild needs to **enable the raid tier** for the new phase first.

## For officers

1. Click the **gear icon** next to your guild name in the sidebar to open Guild Settings
2. Find your expansion (e.g., Burning Crusade)
3. Click the raid tier you want to enable (e.g., SSC / TK for Phase 2)
4. Toggle **Loot** on to include those items in Loot Lists

Once the tier is enabled, all raiders can see and rank items from that phase.

## For raiders

If you don't see items from a new phase, ask your officers to enable the raid tier in Guild Settings. You can't enable tiers yourself.

Once the tier is active:

1. Go to **Loot List** in the sidebar
2. Select the new phase from the phase selector
3. Rank items and submit for review

You can have separate Loot Lists for each phase. Your Phase 1 list stays active while you work on Phase 2.
        `,
      },
      {
        slug: 'exporting-to-gargul',
        title: 'Exporting your list to Gargul',
        description: 'Get your Loot List into the Gargul addon in-game',
        content: `
# Exporting your list to Gargul

LootList+ exports your guild's priorities in a format Gargul reads, so they show up in-game.

## How to export

1. Open the **Master Sheet** (you need the **Manage loot** permission)
2. Click **Export to Gargul**. The priorities are copied to your clipboard
3. In game, type \`/gl dft\`
4. Paste into the box and click **Import**

Export and import again before each raid so the addon stays current. For the whole loop, including bringing the night's loot back, see **Using Gargul with LootList+**.

## A new raider is missing from the export

New members are included even before they're fully rostered. If someone's missing:

- Confirm they've actually **joined the team** in the app (Guild → Members / Raid Teams)
- Make sure you **re-exported** after they joined. An old export won't have them
- Check they have an **approved** Loot List if your export only includes approved lists

If they're in the guild and still missing from a fresh export, file it with 🐛 in Discord so an officer can take a look.
        `,
      },
      {
        slug: 'addon-and-companion',
        title: 'The addon and companion app',
        description: 'Install the in-game addon and keep it in sync',
        content: `
# The addon and companion app

LootList+ has an in-game **addon** that shows loot suggestions during raids, and a desktop **companion app** that keeps it in sync with the website.

## What each does

- **Addon** (in-game): shows master-loot suggestions based on your guild's live rankings, so officers can award quickly. It records the awards and who attended.
- **Companion app** (desktop): syncs data between the website and the addon's saved variables, and can auto-detect your WoW install. It sends the addon's awards and attendance to **Raid Tracking**.

## Getting the addon

Ask us on Discord for the latest version, then copy the LootList+ addon folder into your WoW AddOns folder.

## Without the addon

You don't need it. On the website, **Record loot** on a raid day in **Raid Tracking** logs a drop in three picks, and **Import data** takes a Gargul export.

## Do I need the companion?

The addon shows your latest synced data. The companion app keeps that data fresh for you. Without it, you export and import by hand, so most officers who award loot during the raid will want it.

## "Out of sync"

If the addon says it's out of sync, run the companion app (or re-import your export) to refresh. Make sure you're on the current addon version too.
        `,
      },
    ],
  },
]

// Glossary terms for the help page and dashboard tooltips
export interface GlossaryTerm {
  term: string
  definition: string
  articleSlug?: string
}

export const glossaryTerms: GlossaryTerm[] = [
  {
    term: 'Allocation points',
    definition:
      'Points spent when ranking Reserved or Limited items in a bracket. Each costs 1 point, Unlimited costs 0. The per-bracket limit is set by your officers (default 3).',
    articleSlug: 'submitting-loot-list',
  },
  {
    term: 'Attendance score',
    definition:
      'Points earned from attending raids within the rolling window. Added directly to your Loot Score.',
    articleSlug: 'attendance-tracking',
  },
  {
    term: 'Attendance tiers',
    definition:
      'Attendance milestones (High, Mid, Low) that unlock bonus points. Set by officers.',
    articleSlug: 'attendance-tracking',
  },
  {
    term: 'Bad luck protection',
    definition:
      'Per-item bonus that increases each time you lose out on a specific item. Resets when you receive it. Tracked separately for every item on your list. Must be enabled by officers.',
    articleSlug: 'what-is-blp',
  },
  {
    term: 'Brackets',
    definition:
      'Priority tiers on your Loot List. Bracket 1 (50-48) is the highest priority, down to Bracket 4 (41-39). Items in higher brackets get bigger score bonuses.',
    articleSlug: 'submitting-loot-list',
  },
  {
    term: 'Classification',
    definition:
      'Item demand tier set by officers. Reserved and Limited items cost 1 allocation point each. Unlimited items cost 0 points.',
    articleSlug: 'loot-management',
  },
  {
    term: 'Loot Council',
    definition:
      'When enabled on an item, officers decide the winner instead of using Loot Score. Used for progression-critical items.',
    articleSlug: 'loot-council-role',
  },
  {
    term: 'Loot List',
    definition:
      'The items you want, ranked from 50 (most wanted) down to 1, with up to two items per rank. An officer reviews it. Higher rank = higher priority when that item drops.',
    articleSlug: 'submitting-loot-list',
  },
  {
    term: 'Loot Score',
    definition:
      'Your combined priority number: Rank + Attendance + Role bonus - Trial penalty + Bad luck protection. Determines who gets loot.',
    articleSlug: 'understanding-priority',
  },
  {
    term: 'Master Sheet',
    definition:
      'Every approved Loot List in one view. Shows who has priority on each item during raids.',
    articleSlug: 'master-sheet',
  },
  {
    term: 'Rank',
    definition:
      'Position of an item on your Loot List (50 = highest, 1 = lowest). The biggest factor in your Loot Score.',
    articleSlug: 'submitting-loot-list',
  },
  {
    term: 'Role bonus',
    definition:
      'A guild-configured score modifier based on your role (Guild Master, Officer, Member, etc.). Most members have 0.',
    articleSlug: 'understanding-priority',
  },
  {
    term: 'Trial penalty',
    definition:
      'Score penalty applied to trial members, giving established raiders priority. Removed when promoted to full member.',
    articleSlug: 'understanding-priority',
  },
  {
    term: 'Excused absence',
    definition:
      'Attendance status set by officers. Left out of your score entirely, so it doesn\'t count against your attendance percentage.',
    articleSlug: 'attendance-tracking',
  },
  {
    term: 'Vacation week',
    definition:
      'A week off you bank by making every raid for a number of weeks in a row, if your guild uses them. Raids you miss that week count as made.',
    articleSlug: 'attendance-tracking',
  },
  {
    term: 'Raid Mode',
    definition:
      'Compact Master Sheet view for officers during raids. Search for an item and see its top 3 candidates. Click to expand the full comparison.',
    articleSlug: 'master-sheet',
  },
  {
    term: 'Setup Guide',
    definition:
      'Checklist shown to officers on the Overview page for new guilds. Tracks 5 setup steps and ticks them off as you go.',
    articleSlug: 'guild-setup',
  },
  {
    term: 'Locked rank',
    definition:
      'A rank on your Loot List that holds an item you received from your approved list. When your guild turns on Lock awarded ranks, it stays locked to that item for the rest of the tier.',
    articleSlug: 'submission-statuses',
  },
]

// Helper function to find an article by slug
export function findArticle(slug: string): { article: HelpArticle; category: HelpCategory } | null {
  for (const category of helpCategories) {
    const article = category.articles.find((a) => a.slug === slug)
    if (article) {
      return { article, category }
    }
  }
  return null
}

// Helper function to get all articles (flattened)
export function getAllArticles(): Array<HelpArticle & { categoryId: string; categoryTitle: string }> {
  return helpCategories.flatMap((category) =>
    category.articles.map((article) => ({
      ...article,
      categoryId: category.id,
      categoryTitle: category.title,
    }))
  )
}
