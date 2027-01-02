# Copy log, December 2026

Every user-facing line changed on the `copy/humanize-app-text` branch, as before and after, for owner sign-off.
The voice rules are in `WRITING.md` at the repo root. The patterns come from the humanizer skill in `.claude/skills/humanizer/`.

## Read these first

These changes do more than tidy a sentence.

1. **Homepage loot section.** The heading "the decision is already explainable" is now "everyone can see who's next".
2. **Homepage how it works.** "A simple 50-level system" now says raiders rank from 50 down to 1.
3. **Two homepage headings.** "Set up your guild and start getting loot in minutes" is now "Set up your guild in three steps". "A better way to run loot" is now "Sort out your guild's loot", and it also closes the blog and compare pages.
4. **DKP blog post.** A promise of "no arguments" is now "fewer arguments".
5. **Blog headings.** Generic ones such as "The Bottom Line" now say what the section is about. Titles, H1s and URLs did not change.
6. **Blog closings.** Some closing lines and short wrap-up sections that repeated the post are gone.
7. **First-person posts and the compare page Q&A.** These are in your voice. Check they still sound like you.
8. **Old changelog entries.** Wording only. Dates and the newest entries were left alone, so nothing posts to Discord again.
9. **Help bot prompt.** It now has a style rule, so its answers and draft articles follow the same voice.

## Left alone on purpose

Customer quotes, the research report, privacy and terms, boss quotes and item flavor text, blog titles, and the hero line "Epic loot deserves an epic system."

## All changes


### `app/blog/dkp-is-dead-what-classic-guilds-use-in-2026/page.tsx`

- Before: 'DKP had its time, but Classic guilds in 2026 have moved on. Here\'s what replaced it, why, and what the best guilds are running today.'
  After: "Most Classic guilds have moved off DKP. Where it breaks down, how loot council, EPGP, soft reserve and priority lists compare, and how to switch."
- Before: 'DKP had its time, but Classic guilds in 2026 have moved on. Here\'s what replaced it and what the best guilds are running today.'
  After: "Most Classic guilds have moved off DKP. Where it breaks down, and how loot council, EPGP, soft reserve and priority lists compare."
- Before: 'DKP had its time, but Classic guilds in 2026 have moved on. Here\'s what replaced it, why, and what the best guilds are running today.'
  After: "Most Classic guilds have moved off DKP. Where it breaks down, how loot council, EPGP, soft reserve and priority lists compare, and how to switch."
- Before: DKP had a good run. It carried guilds through Molten Core, Black Temple, and every expansion in between. But Classic guilds in 2026 have largely moved on, and for good reason.
  After: DKP had a good run. It carried guilds through Molten Core, Black Temple, and every expansion in between. Classic guilds in 2026 have largely moved on.
- Before: If you're starting a Classic guild today and your first instinct is to set up DKP, pause. Not because DKP is a bad idea in theory, but because the problems it was designed to solve have better solutions now. And the problems DKP creates? Those haven't gone away.
  After: If you're starting a Classic guild today and your first instinct is to set up DKP, look at the alternatives first. The problems it was designed to solve have better solutions now, and the problems it creates are still there.
- Before: Credit where it's due. DKP solved a real problem when it was invented: it gave guilds a way to reward consistent raiders over casual ones. Show up, earn points. Spend points on loot. Simple, transparent, and better than anything that came before it.
  After: DKP gave guilds a way to reward consistent raiders over casual ones. You showed up, earned points, and spent them on loot. It was simple, everyone could see the numbers, and it beat anything that came before it.
- Before: The core insight was correct: attendance and commitment should translate into loot priority. A raider who shows up every Tuesday and Thursday for two months has earned something that a raider who appears for farm night shouldn't be able to roll over.
  After: The idea behind it was right. A raider who shows up every Tuesday and Thursday for two months has earned something that a raider who appears for farm night shouldn't be able to roll over.
- Before: DKP turned that into math, and math feels fair. At least at first.
  After: DKP turned that into math, and math feels fair for a while.
- Before: The longer a guild runs DKP, the more its flaws start to show. And by 2026, Classic guilds have seen these patterns play out enough times to know they're not edge cases. They're built into the system.
  After: The longer a guild runs DKP, the more its flaws show. By 2026, Classic guilds have seen these four often enough to know they come with the system.
- Before: The rational DKP strategy is to spend as little as possible. Raiders sit on their points for weeks or months waiting for their one bis item, letting upgrades rot or go to offspecs. This is objectively bad for your raid's progression, but the system incentivizes it.
  After: The rational DKP strategy is to spend as little as possible. Raiders sit on their points for weeks or months waiting for their one bis item, letting upgrades rot or go to offspecs. That hurts your raid's progression, and the system pays them to do it.
- Before: Points accumulate faster than they drain. Veterans amass pools of DKP that new recruits can never catch up to. Some guilds do periodic resets or decay systems, but those create their own set of complaints. You're patching the symptom, not the cause.
  After: Points accumulate faster than they drain. Veterans build up pools of DKP that new recruits can never catch up to. Some guilds run periodic resets or decay, which create their own set of complaints and leave the cause in place.
- Before: Newer raiders don't always know what to spend on. They burn DKP on marginal upgrades while a veteran waits and snipes the trophy item. The system punishes inexperience, which is a rough look when you're trying to build your roster.
  After: Newer raiders don't always know what to spend on. They burn DKP on marginal upgrades while a veteran waits and snipes the trophy item. Punishing inexperience is a rough look when you're trying to build your roster.
- Before: Someone has to track all of this. Every raid, every loot event, every point adjustment. DKP bots and addons help, but they break, they lose data, and they still require an officer to babysit. That's time officers could spend on, you know, actually leading the raid.
  After: Someone has to track every raid, every loot event, and every point adjustment. DKP bots and addons help, but they break, they lose data, and they still need an officer to babysit them. That officer could be leading the raid.
- Before: There isn't one system that universally replaced DKP. What happened instead is that guilds realized they had a spectrum of options, each trading off transparency against flexibility. Here are the main ones Classic guilds are running in 2026.
  After: No single system replaced DKP everywhere. Guilds have several options, and each one trades some transparency for flexibility or the other way around. These are the main ones Classic guilds are running in 2026.
- Before: The most popular system in competitive guilds. A panel of officers decides who gets each item based on performance, attendance, and upgrade value. It's flexible and generally produces good loot distribution.
  After: This is the most popular system in competitive guilds. A panel of officers decides who gets each item based on performance, attendance, and upgrade value. It's flexible and generally produces good loot distribution.
- Before: The downside: it's only as good as your officers. Bias creeps in, even unintentionally. And the lack of transparency breeds suspicion. "Why did the GM's friend get the weapon over me?" is a question that kills guilds, whether or not the answer is legitimate.
  After: It's also only as good as your officers. Bias creeps in, even unintentionally, and raiders who can't see the reasoning get suspicious. "Why did the GM's friend get the weapon over me?" is a question that kills guilds, whether or not the answer is legitimate.
- Before: Effort Points / Gear Points. A refinement of DKP that factors in what you've received, not just what you've earned. Your priority is your EP divided by your GP, so spending on loot actually costs you priority. It fixes the hoarding problem elegantly.
  After: Effort Points / Gear Points is a refinement of DKP that counts what you've received as well as what you've earned. Your priority is your EP divided by your GP, so spending on loot actually costs you priority. That fixes hoarding.
- Before: EPGP is better than DKP in most ways, but it still suffers from the management burden and the inflation problem (just slower). And the ratio math confuses some raiders, which works against the transparency that point systems are supposed to provide.
  After: EPGP is better than DKP in most ways, but it still has the management burden, and inflation still happens (just slower). The ratio math also confuses some raiders, which makes a point system harder to trust.
- Before: Each raider picks 1-2 items they want per raid. If the item drops, only reservers can roll on it. Simple, low overhead, and popular for pugs and casual guilds.
  After: Each raider picks 1-2 items they want per raid. If the item drops, only reservers can roll on it. It takes very little work to run, so it's popular for pugs and casual guilds.
- Before: For serious progression, soft reserve falls short. It doesn't reward attendance, doesn't consider upgrade value, and gives the same chance to someone who shows up once a month as someone who's been there every week.
  After: For serious progression, soft reserve falls short. It doesn't reward attendance, doesn't consider upgrade value, and gives someone who shows up once a month the same chance as someone who's been there every week.
- Before: The approach that's been gaining the most traction. Each raider submits a ranked list of the items they want, before the raid. When an item drops, the raider who ranked it highest on their list, weighted by attendance and other factors, gets it.
  After: This is the approach gaining the most traction. Each raider submits a ranked list of the items they want before the raid. When an item drops, it goes to the raider who ranked it highest on their list, weighted by attendance and other factors.
- Before: This solves most of DKP's problems at once. There's no hoarding because you declare your priorities in advance. No inflation because there are no points to accumulate. No knowledge gap because every raider has to think about what they actually need before the first pull. And the priority order is visible to everyone, so there's no "why did they get it" arguments.
  After: That covers most of DKP's problems at once. Nobody hoards, because you declare your priorities in advance. Nothing inflates, because there are no points to accumulate. Newer raiders have to think about what they actually need before the first pull. And everyone can see the priority order, so there are fewer "why did they get it" arguments.
- Before: The shift toward priority lists tracks with a broader change in how Classic guilds operate in 2026. Rosters are smaller, expectations are higher, and raiders have less patience for systems that feel opaque or gameable.
  After: Rosters are smaller in 2026, expectations are higher, and raiders have less patience for systems that feel opaque or gameable.
- Before: Priority lists work because they align incentives correctly:
  After: What changes when a guild runs them:
- Before: <strong>Raiders think about gear before raid night.</strong> This means fewer impulse rolls, fewer "wait, that's actually bis for me" moments, and faster loot distribution during the raid.
  After: <strong>Raiders think about gear before raid night.</strong> You get fewer impulse rolls and fewer "wait, that's actually bis for me" moments, and loot goes out faster during the raid.
- Before: <strong>Attendance matters without points.</strong> When your attendance multiplies your list ranking, showing up consistently directly improves your position. No hoarding required.
  After: <strong>Attendance matters without points.</strong> When your attendance multiplies your list ranking, showing up consistently improves your position directly, with nothing to hoard.
- Before: <strong>The math is visible.</strong> Everyone can see where they stand before the item drops. The decision is already made. This eliminates most loot drama at the source.
  After: <strong>The math is visible.</strong> Everyone can see where they stand before the item drops, which heads off most loot drama.
- Before: <strong>Officers spend less time on loot.</strong> No points to track per raid, no council deliberation per item. The system runs itself once it's set up.
  After: <strong>Officers spend less time on loot.</strong> There are no points to track per raid and no council debate per item once it's set up.
- Before: Regardless of system, the guilds that don't have loot problems tend to share a few traits:
  After: The guilds that don't have loot problems tend to share a few traits, whichever system they run:
- Before: <strong>Rules are public before they matter.</strong> Every raider knows how loot works before they join, not after they've lost a roll.
  After: <strong>Rules are public before they matter.</strong> Every raider knows how loot works before they join, so nobody learns the rules by losing a roll.
- Before: <strong>Data is transparent.</strong> Attendance records, loot history, priority scores. If a raider can't check the numbers themselves, the system doesn't feel fair, no matter how fair it actually is.
  After: <strong>Raiders can check the data.</strong> That means attendance records, loot history, and priority scores. If a raider can't check the numbers themselves, the system doesn't feel fair, no matter how fair it actually is.
- Before: <strong>Attendance is the foundation.</strong> Every good loot system weights attendance heavily. The method of weighting differs, but the principle is universal: show up, get rewarded.
  After: <strong>Attendance counts for a lot.</strong> Every good loot system weights it heavily, even though the method differs.
- Before: <strong>The system is automated.</strong> Manual tracking breaks down. The officer who was running the spreadsheet quits the game, and suddenly the guild has no loot data from the last three weeks. Tools that handle this automatically don't take breaks.
  After: <strong>The system is automated.</strong> Manual tracking breaks down. The officer who was running the spreadsheet quits the game, and suddenly the guild has no loot data from the last three weeks.
- Before: If your guild is still running DKP and you're seeing the hoarding and inflation problems, you don't need to blow everything up overnight. Here's a practical path:
  After: If your guild is still running DKP and you're seeing the hoarding and inflation problems, you don't need to blow everything up overnight. Here's the order I'd do it in:
- Before: <strong>Acknowledge the problems openly.</strong> If your officers are already talking about DKP issues, bring the conversation to the guild. Raiders respect honesty more than pretending the system is fine.
  After: <strong>Say it out loud.</strong> If your officers are already talking about DKP issues, bring the conversation to the guild. Raiders respect that more than pretending the system is fine.
- Before: <strong>Use a tool, not a spreadsheet.</strong> If you're switching systems, don't rebuild the management overhead in a new format. Use something purpose-built.{' '} <a href={APP_URL}>LootList+</a> handles priority lists, attendance tracking, and score calculation in one place, so the switch is simpler than maintaining what you had before.
  After: <strong>Use a tool built for it.</strong> If you move to a new system and run it from a spreadsheet, you've rebuilt the same overhead. <a href={APP_URL}>LootList+</a> handles priority lists, attendance tracking, and score calculation in one place, so it's less work than what you had before.
- Before: <strong>Give it a full tier before judging.</strong> Any loot system feels weird for the first few weeks. The real test is whether, after 6-8 weeks, your raiders feel the system is fair and your officers aren't burning out maintaining it.
  After: <strong>Give it a full tier before judging.</strong> Any loot system feels weird for the first few weeks. After 6-8 weeks, ask whether your raiders feel the system is fair and whether your officers are burning out maintaining it.
- Before: The Bottom Line
  After: What I'd Pick Today
- Before: DKP was a smart solution to a 2004 problem. But the Classic community in 2026 has iterated past it. The core principle still holds: reward the people who show up. The mechanism has evolved.
  After: DKP was a smart solution to a 2004 problem, and its main idea still holds: reward the people who show up.
- Before: If you're building or rebuilding a loot system today, start with what you want it to accomplish: transparency, fairness, low officer overhead, and alignment between showing up and getting gear. Then pick the system that delivers those outcomes with the least friction.
  After: If you're building or rebuilding a loot system today, write down what you want from it first. Can raiders see why an item went where it did? Does showing up get you gear? How many officer hours does it cost? Then pick the system that gets you there with the least friction.
- Before: For most Classic guilds in 2026, that's a priority list system backed by automated attendance tracking. Not because it's trendy, but because it solves the problems that DKP couldn't.
  After: For most Classic guilds in 2026, that's a priority list system backed by automated attendance tracking, because it solves the problems that DKP couldn't.
- Before: Ready to move on from DKP?{' '} <a href={APP_URL}>LootList+</a> gives your guild priority lists, attendance tracking, and transparent scoring. Set it up before your next raid tier and let the system do the work.
  After: <a href={APP_URL}>LootList+</a> gives your guild priority lists, attendance tracking, and scores every raider can check. If you're moving off DKP, set it up before your next raid tier.

### `app/blog/guild-recruitment-guide-find-raiders-who-stay/page.tsx`

- Before: Recruiting a raider is easy. Recruiting one who's still showing up six weeks later is the actual problem. Most guilds are great at the first part and terrible at the second. Here's how to fix both ends of the funnel.
  After: Recruiting a raider is easy. Recruiting one who's still showing up six weeks later is harder, and most guilds are great at the first part and terrible at the second. This is how I'd work on both.
- Before: Every guild officer has watched it happen. A promising recruit joins. They parse purple on week one. They're online for every invite. Then week three hits, attendance slips, week four they ghost the Discord, and by week five the officer is back on the recruitment forums looking for another shadow priest.
  After: Every guild officer has watched it happen. A promising recruit joins and parses purple on week one. They're online for every invite. Then week three hits and attendance slips, week four they ghost the Discord, and by week five the officer is back on the recruitment forums looking for another shadow priest.
- Before: Recruitment is a retention problem disguised as a sourcing problem. Most guilds optimize for filling seats and wonder why the seats keep emptying. The guilds that solve this aren't recruiting harder. They're filtering smarter.
  After: Most guilds work on filling seats and then wonder why the seats keep emptying. The ones that solve this filter better before the trial starts, and look after the recruit once it does.
- Before: Before you can recruit raiders who stay, you have to understand why the ones who leave actually leave. It's rarely about loot or progression. Those are the symptoms. The real reasons cluster into four categories.
  After: Before you can recruit raiders who stay, you have to understand why the others leave. Recruits will usually tell you it was loot or progression, but it's rarely about either one. The reasons I see fall into four groups.
- Before: They thought your guild was a sweaty progression team and you run two casual nights a week. Or they thought you were chill and you require flask logs and 95+ parses. The first time expectations and reality diverge, the recruit starts mentally packing their bags.
  After: They thought your guild was a sweaty progression team and you run two casual nights a week. Or they thought you were chill and you require flask logs and 95+ parses. The first time what they expected and what you run don't match, the recruit starts mentally packing their bags.
- Before: This is your fault, not theirs. Your recruitment post is the contract. If it sells a vibe you don't actually deliver, you'll keep losing people in week three.
  After: This is your fault, not theirs. If your recruitment post sells a vibe you don't actually deliver, you'll keep losing people in week three.
- Before: People stay where they have friends. A raider who knows three people in your guild by name is dramatically harder to lose than one who only knows their officer contact. If your onboarding ends at "okay, see you Tuesday," you have no anchor and you're relying on raid performance to keep them. That's a thin thread.
  After: People stay where they have friends. A raider who knows three people in your guild by name is much harder to lose than one who only knows their officer contact. If your onboarding ends at "okay, see you Tuesday," the only thing keeping them is how the raid goes.
- Before: 3. The trial felt punitive, not welcoming
  After: 3. The trial felt like a punishment
- Before: Some guilds run trials like a hazing ritual. No loot, no voice, no slack on mistakes. The thinking is that trials should earn their spot. The result is that trials feel like second-class citizens for a month and decide it's not worth it.
  After: Some guilds run trials like a hazing ritual, with no loot, no voice, and no slack on mistakes. The thinking is that trials should earn their spot. What happens is that trials feel like second-class citizens for a month and decide it's not worth it.
- Before: A trial period is reasonable. A trial period that signals "we don't actually want you yet" isn't. The point of the trial is to evaluate fit, not to test how much they'll tolerate.
  After: A trial period is reasonable as long as it's there to evaluate fit. If it tells people "we don't actually want you yet," you're just testing how much they'll tolerate.
- Before: A new raider needs to see, within their first few weeks, that the system will reward them eventually. If your guild gives all the gear to the top 10 mains for the first two months of a tier, your trials are watching upgrades go elsewhere with no visible end to the pattern. Of course they bounce.
  After: A new raider needs to see, within their first few weeks, that the system will reward them eventually. If your guild gives all the gear to the top 10 mains for the first two months of a tier, your trials are watching upgrades go elsewhere with no end in sight. Of course they bounce.
- Before: This is fixable with transparency. When trials can see exactly{' '} <a href="/blog/how-to-set-up-a-fair-loot-system-for-your-wow-guild"> how the loot system works </a>{' '} and what their score path looks like, they can do the math themselves. "Three more weeks of attendance and I'm competitive on tier tokens" is a reason to stay. "I have no idea when I'll get loot" is a reason to leave.
  After: You fix this by showing them. When trials can see exactly <a href="/blog/how-to-set-up-a-fair-loot-system-for-your-wow-guild">how the loot system works</a> and where their score is heading, they can do the math themselves. "Three more weeks of attendance and I'm competitive on tier tokens" is a reason to stay. "I have no idea when I'll get loot" is a reason to leave.
- Before: The job of a recruitment post isn't to attract every warm body. It's to attract the right ones and repel the wrong ones. A post that tries to appeal to everyone gets clicks from people who would've washed out in week two anyway.
  After: A recruitment post should attract the right raiders and put off the wrong ones. If it tries to appeal to everyone, you get clicks from people who would've washed out in week two anyway.
- Before: The first three lines should be unambiguous: server, faction, raid days, raid times (with timezone), and current progression. If a recruit has to scroll to find any of these, you're wasting their time and yours. People who would have applied anyway will. People who can't make Tuesday and Thursday nights will self-select out.
  After: The first three lines should be unambiguous: server, faction, raid days, raid times (with timezone), and current progression. If a recruit has to scroll to find any of these, you're wasting their time and yours. People who can't make Tuesday and Thursday nights will rule themselves out.
- Before: Vague language attracts vague applicants. "We expect good attendance" means nothing. "We require 90% attendance over a rolling 4-week window, with at least one week of notice for planned absences" means something. The first version recruits people who think they have "good attendance." The second recruits people who know what 90% actually means.
  After: "We expect good attendance" means nothing, because everyone who applies thinks they have it. "We require 90% attendance over a rolling 4-week window, with at least one week of notice for planned absences" gives them something to check themselves against.
- Before: The same applies to performance. "We want good players" is filler. "75th percentile parses on prog bosses, 90th by farm" is a filter.
  After: The same applies to performance. "We want good players" is filler. "75th percentile parses on prog bosses, 90th by farm" tells people whether to apply.
- Before: Loot system is the second-biggest reason raiders join or leave. Don't hide it. If you run a{' '} <a href="/blog/loot-priority-lists-vs-loot-council"> priority list system </a>, say so and explain how it works in two sentences. If you run loot council, say that and explain what factors the council weighs. Recruits with strong opinions either way will self-select.
  After: Loot system is the second-biggest reason raiders join or leave, so don't hide it. If you run a <a href="/blog/loot-priority-lists-vs-loot-council">priority list system</a>, say so and explain how it works in two sentences. If you run loot council, say that and explain what factors the council weighs. Recruits with strong opinions either way will sort themselves out.
- Before: Show, don't hype
  After: Give evidence
- Before: Skip the "we're a tight-knit family who loves to have fun" opener. Every guild claims that. Instead, show evidence: how long has the core been together, what was your last tier's clear time, how many of your raiders are returning from previous expansions. Specifics signal competence. Adjectives signal a template.
  After: Skip the "we're a tight-knit family who loves to have fun" opener. Every guild claims that. Say how long the core has been together, what your last tier's clear time was, and how many of your raiders are returning from previous expansions.
- Before: Length, expectations, loot access, and what success looks like. "2-week trial. Full loot access (no penalty). Promotion decision at the end based on attendance and performance. We'll give you direct feedback at the halfway mark." That's a contract a recruit can evaluate. "Trials are at officer discretion" isn't.
  After: Cover length, expectations, loot access, and what success looks like. "2-week trial. Full loot access (no penalty). Promotion decision at the end based on attendance and performance. We'll give you direct feedback at the halfway mark." A recruit can evaluate that. They can't do anything with "Trials are at officer discretion."
- Before: Most guild applications are too long and ask the wrong questions. They want logs, gear profiles, UI screenshots, raid history going back four expansions. Half of that is information you'll never actually use to decide.
  After: Most guild applications are too long and ask the wrong questions. They want logs, gear profiles, UI screenshots, and raid history going back four expansions. You'll never use half of that to decide.
- Before: <strong>Logs from the last 2 tiers.</strong> One link, any parse site. You want to see consistency, not their single best pull.
  After: <strong>Logs from the last 2 tiers.</strong> One link, any parse site. You're looking for consistency, so ignore their single best pull.
- Before: <strong>Why are you leaving your current guild?</strong>{' '} The most predictive single question on any application. Look for specifics. "Schedule conflict" is fine. "Drama with leadership" needs follow-up. "They're too casual / not progressing" from someone with 50th-percentile parses is a red flag.
  After: <strong>Why are you leaving your current guild?</strong> This is the most predictive question on any application. Look for specifics. "Schedule conflict" is fine. "Drama with leadership" needs follow-up. "They're too casual / not progressing" from someone with 50th-percentile parses is a red flag.
- Before: <strong>Anything you want us to know?</strong> A catch-all that surfaces things you forgot to ask. The best recruits use it to ask thoughtful questions back.
  After: <strong>Anything you want us to know?</strong> This picks up whatever you forgot to ask. The best recruits use it to ask thoughtful questions back.
- Before: That's it. Five questions, ten minutes to fill out. You'll get more applications and the quality goes up. Long forms filter for people willing to fill out long forms, not people who will make good raiders.
  After: Five questions take ten minutes to fill out. You'll get more applications and the quality goes up, because a long form mostly selects for people willing to fill out long forms.
- Before: Running a Trial That Earns Retention
  After: Running a Trial That Keeps People
- Before: The trial period is where most guilds lose recruits they actually wanted to keep. The fix isn't to relax standards. It's to make the trial a real onboarding experience instead of a holding pattern.
  After: The trial period is where most guilds lose recruits they actually wanted to keep. You can fix that without relaxing your standards, by onboarding people during the trial instead of leaving them in a holding pattern.
- Before: Pair every trial with a veteran raider whose job is to answer questions, invite them to off-night content, and check in mid-week. This is the single highest-leverage thing you can do for retention. It's also the thing 90% of guilds skip because nobody volunteered for it.
  After: Pair every trial with a veteran raider whose job is to answer questions, invite them to off-night content, and check in mid-week. Nothing else you do will help retention more. It's also the thing 90% of guilds skip because nobody volunteered for it.
- Before: The buddy isn't evaluating performance. The buddy is making sure the trial has at least one person who notices when they're struggling. That's the social anchor we talked about earlier.
  After: Leave the performance review to the officers. The buddy is there so the trial has at least one person who notices when they're struggling.
- Before: Trials with no loot access feel like extras. Trials with loot access feel like raiders. The math people use to justify locking out trials ("they might leave with our gear") is almost always smaller than the math of losing trials because they had no incentive to stay. Give them the same priority everyone else has, maybe with a small attendance modifier that decays. Then explain it clearly.
  After: Trials with no loot access feel like extras. Guilds justify locking them out with "they might leave with our gear," but that almost always costs less than losing trials who had no incentive to stay. Give them the same priority everyone else has, maybe with a small attendance modifier that decays, and explain it clearly.
- Before: If your system has a trial penalty, show them when it expires. A trial who can see "your -2 trial modifier ends on June 18" understands the deal. A trial who feels vaguely deprioritized doesn't.
  After: If your system has a trial penalty, show them when it expires. A trial who can see "your -2 trial modifier ends on June 18" understands the deal. One who feels vaguely deprioritized doesn't.
- Before: Halfway through the trial, send a direct message that says what they're doing well and what they need to fix before the end. Two bullet points each. Don't soften it; vague feedback is worse than honest feedback. Most trials want to know exactly where they stand and never get told.
  After: Halfway through the trial, send a direct message that says what they're doing well and what they need to fix before the end, two bullet points each. Don't soften it; vague feedback is worse than honest feedback. Most trials want to know exactly where they stand and never get told.
- Before: This conversation does two things. It gives the recruit a concrete path to promotion, and it tells you whether they can take feedback. A recruit who responds with "thanks, I'll work on that" and improves is keeper material. One who gets defensive about basic feedback will be a problem forever.
  After: The recruit gets a concrete path to promotion, and you find out whether they can take feedback. Someone who responds with "thanks, I'll work on that" and improves is keeper material. Someone who gets defensive about basic feedback will be a problem forever.
- Before: Make the promotion decision visible
  After: Tell them how it ended
- Before: When the trial ends, tell them in the moment. Don't leave them wondering whether they're a raider now. If the answer is yes, announce it in guild chat and welcome them properly. If the answer is no, tell them privately, briefly, and without theater. Either way, they'll respect a clean decision more than a drifting one.
  After: When the trial ends, tell them in the moment. Don't leave them wondering whether they're a raider now. If the answer is yes, announce it in guild chat and welcome them properly. If the answer is no, tell them privately, briefly, and without theater.
- Before: Retention data from a lot of guilds shows the same pattern. If a recruit makes it past day 30, they tend to stick around for the tier. If they leave, it almost always happens in the first 21 days. Which means your onboarding window is short and the stakes are high.
  After: Retention data from a lot of guilds shows the same pattern. If a recruit makes it past day 30, they tend to stick around for the tier. If they leave, it almost always happens in the first 21 days. That doesn't give you long.
- Before: A few small things move the needle a lot during this window:
  After: A few small things help a lot during this window:
- Before: <strong>Get their character into the guild systems immediately.</strong> Loot list, attendance tracker, Discord roles, raid signup. Nothing makes a recruit feel more like an outsider than waiting three weeks for someone to add them to the actual tools.
  After: <strong>Get their character into the guild systems immediately.</strong> That means loot list, attendance tracker, Discord roles, and raid signup. Nothing makes a recruit feel more like an outsider than waiting three weeks for someone to add them.
- Before: <strong>Mention them in raid recaps.</strong>{' '} "Welcome to NewRaider, who picked up their first kill with us tonight" takes 5 seconds and creates a moment they'll remember.
  After: <strong>Mention them in raid recaps.</strong> "Welcome to NewRaider, who picked up their first kill with us tonight" takes 5 seconds, and they'll remember it.
- Before: <strong>Invite them to off-night content.</strong>{' '} Achievements, alt runs, M+, whatever your guild does outside of raid. The friendships that keep raiders are almost always built off-night.
  After: <strong>Invite them to off-night content.</strong> Achievements, alt runs, M+, whatever your guild does outside of raid. The friendships that keep raiders almost always start there.
- Before: <strong>Check in after their first wipe night.</strong>{' '} Their first bad raid will happen. How you handle it shapes their impression of the guild for months. A casual "tough night, we'll get them tomorrow" in DMs goes a long way.
  After: <strong>Check in after their first wipe night.</strong> Their first bad raid will happen, and how you handle it shapes their impression of the guild for months. A casual "tough night, we'll get them tomorrow" in DMs goes a long way.
- Before: If you're always recruiting, the problem isn't recruitment. It's retention. The leak is somewhere in your guild experience and the recruits coming in are washing back out before they ever stabilize.
  After: If you're always recruiting, you have a retention problem. Something in your guild is sending recruits back out before they settle in.
- Before: When that's happening, the answer isn't to post harder on the forums. It's to ask the last five people who left why they actually left, and listen for the patterns. Was it loot? Was it{' '} <a href="/blog/the-officer-burnout-problem-and-how-to-fix-it"> officer behavior </a>? Was it raid leadership? Was it scheduling? Was it that your trial process made them feel disposable?
  After: Posting harder on the forums won't help. Ask the last five people who left why they actually left, and look for the pattern. Was it loot? Was it <a href="/blog/the-officer-burnout-problem-and-how-to-fix-it">officer behavior</a>? Was it raid leadership? Was it scheduling? Was it that your trial process made them feel disposable?
- Before: Fix the leak. Then recruit. Otherwise you're pouring raiders into a bucket with a hole in the bottom and wondering why the bucket is always empty.
  After: Fix that first, then recruit. Otherwise you're pouring raiders into a bucket with a hole in the bottom.
- Before: Recruitment Is Just the Beginning
  After: Where LootList+ Helps
- Before: The guilds with the strongest rosters aren't recruiting more aggressively than everyone else. They're writing clearer posts, asking sharper questions, running trials that feel like an actual welcome, and being honest about how their loot system works.
  After: (removed)
- Before: <a href={APP_URL}>LootList+</a> handles the loot transparency part. Trials can see their score path the day they join, veterans can see exactly why they got an item or didn't, and officers spend less time defending decisions and more time actually leading raids. When the loot question answers itself, the rest of retention gets a lot easier.
  After: <a href={APP_URL}>LootList+</a> handles the loot part. Trials can see their score the day they join, veterans can see exactly why they got an item or didn't, and officers spend less time defending decisions and more time leading raids.
- Before: 'Most guild recruitment fills seats with raiders who quit in 4 weeks. Here\'s how to write apps, run trials, and build a roster that survives the tier.'
  After: "Most guild recruitment fills seats with raiders who quit in 4 weeks. How to write a post that filters, run a trial, and build a roster that survives the tier."
- Before: 'Most guild recruitment fills seats with raiders who quit in 4 weeks. Here\'s how to write apps, run trials, and build a roster that survives the tier.'
  After: "Most guild recruitment fills seats with raiders who quit in 4 weeks. How to write a post that filters, run a trial, and build a roster that survives the tier."
- Before: 'Most guild recruitment fills seats with raiders who quit in 4 weeks. Here\'s how to write apps, run trials, and build a roster that survives the tier.'
  After: "Most guild recruitment fills seats with raiders who quit in 4 weeks. How to write a post that filters, run a trial, and build a roster that survives the tier."

### `app/blog/how-to-handle-loot-drama-without-losing-raiders/page.tsx`

- Before: 'Loot drama kills more guilds than bad mechanics. Here\'s how to prevent it, defuse it when it happens, and build a system raiders actually trust.'
  After: "Loot drama kills more guilds than bad mechanics. What causes it, how to answer the five most common disputes, and how to calm one down after it starts."
- Before: 'Loot drama kills more guilds than bad mechanics. Here\'s how to prevent it, defuse it when it happens, and build a system raiders actually trust.'
  After: "Loot drama kills more guilds than bad mechanics. What causes it, how to answer the five most common disputes, and how to calm one down after it starts."
- Before: 'Loot drama kills more guilds than bad mechanics. Here\'s how to prevent it, defuse it when it happens, and build a system raiders actually trust.'
  After: "Loot drama kills more guilds than bad mechanics. What causes it, how to answer the five most common disputes, and how to calm one down after it starts."
- Before: A contested item drops. Two raiders both think they deserve it. One of them is about to be unhappy. What happens next determines whether your guild loses a raider, gains a grudge, or handles it clean and moves on. Here's how to be the guild that moves on.
  After: A contested item drops. Two raiders both think they deserve it, and one of them is about to be unhappy. How you handle the next couple of hours decides whether your guild loses a raider, gains a grudge, or moves on.
- Before: Loot drama has killed more guilds than Kael'thas ever did. It's the reason officers dread certain drops. It's the reason raiders keep mental scorecards of who got what and when. It's the reason your best player whispers you after the raid to say they're "thinking about their options."
  After: Loot drama has killed more guilds than Kael'thas ever did. Officers dread certain drops because of it. Raiders keep mental scorecards of who got what and when. Your best player whispers you after the raid to say they're "thinking about their options."
- Before: The thing about loot drama is that it almost never happens in the moment. The drop, the decision, the announcement. That takes 30 seconds. The drama happens in the two hours after the raid, in Discord DMs, in whisper chains between raiders who feel like the system screwed them. By the time you hear about it, the damage is already done.
  After: It almost never happens in the moment. The drop, the decision and the announcement take 30 seconds. The drama happens in the two hours after the raid, in Discord DMs and whisper chains between raiders who feel like the system screwed them. By the time you hear about it, the damage is already done.
- Before: It's easy to blame the raiders. "They're being entitled." Sometimes that's true. But most loot drama comes from structural problems, not personality problems. Fix the structure and the drama drops to near zero.
  After: It's easy to blame the raiders. "They're being entitled." Sometimes that's true, but most loot drama comes from how the system is set up. Fix that and the drama drops to near zero.
- Before: The system is opaque
  After: Nobody can see how it works
- Before: If a raider can't see why they lost an item, they fill in the blanks themselves. And they always fill them in badly. "The loot officer gave it to their friend." "Council is biased toward melee." "I've been here longer and I got nothing." These might all be wrong, but if the raider can't verify that, the suspicion festers.
  After: If a raider can't see why they lost an item, they fill in the blanks themselves, and they always fill them in badly. "The loot officer gave it to their friend." "Council is biased toward melee." "I've been here longer and I got nothing." These might all be wrong, but the raider can't check, so the suspicion grows.
- Before: Transparency is the single most effective drama prevention tool. When every raider can see{' '} <a href="/blog/loot-priority-lists-vs-loot-council"> the scores, the rankings, and the math </a>, there's nothing to speculate about. The system made the call. You can disagree with the system, but you can't accuse it of favoritism.
  After: Showing your work is the most effective drama prevention tool there is. When every raider can see <a href="/blog/loot-priority-lists-vs-loot-council">the scores, the rankings, and the math</a>, there's nothing to speculate about. They can disagree with the system, but they can't accuse it of favoritism.
- Before: Nothing destroys trust faster than a rule change that benefits someone specific. "We're adding a new priority for tanks this phase" sounds reasonable until the main tank is an officer who just happens to want the next big weapon drop. Even if the change is genuinely good for the guild, the timing makes it look corrupt.
  After: Nothing destroys trust faster than a rule change that benefits someone specific. "We're adding a new priority for tanks this phase" sounds reasonable until the main tank is an officer who just happens to want the next big weapon drop. Even if the change is good for the guild, the timing makes it look corrupt.
- Before: Rule changes should happen between tiers, not during them. If you absolutely must change something mid-tier, post it publicly, explain why, and show that it doesn't retroactively benefit anyone on the council.
  After: Change rules between tiers. If you absolutely must change something mid-tier, post it publicly, explain why, and show that it doesn't retroactively benefit anyone on the council.
- Before: Someone feels invisible
  After: Someone gets overlooked
- Before: The raider who shows up every week, never complains, and quietly does their job is the most dangerous person to ignore. They don't cause drama because they're not the type. But when they finally lose an item to someone with worse attendance, they don't argue about it in Discord. They just stop signing up. You lose them without a fight because there was never a fight to have.
  After: The raider who shows up every week, never complains, and just does their job is the most dangerous person to ignore. They don't cause drama because they're not the type. When they finally lose an item to someone with worse attendance, they don't argue about it in Discord. They stop signing up, and you never get the chance to fix it.
- Before: Systems that reward{' '} <a href="/blog/why-attendance-tracking-matters-more-than-loot-rules"> consistent attendance </a>{' '} prevent this. When showing up every week translates directly to loot priority, the quiet reliable raider knows their effort is recognized. They don't need to ask for it.
  After: Rewarding <a href="/blog/why-attendance-tracking-matters-more-than-loot-rules">consistent attendance</a> prevents this. When showing up every week raises their loot priority, the reliable raider gets credit without having to ask for it.
- Before: This is a fairness argument, and it's not unreasonable. The fix: make tenure visible in the system. If your scoring includes attendance over a rolling window, long-tenured raiders naturally accumulate priority. Show them the numbers. If they've genuinely attended more, they'll see it reflected. If they haven't, the numbers make the case for you.
  After: It's a fair point. Make tenure visible in the system. If your scoring includes attendance over a rolling window, raiders who keep showing up build priority on their own. Show them the numbers. If they've attended more, they'll see it there. If they haven't, they'll see that too.
- Before: This is the classic council debate. One player argues the item is a 15% upgrade for them and a 5% sidegrade for the other person. The problem: you can't adjudicate everyone's gear assessment in real time.
  After: This is the classic council debate. One player argues the item is a 15% upgrade for them and a 5% sidegrade for the other person, and you can't judge everyone's gear assessment in real time.
- Before: With a priority list system, this resolves itself. If the item is truly more important to the first raider, they ranked it higher. If they didn't, that's on them. The system respects what raiders said they wanted, not what they claim after the fact.
  After: With a priority list, the raider who needed the item more should have ranked it higher. If they didn't, that's on them. You go by what raiders said they wanted before the raid, whatever they claim after the drop.
- Before: The fix is structural: use a system where officer loot decisions are visible to the guild. If scores determine the outcome, anyone can verify. Some guilds go further and have officers sit out of council votes for items they want. Either way, the answer is transparency, not trust.
  After: Use a system where officer loot decisions are visible to the guild. If scores determine the outcome, anyone can check them. Some guilds go further and have officers sit out of council votes for items they want.
- Before: This happens when the loot system isn't self-service. If wishlists are collected via DMs or a spreadsheet that not everyone checks, some raiders miss items they would have ranked highly. They find out after the item goes to someone else.
  After: This happens when raiders can't look things up for themselves. If wishlists are collected via DMs or a spreadsheet that not everyone checks, some raiders miss items they would have ranked highly. They find out after the item goes to someone else.
- Before: The fix: make the item database browsable and let raiders manage their own lists. When every item is visible and every raider can rank whatever they want, nobody can claim they didn't know.
  After: Make the item database browsable and let raiders manage their own lists. When every item is visible and every raider can rank whatever they want, nobody can claim they didn't know.
- Before: Trials getting loot before veterans is a lightning rod for drama. Some guilds ban trial loot entirely; others give trials full access. Both extremes create problems (trials with no incentive to stay vs. veterans feeling disrespected).
  After: Trials getting loot before veterans always causes trouble. Some guilds ban trial loot entirely and end up with trials who have no incentive to stay. Others give trials full access, and veterans feel disrespected.
- Before: The middle ground: trials can rank items but take a score penalty that decays over time. They can still win uncontested items, but in a head-to-head with a veteran of equal attendance, the veteran wins. The penalty is visible, the trial knows exactly when it expires, and veterans can see it's there.
  After: What works in between: trials can rank items but take a score penalty that decays over time. They can still win uncontested items, but in a head-to-head with a veteran of equal attendance, the veteran wins. The trial knows exactly when the penalty expires, and veterans can see it's there.
- Before: Prevention is better, but sometimes you're already in the middle of it. A raider is upset, they're venting in officer chat or DMs, and you need to handle it before it spreads.
  After: Sometimes you're already in the middle of it. A raider is upset, they're venting in officer chat or DMs, and you need to handle it before it spreads.
- Before: The longer a grievance sits unanswered, the worse it gets. The raider starts talking to other raiders. The narrative calcifies. A 30-minute response window is the difference between a conversation and a faction war. You don't need a perfect answer. You need acknowledgment: "I hear you, let me look at the numbers and get back to you."
  After: The longer a grievance sits unanswered, the worse it gets. The raider starts talking to other raiders, and people pick sides. Try to answer within 30 minutes. You don't need a perfect answer, just an acknowledgment: "I hear you, let me look at the numbers and get back to you."
- Before: If your system is transparent, the data is your best argument. Pull up the score comparison. Show both candidates' rankings, attendance, and modifiers. Walk through why the system produced this outcome. Most raiders accept the result once they understand how it was calculated. The ones who don't are usually arguing with the rules, not the outcome, and that's a conversation you can have between tiers.
  After: If raiders can see the data, it's your best argument. Pull up the score comparison. Show both candidates' rankings, attendance, and modifiers, and walk through how the scores came out that way. Most raiders accept the result once they understand how it was calculated. The ones who don't are usually arguing with the rules, and that's a conversation you can have between tiers.
- Before: If you reverse a loot decision because someone complained, you've just taught the guild that complaining works. Every future decision will be contested. Stand by the system unless there was a genuine error (wrong score, misidentified item, officer mistake). If the system worked as intended and the outcome is unpopular, the conversation is about changing the rules for next time, not undoing this decision.
  After: If you reverse a loot decision because someone complained, you've just taught the guild that complaining works, and every future decision will be contested. Stand by the system unless there was a genuine error (wrong score, misidentified item, officer mistake). If the system worked as intended and people don't like the outcome, talk about changing the rules for next time and leave this decision alone.
- Before: After the initial conversation, check in with the unhappy raider a day or two later. Not about the item. About them. "How are you feeling about things?" This small gesture prevents the slow disengagement that costs you a raider three weeks later. Most people just want to know someone noticed they were upset.
  After: After the initial conversation, check in with the unhappy raider a day or two later. Ask about them and leave the item out of it. "How are you feeling about things?" Otherwise they can slowly check out, and you lose a raider three weeks later. Most people just want to know someone noticed they were upset.
- Before: The best way to handle loot drama is to build a system where it rarely happens. That system has three properties:
  After: Loot drama is easiest to handle when it rarely happens. Three things make it rare:
- Before: <strong>Transparent.</strong> Every score, every ranking, every attendance record is visible to every raider. No black boxes, no "trust the council."
  After: <strong>Everyone can see everything.</strong> Every score, every ranking, and every attendance record is visible to every raider, so nobody has to "trust the council."
- Before: <strong>Self-service.</strong> Raiders manage their own lists. They can see what they're competing for and against whom. No surprises.
  After: <strong>Raiders run their own lists.</strong> They can see what they're competing for and who they're competing with.
- Before: <strong>Consistent.</strong> The same rules apply to everyone, every week, regardless of who's on council that night. A system that produces different outcomes depending on which officer is running it isn't a system. It's a coin flip.
  After: <strong>The rules don't change by officer.</strong> The same ones apply to everyone, every week, regardless of who's on council that night.
- Before: <a href={APP_URL}>LootList+</a> is built around these three principles. Raiders rank their own items, scores calculate from attendance and ranking data, and every decision is visible to the guild with a full score breakdown. When someone asks "why didn't I get that item?" the answer is one click away. That click is the difference between drama and a shrug.
  After: I built <a href={APP_URL}>LootList+</a> around those three. Raiders rank their own items, scores come from attendance and ranking data, and every decision is visible to the guild with a full score breakdown. When someone asks "why didn't I get that item?" the answer is one click away.

### `app/blog/how-to-onboard-new-raiders-without-killing-morale/page.tsx`

- Before: 'New raiders quit in the first two weeks more than at any other point. Here\'s how to run a guild onboarding process that keeps them excited instead of overwhelmed.'
  After: "New raiders quit in the first two weeks more than at any other point. A week-one plan for welcoming them, seating them, and running a trial they understand."
- Before: 'New raiders quit in the first two weeks more than at any other point. Here\'s how to onboard them without overwhelming them.'
  After: "New raiders quit in the first two weeks more than at any other point. A week-one plan for welcoming them, seating them, and running a trial they understand."
- Before: 'New raiders quit in the first two weeks more than at any other point. Here\'s how to run a guild onboarding process that keeps them excited instead of overwhelmed.'
  After: "New raiders quit in the first two weeks more than at any other point. A week-one plan for welcoming them, seating them, and running a trial they understand."
- Before: Most new raiders decide whether they're staying in your guild before their second raid. The first two weeks are the highest-leverage moment in guild management, and most officers waste them on rules lectures and vibes.
  After: Most new raiders decide whether they're staying in your guild before their second raid. Nothing else you do as an officer has more effect than those first two weeks, and most officers waste them on rules lectures and vibes.
- Before: Recruit a new raider, invite them to Discord, link them the guild rules doc, and hope for the best. That's the standard onboarding flow in most Classic guilds, and it's why so many recruits ghost after their first or second raid. Not because your guild is bad. Because the first two weeks are confusing, lonely, and full of small moments where the new raider is silently deciding whether this is worth it.
  After: Recruit a new raider, invite them to Discord, link them the guild rules doc, and hope for the best. That's the standard onboarding flow in most Classic guilds, and it's why so many recruits ghost after their first or second raid. Your guild might be great. The first two weeks are still confusing and lonely, and the new raider spends them deciding whether this is worth it.
- Before: Onboarding is the part of guild management with the highest return on attention and the lowest amount of attention paid. A recruit who feels grounded by the end of week one will carry your roster for months. One who feels lost will quietly drop out, and you'll never get a clear answer about why.
  After: Few things pay off like onboarding, and few get less attention. A recruit who feels settled by the end of week one will carry your roster for months. One who feels lost will drop out without saying much, and you'll never get a clear answer about why.
- Before: Before you fix anything, it helps to be honest about why recruits leave in the first two weeks. It's almost never the reason they give in a goodbye message. Here are the real ones.
  After: Recruits who leave in the first two weeks almost never give the real reason in their goodbye message. These are the ones I'd look at first.
- Before: A new raider joins a Discord full of inside jokes and long conversations about an officer drama they have no context for. Nobody greets them. Nobody pings them into a group. They sit in a voice channel on raid night listening to people call each other names they don't recognize. It's not hostile. It's just that everyone else already has their people.
  After: A new raider joins a Discord full of inside jokes and long conversations about an officer drama they have no context for. Nobody greets them. Nobody pings them into a group. They sit in a voice channel on raid night listening to people call each other names they don't recognize. Nobody is being hostile, but everyone else already has their people.
- Before: You sent them the rules doc. They read it. They still don't know what it means in practice. When the first item drops, they have no idea whether they're supposed to roll, reserve, wait, speak up, or stay quiet. They pick wrong, get corrected, and now they feel stupid in front of strangers.
  After: You sent them the rules doc and they read it. They still don't know what it means in practice. When the first item drops, they have no idea whether they're supposed to roll, reserve, wait, speak up, or stay quiet. They pick wrong, get corrected, and now they feel stupid in front of strangers.
- Before: Your guild has a trial period. They don't know how long it is, what counts, or whether they're doing well. Is their parse good enough? Is their attendance being tracked? Are the officers even paying attention? When the feedback loop is invisible, raiders assume the worst.
  After: Your guild has a trial period. They don't know how long it is, what counts, or whether they're doing well. Is their parse good enough? Is their attendance being tracked? Are the officers even paying attention? When nobody tells them, raiders assume the worst.
- Before: Being benched on your first raid night tells a recruit they were brought in to fill a slot, not to be part of a team. So does sitting in voice while officers talk over them, or having their mistakes called out publicly while veterans get a pass for the same thing. Recruits notice. They don't always say anything. They just stop logging in.
  After: Being benched on your first raid night tells a recruit they were brought in to fill a slot. So does sitting in voice while officers talk over them, or having their mistakes called out publicly while veterans get a pass for the same thing. Recruits notice, and a lot of them stop logging in without ever bringing it up.
- Before: The goal of onboarding isn't to test whether a recruit is good enough. You already decided that when you invited them. The goal is to give them enough context, social footing, and confidence that they can be themselves by the end of week two.
  After: You already decided the recruit was good enough when you invited them. Onboarding is there to give them enough context, company, and confidence that they can be themselves by the end of week two.
- Before: That means three things have to happen:
  After: For that, three things have to happen:
- Before: <strong>They learn how your guild operates.</strong> Not just the rules, but the rhythm. When raids start, how pulls are called, how loot is distributed, what the loot chat shorthand means. The rules doc doesn't convey any of this.
  After: <strong>They learn how your guild operates.</strong> When raids start, how pulls are called, how loot is distributed, what the loot chat shorthand means. The rules doc doesn't cover any of this.
- Before: <strong>They meet actual people.</strong> Not the officer who interviewed them. Other raiders. Ideally a few, by name, in context. If they can ping one person the day after their first raid and ask a dumb question, you've won.
  After: <strong>They meet other raiders.</strong> The officer who interviewed them doesn't count. Ideally they meet a few people, by name, in context. If they can ping one person the day after their first raid and ask a dumb question, you've won.
- Before: <strong>They can see where they stand.</strong> How long is the trial, what are officers watching, what's the bar for going full member. Raiders who can see the finish line tend to actually reach it.
  After: <strong>They can see where they stand.</strong> Tell them how long the trial is, what officers are watching, and what the bar is for going full member. Raiders who can see the finish line tend to reach it.
- Before: Here's what a good onboarding process looks like in practice. You don't have to do all of this, but the more of it you do, the better your retention gets.
  After: You don't have to do all of this, but the more of it you do, the better your retention gets.
- Before: Pin a short onboarding message in a dedicated channel with the five things they actually need for their first raid: invite time, summon location, addons required, loot system in one sentence, and who to ping if they're stuck. Nothing more. Save the philosophy for later.
  After: Pin a short onboarding message in a dedicated channel with the five things they need for their first raid: invite time, summon location, addons required, loot system in one sentence, and who to ping if they're stuck. Save the philosophy for later.
- Before: Have them submit their loot list before they show up. This is the single highest-leverage thing you can do in their first week. Ranking their items forces them to think about what they actually want, which makes the first raid feel like a game plan instead of a lottery. It also gives officers something to react to, which is a much better first interaction than "please read the rules doc."
  After: Have them submit their loot list before they show up. If you only do one thing in their first week, do this. Ranking their items makes them think about what they actually want, so they walk into the first raid with a plan. It also gives officers something to react to, which is a much better first interaction than "please read the rules doc."
- Before: If you use a tool like <a href={APP_URL}>LootList+</a>, the new raider can set up their list themselves and see exactly how the scoring works before they ever pull a boss. The system does the explaining so an officer doesn't have to.
  After: If you use a tool like <a href={APP_URL}>LootList+</a>, the new raider can set up their list themselves and see exactly how the scoring works before they ever pull a boss, so an officer doesn't have to explain it.
- Before: First raid: seat them, don't test them
  After: First raid: give them a spot
- Before: Unless your roster physically cannot fit them, put the new raider in for the first pull. Sitting a recruit on night one sends a clear message: you're not one of us yet. The progression cost of one questionable DPS on a farm boss is basically zero. The morale cost of benching a new raider is enormous.
  After: Unless your roster physically cannot fit them, put the new raider in for the first pull. Sitting a recruit on night one tells them they're not one of you yet. One questionable DPS on a farm boss costs you basically nothing. Benching a new raider costs you a lot of goodwill.
- Before: Assign a buddy. An existing raider, not an officer, whose job is to answer questions in whispers during the raid and keep an eye on whether the new person looks lost. This is a low-effort ask for a veteran and a massive quality-of-life upgrade for the recruit.
  After: Assign a buddy: an existing raider, not an officer, whose job is to answer questions in whispers during the raid and keep an eye on whether the new person looks lost. It's a small ask for a veteran and makes the recruit's night a lot easier.
- Before: Call out one positive thing publicly after the raid. Not flattery. Something specific: a clean interrupt, a good positioning call, a correct defensive cooldown. Recruits remember the first time an officer said something nice about their play. It signals that they're being watched in a good way, not just being graded.
  After: Call out one positive thing publicly after the raid, and make it specific: a clean interrupt, a good positioning call, a correct defensive cooldown. Recruits remember the first time an officer said something nice about their play.
- Before: The first time a new raider gets an item, or doesn't, shapes their entire relationship with your loot system. If they can see why they didn't win it, they accept it. If the decision looks arbitrary, they assume the system is rigged.
  After: The first time a new raider gets an item, or doesn't, shapes how they see your loot system from then on. If they can see why they didn't win it, they accept it. If the decision looks arbitrary, they assume the system is rigged.
- Before: This is why transparency matters more for new raiders than for anyone else. Veterans have trust banked up. Recruits don't. Any loot system that can't explain itself clearly to a new raider will produce churn. If the raider can pull up a score breakdown and see why the item went where it did, the drama never starts.
  After: Veterans trust you already. Recruits don't, so they need to see the reasoning more than anyone else. A loot system that can't explain itself to a new raider will cost you new raiders. Let them pull up a score breakdown and see why the item went where it did.
- Before: Most guilds have a trial period. Most trial periods are vague, which defeats the point. A good trial is a contract: here's what we're looking for, here's how long you have to demonstrate it, here's what happens at the end.
  After: Most guilds have a trial period, and most trial periods are vague, which defeats the point. Tell them what you're looking for, how long they have to show it, and what happens at the end.
- Before: <strong>A fixed length.</strong> Two weeks, three weeks, a full tier. Whatever you pick, say it out loud on day one. Trial periods that quietly extend for months are a guild culture red flag.
  After: <strong>A fixed length.</strong> Two weeks, three weeks, a full tier. Whatever you pick, say it out loud on day one. Trial periods that keep getting extended for months are a guild culture red flag.
- Before: <strong>A specific bar.</strong> "Good attitude and solid performance" is not a bar. "80% attendance in the trial window, keeping up on damage on your assigned role, and showing willingness to take feedback" is a bar. The more specific, the less it feels like a popularity contest.
  After: <strong>A specific bar.</strong> "Good attitude and solid performance" is too vague to meet. "80% attendance in the trial window, keeping up on damage on your assigned role, and showing willingness to take feedback" gives them something to aim at. The more specific you are, the less it feels like a popularity contest.
- Before: <strong>A real decision at the end.</strong> Promote them, extend them with a clear reason, or cut them. What kills trust is trials that never end. Raiders who feel permanently on probation start looking for the exit.
  After: <strong>A real decision at the end.</strong> Promote them, extend them with a clear reason, or cut them. Raiders who feel permanently on probation start looking for the exit.
- Before: The Small Things That Add Up
  After: Small Habits Worth Keeping
- Before: A lot of onboarding is just the default behavior an officer builds into the first two weeks without having to think about it. Some things worth building in:
  After: A lot of onboarding comes down to what officers do without having to think about it. Some habits to build:
- Before: <strong>Ping the new raider by name in voice once per raid.</strong> {' '}A simple "hey, great kick there" is worth more than any written welcome message.
  After: <strong>Ping the new raider by name in voice once per raid.</strong> A simple "hey, great kick there" is worth more than any written welcome message.
- Before: <strong>Include them in post-raid chat.</strong> If your guild hangs out for 15 minutes after clearing, the new raider should be invited, not awkwardly waiting for the summon that isn't coming.
  After: <strong>Include them in post-raid chat.</strong> If your guild hangs out for 15 minutes after clearing, invite the new raider. Otherwise they're standing around waiting for a summon that isn't coming.
- Before: If a recruit drops out in the first two weeks, the instinct is to assume they weren't a fit. Sometimes that's true. More often, something in the first week felt off to them and they couldn't articulate it. A short message to anyone who leaves early, asking what they would change about the first two weeks, will teach you more about your guild than a year of officer meetings.
  After: If a recruit drops out in the first two weeks, the instinct is to assume they weren't a fit. Sometimes that's true. More often, something in the first week felt off and they couldn't put it into words. Send a short message to anyone who leaves early, asking what they would change about the first two weeks. You'll learn more about your guild than you would from a year of officer meetings.
- Before: You don't need a full exit interview. Just: "Hey, no hard feelings, would love any honest feedback on what didn't land." A surprising number of people will tell you.
  After: You don't need a full exit interview. Try: "Hey, no hard feelings, would love any honest feedback on what didn't land." A surprising number of people will tell you.
- Before: The Bottom Line
  After: If You Only Do a Few Things
- Before: Onboarding isn't a checklist. It's the set of small choices your officers make during a new raider's first week that decide whether they stay. Most of those choices cost nothing. Greet them by name, seat them in the first pull, give them a buddy, make the trial specific, and let them see where they stand.
  After: Greet them by name, seat them in the first pull, give them a buddy, make the trial specific, and let them see where they stand. Most of that costs nothing.
- Before: The guilds with the best retention aren't the ones with the strictest standards. They're the ones where a recruit feels grounded by day four and stops being a recruit, in their head, before the trial period is even over.
  After: In the guilds with the best retention, a recruit feels settled by day four and stops thinking of themselves as a recruit before the trial period is even over.
- Before: Want to make the first week easier?{' '} <a href={APP_URL}>LootList+</a> handles trial tracking, visible scores, and transparent loot decisions, so new raiders can see exactly where they stand from day one. The system answers the hard questions so your officers don't have to.
  After: <a href={APP_URL}>LootList+</a> handles trial tracking, visible scores, and the reason behind each loot decision, so new raiders can see exactly where they stand from day one.

### `app/blog/how-to-run-loot-without-a-spreadsheet/page.tsx`

- Before: 'Spreadsheets were the default for Classic loot tracking, but they break at scale. Here\'s how to run a clean loot system without one.'
  After: "Spreadsheets were the default for Classic loot tracking, but they break at scale. Why they break, what guilds use now, and a three-week plan to switch."
- Before: 'Spreadsheets were the default for Classic loot tracking, but they break at scale. Here\'s how to run a clean loot system without one.'
  After: "Spreadsheets were the default for Classic loot tracking, but they break at scale. Why they break, what guilds use now, and a three-week plan to switch."
- Before: 'Spreadsheets were the default for Classic loot tracking, but they break at scale. Here\'s how to run a clean loot system without one.'
  After: "Spreadsheets were the default for Classic loot tracking, but they break at scale. Why they break, what guilds use now, and a three-week plan to switch."
- Before: Every Classic guild starts with a spreadsheet. It works fine for the first month. Then someone pastes into the wrong cell, the formulas break, and the officer who built it is the only person who can fix it. There's a better way.
  After: Every Classic guild starts with a spreadsheet. It works fine for the first month. Then someone pastes into the wrong cell, the formulas break, and the officer who built it is the only person who can fix it.
- Before: The spreadsheet era of WoW loot management lasted about 20 years. For most of that time, there was genuinely nothing better. Google Sheets was free, everyone could access it, and if you were willing to learn INDEX MATCH and conditional formatting, you could build something that mostly worked.
  After: The spreadsheet era of WoW loot management lasted about 20 years, and for most of that time there was nothing better. Google Sheets was free, everyone could access it, and if you were willing to learn INDEX MATCH and conditional formatting, you could build something that mostly worked.
- Before: Mostly. The spreadsheet worked until it didn't, and when it broke, it broke at the worst possible time: right before a raid, right after a contested drop, or right when the officer who built it decided to take a break from the game.
  After: When it broke, it broke at the worst possible time: right before a raid, right after a contested drop, or right when the officer who built it decided to take a break from the game.
- Before: This isn't about spreadsheets being bad software. They're great at what they do. The problem is that loot management isn't what they do. A spreadsheet is a general-purpose grid. Loot management is a specific workflow with specific rules, and bending a grid to fit that workflow creates problems that compound over time.
  After: Spreadsheets are great software. They just don't know anything about loot. Class restrictions, attendance windows and tie-breakers all have to be built by hand in a grid that doesn't know what a warrior is, and every workaround makes the next one harder.
- Before: Single point of failure
  After: One person holds it all up
- Before: This is the{' '} <a href="/blog/the-officer-burnout-problem-and-how-to-fix-it"> officer burnout problem </a>{' '} in miniature. The tool concentrates knowledge in one person, which concentrates work in one person, which concentrates risk in one person.
  After: This is a small version of the <a href="/blog/the-officer-burnout-problem-and-how-to-fix-it">officer burnout problem</a>. One person has the knowledge, so one person gets the work, and the guild is stuck if they leave.
- Before: A spreadsheet will let a raider rank a cloth item on their warrior. It will let someone paste 60 items into a 50-item list. It will let an officer type "Thuderfury" instead of "Thunderfury" and break the VLOOKUP chain. Every manual entry is a chance for human error, and in a 25-person guild updating lists every week, those errors stack up.
  After: A spreadsheet will let a raider rank a cloth item on their warrior. It will let someone paste 60 items into a 50-item list. It will let an officer type "Thuderfury" instead of "Thunderfury" and break the VLOOKUP chain. In a 25-person guild updating lists every week, those errors stack up.
- Before: When a raider says "I had that item ranked #3 last week," can you prove them wrong? Probably not. Google Sheets has version history, but good luck finding the exact cell change from four days ago across 25 tabs. The spreadsheet captures the current state. It doesn't capture the decisions that led to it.
  After: When a raider says "I had that item ranked #3 last week," can you prove them wrong? Probably not. Google Sheets has version history, but good luck finding the exact cell change from four days ago across 25 tabs. You can see what the list says now. You can't easily see how it got there.
- Before: Most loot spreadsheets track loot but not attendance. Attendance lives in a different sheet, or a Discord bot, or the raid leader's head. Connecting attendance to loot priority means manual data entry every week. As we covered in{' '} <a href="/blog/why-attendance-tracking-matters-more-than-loot-rules"> why attendance tracking matters more than loot rules </a>, your loot system is only as good as your attendance data. If the two live in different tools, one of them is always out of date.
  After: Most loot spreadsheets leave attendance out. It lives in a different sheet, or a Discord bot, or the raid leader's head, so connecting it to loot priority means manual data entry every week. As we covered in <a href="/blog/why-attendance-tracking-matters-more-than-loot-rules">why attendance tracking matters more than loot rules</a>, your loot system is only as good as your attendance data. If the two live in different tools, one of them is always out of date.
- Before: Across our data,{' '} <a href="/research/wow-classic-loot-systems-2026"> 84.8% of active guilds run attendance settings that differ from the defaults </a> , proof that attendance rules are not one-size-fits-all.
  After: Across our data, <a href="/research/wow-classic-loot-systems-2026">84.8% of active guilds run attendance settings that differ from the defaults</a>, so a sheet you copy from another guild probably won't match your rules.
- Before: Scales badly
  After: It doesn't scale
- Before: A 10-person spreadsheet is manageable. A 25-person spreadsheet with 50 items each, attendance records, point calculations, and historical loot data is a part-time job. The officer maintaining it spends more time fighting the tool than making loot decisions. That's backwards.
  After: A 10-person spreadsheet is manageable. A 25-person spreadsheet with 50 items each, attendance records, point calculations, and historical loot data is a part-time job. The officer maintaining it spends more time fighting the tool than making loot decisions.
- Before: The spreadsheet didn't get replaced by one thing. It got replaced by a combination of purpose-built tools, each handling a piece of the puzzle better than a grid of cells ever could.
  After: No single tool took over. Guilds moved to a mix of them, and each one handles its piece better than a grid of cells did.
- Before: Addons like Gargul handle the in-raid workflow: distributing loot, running soft reserves, tracking who got what during the run. They're good at the moment-to-moment logistics of loot distribution. What they don't do is the strategic layer: who should get priority, how attendance factors in, what each raider wants.
  After: Addons like Gargul handle the in-raid workflow: distributing loot, running soft reserves, tracking who got what during the run. They're good at that. They don't work out who should get priority, how attendance factors in, or what each raider wants.
- Before: Some guilds use Discord bots for loot wishlists and attendance tracking. These work as a basic input layer but create data silos. Your attendance is in one bot, your loot lists are in another, and your scores are still in a spreadsheet connecting the two. You've added complexity without removing it.
  After: Some guilds use Discord bots for loot wishlists and attendance tracking. They're fine for collecting the data, but then your attendance is in one bot, your loot lists are in another, and your scores are still in a spreadsheet connecting the two. You've added tools and kept the spreadsheet.
- Before: This is where the real shift happened. Tools designed specifically for WoW guild loot management don't try to be general-purpose. They understand item classifications, class restrictions, attendance windows, scoring formulas, and the actual workflow of running loot in a raid guild. The spreadsheet was a workaround. A purpose-built tool is the solution.
  After: Tools built for WoW guild loot already know item classifications, class restrictions, attendance windows, scoring formulas, and how a raid guild actually hands out loot. You don't have to teach them any of it.
- Before: Here's the workflow when you stop fighting a spreadsheet and use a tool that was designed for the job:
  After: Once you stop fighting the spreadsheet, a raid week goes like this:
- Before: Instead of an officer collecting wishlists via DMs and pasting them into a sheet, raiders log in and rank items themselves. The tool shows them what's available for their class, prevents invalid selections, and saves automatically. The officer's job goes from "data entry" to "review and approve."
  After: Nobody collects wishlists via DMs and pastes them into a sheet. Raiders log in and rank items themselves. The tool shows them what's available for their class, prevents invalid selections, and saves automatically. The officer reviews and approves.
- Before: Instead of manually tracking who was at each raid, attendance imports from your raid addon or gets marked in a few clicks. The tool calculates attendance percentages, handles excused absences, and factors the result into loot scores without anyone touching a formula.
  After: Attendance imports from your raid addon or gets marked in a few clicks. The tool calculates attendance percentages, handles excused absences, and factors the result into loot scores without anyone touching a formula.
- Before: Item ranking, attendance, seniority bonuses, trial penalties, role modifiers. All computed automatically based on the rules your guild sets. When an item drops, you check the score board. The winner is clear. No spreadsheet formula debugging required.
  After: Item ranking, attendance, seniority bonuses, trial penalties, and role modifiers are all computed from the rules your guild sets. When an item drops, you check the score board to see who's on top.
- Before: With a{' '} <a href="/blog/loot-priority-lists-vs-loot-council"> priority list system </a>, most loot resolves automatically. The officer opens the item, sees the ranked candidates with scores, and awards it. Edge cases get a quick council discussion. Either way, it's a 30-second process, not a 5-minute spreadsheet lookup.
  After: With a <a href="/blog/loot-priority-lists-vs-loot-council">priority list system</a>, most loot is settled by the scores. The officer opens the item, sees the ranked candidates, and awards it. Edge cases get a quick council discussion. It takes about 30 seconds, where the spreadsheet lookup took 5 minutes.
- Before: Every loot award, every list change, every attendance record is logged with a timestamp and who did it. When a raider asks "why didn't I get that item?" the answer is one click away: a score comparison showing exactly how the numbers broke down.
  After: Every loot award, every list change, and every attendance record is logged with a timestamp and who did it. When a raider asks "why didn't I get that item?" you can open a score comparison that shows exactly how the numbers broke down.
- Before: The biggest barrier to ditching the spreadsheet is the migration. "We have six months of data in this sheet." Fair. But here's the thing: most of that data doesn't matter going forward. You need current rankings and recent attendance. Historical loot data is nice but not critical.
  After: The biggest barrier to ditching the spreadsheet is the migration. "We have six months of data in this sheet." Fair, but you won't use most of it. You need current rankings and recent attendance. Historical loot data is nice to have.
- Before: A practical migration looks like this:
  After: A practical migration takes three weeks:
- Before: Most guilds find the migration lighter than expected once rosters and rules are set up once. The spreadsheet sits untouched in the Discord pins as a historical artifact.
  After: Most guilds find the migration lighter than expected once rosters and rules are set up. The spreadsheet can stay in the Discord pins.
- Before: The Bottom Line
  After: Is It Worth Switching?
- Before: Spreadsheets were the best option for a long time. They aren't anymore. The problems they create, concentrated knowledge, manual errors, attendance disconnects, scaling pain, are all solved by tools built for this specific job. The guilds still using spreadsheets in 2026 aren't doing it because the spreadsheet is better. They're doing it because switching feels hard. It's not.
  After: Spreadsheets were the best option for a long time, and they aren't anymore. One person holding all the knowledge, typos, attendance living somewhere else, and the weekly upkeep are all handled by tools built for this job. Most guilds still using one in 2026 are there because switching feels hard, and it isn't.
- Before: <a href={APP_URL}>LootList+</a> handles loot lists, attendance tracking, score calculations, and loot history in one place. Raiders submit their own lists, attendance imports in clicks, and loot decisions happen in seconds during the raid. Set it up before your next tier and stop being the guild that runs loot from a spreadsheet.
  After: <a href={APP_URL}>LootList+</a> handles loot lists, attendance tracking, score calculations, and loot history in one place. Raiders submit their own lists, attendance imports in a few clicks, and awarding an item takes seconds during the raid. If you want to switch, do it before your next tier starts.

### `app/blog/how-to-set-up-a-fair-loot-system-for-your-wow-guild/page.tsx`

- Before: 'Compare DKP, EPGP, Loot Council, and Suicide Kings. Learn what makes a loot system fair and how to set one up for your World of Warcraft guild.'
  After: 'Compare DKP, EPGP, Loot Council, and Suicide Kings. What makes a loot system fair, and how to set one up for your World of Warcraft guild.'
- Before: 'Compare DKP, EPGP, Loot Council, and more. A practical guide to loot systems that actually work.'
  After: 'Compare DKP, EPGP, Loot Council, and more. Where each loot system breaks, and how to set one up for your guild.'
- Before: 'Compare DKP, EPGP, Loot Council, and Suicide Kings. Learn what makes a loot system fair and how to set one up for your World of Warcraft guild.'
  After: 'Compare DKP, EPGP, Loot Council, and Suicide Kings. What makes a loot system fair, and how to set one up for your World of Warcraft guild.'
- Before: Compare DKP, EPGP, Loot Council, Suicide Kings, and more. A practical guide to building a loot system your raiders actually trust.
  After: Where DKP, EPGP, Loot Council, and Suicide Kings break down, and how to build a loot system your raiders trust.
- Before: Every guild leader has been there. You down a boss after weeks of prog, a weapon drops, and suddenly half the raid is tilted because the wrong person got it. Loot drama has killed more guilds than Hogger ever could. The problem is rarely that people are greedy. It's that the system wasn't clear, wasn't consistent, or wasn't fair.
  After: Every guild leader has been there. You down a boss after weeks of prog, a weapon drops, and suddenly half the raid is tilted because the wrong person got it. Loot drama has killed more guilds than Hogger ever could. Greedy raiders are rarely the cause. Usually the rules weren't clear, weren't consistent, or weren't fair.
- Before: This guide breaks down the most common loot systems, where they fall apart, and what actually works if you want a system your raiders trust.
  After: This guide covers the most common loot systems, where they fall apart, and what to set up if you want one your raiders trust.
- Before: Loot drama almost never starts with the loot itself. It starts with expectations. A raider who showed up every week for two months watches a trial walk in and win their bis weapon. An officer awards loot to their buddy and claims it was "for the good of the raid." Someone rage-quits over a sidegrade because they felt overlooked.
  After: Loot drama almost always starts with expectations. A raider who showed up every week for two months watches a trial walk in and win their bis weapon. An officer awards loot to their buddy and claims it was "for the good of the raid." Someone rage-quits over a sidegrade because they felt overlooked.
- Before: The root causes are always the same:
  After: The causes are always the same:
- Before: <strong>No transparency</strong> into how decisions get made
  After: <strong>No way to see</strong> how decisions get made
- Before: If your system can't answer "why did this person get loot over me?" with a clear, verifiable answer, you have a drama factory.
  After: If a raider asks "why did this person get loot over me?" and nobody can give an answer they can check, expect drama.
- Before: The OG. Raiders earn points for attendance and spend them to bid on items. Simple in theory.
  After: The OG. Raiders earn points for attendance and spend them to bid on items.
- Before: <strong>Pros:</strong> Transparent, rewards attendance, raiders feel ownership over their points.
  After: <strong>Pros:</strong> Everyone can see the points, it rewards attendance, and raiders feel ownership over what they've earned.
- Before: An evolution of DKP. You earn EP for attendance and gain GP when you receive loot. Your priority is your EP/GP ratio. Decay keeps things from stagnating.
  After: An evolution of DKP. You earn EP for attendance and gain GP when you receive loot. Your priority is your EP/GP ratio, and decay keeps old points from piling up.
- Before: <strong>Cons:</strong> The math is opaque to most raiders. Decay percentages feel arbitrary. It still doesn't capture whether an item is a 5% upgrade or a 0.1% sidegrade. Officers spend more time configuring decay values than actually raiding.
  After: <strong>Cons:</strong> Most raiders can't follow the math. Decay percentages feel arbitrary. It still doesn't capture whether an item is a 5% upgrade or a 0.1% sidegrade. Officers spend more time configuring decay values than actually raiding.
- Before: <strong>Cons:</strong> In practice, trust is everything. Even honest councils get accused of favoritism. There's no paper trail unless you build one. It's exhausting for the officers running it. And if even one council member plays favorites, the whole system is compromised.
  After: <strong>Cons:</strong> It only works if raiders trust the officers. Even honest councils get accused of favoritism. There's no paper trail unless you build one. It's exhausting for the officers running it. And if even one council member plays favorites, the whole system is compromised.
- Before: <strong>Pros:</strong> Dead simple. No math, no ambiguity about who's next.
  After: <strong>Pros:</strong> There's no math, and everyone knows who's next.
- Before: <strong>Cons:</strong> Falls apart in any serious progression environment. No reward for consistency, no tracking, pure RNG.
  After: <strong>Cons:</strong> Falls apart in any serious progression environment. It doesn't reward consistency or track anything. It's pure RNG.
- Before: After running guilds through Classic, TBC, WotLK, Cata, and now MoP, the pattern is clear. The systems that survive are the ones that nail these fundamentals:
  After: I've run guilds through Classic, TBC, WotLK, Cata, and now MoP. The loot systems that lasted all did these five things:
- Before: 1. Attendance matters, visibly
  After: 1. Attendance counts, and everyone can see it
- Before: If someone shows up every raid night for two months, they should have a meaningful advantage over someone who shows up half the time. And that advantage needs to be visible to everyone, not just the officers.
  After: If someone shows up every raid night for two months, they should have a real advantage over someone who shows up half the time. The whole guild should be able to see that advantage, including the raiders who don't have it.
- Before: 2. Raiders have agency
  After: 2. Raiders get a say
- Before: People want input into their own gearing. Being told "the council decided" with no visibility into why breeds resentment. Let raiders express their priorities.
  After: People want input into their own gearing. Being told "the council decided" without being shown why breeds resentment. Let raiders say what they want.
- Before: Across our data,{' '} <a href="/research/wow-classic-loot-systems-2026"> raiders rank lists that run a median of 18 items long </a> , evidence that they take this seriously when given the chance.
  After: Across our data, <a href="/research/wow-classic-loot-systems-2026">raiders rank lists that run a median of 18 items long</a>, so they take this seriously when given the chance.
- Before: 3. Transparency isn't optional
  After: 3. Raiders can check the numbers
- Before: Every raider should be able to see the current standings, understand how scores are calculated, and verify that the system is working as intended. If your loot system requires trust but provides no way to verify, you're one bad night away from losing half your roster.
  After: Every raider should be able to see the current standings, understand how scores are calculated, and verify that the system is working as intended. If you ask for trust and give them no way to check, you're one bad night away from losing half your roster.
- Before: 4. The system handles edge cases
  After: 4. It handles edge cases
- Before: Trials, alts, class stacking, limited items like legendaries. A good system has clear rules for all of these before they come up, not after the drama starts.
  After: Trials, alts, class stacking, and limited items like legendaries all need a rule before the first one comes up.
- Before: If your loot master spends 45 minutes after every raid updating spreadsheets, that's a system problem. Officer burnout is a guild killer, and loot admin is one of the biggest contributors.
  After: If your loot master spends 45 minutes after every raid updating spreadsheets, change the system. Officer burnout kills guilds, and loot admin is one of the biggest causes.
- Before: Full disclosure: I'm going to talk about{' '} <a href={APP_URL}>LootList+</a> here because it was built specifically to solve these problems. But the principles above apply regardless of what tool you use.
  After: Full disclosure: I built <a href={APP_URL}>LootList+</a> to solve these problems, so of course I'm going to talk about it. The five points above apply whatever tool you use.
- Before: LootList+ combines ranked loot lists and attendance-weighted scoring into what it calls a <strong>Loot Score</strong> system. Here's how it works:
  After: LootList+ combines ranked loot lists and attendance into one number per raider per item, called a <strong>Loot Score</strong>.
- Before: <strong>Raiders submit ranked loot lists</strong> of up to 50 items, ordered by personal priority. This gives officers visibility into what everyone actually wants, not just what they roll on in the moment.
  After: <strong>Raiders submit ranked loot lists</strong> of up to 50 items, in the order they want them. Officers can see what everyone wants before anything drops.
- Before: <strong>Attendance is tracked and weighted.</strong> Your attendance directly affects your Loot Score. Show up consistently, your score goes up. Miss raids, it goes down. Everyone can see attendance numbers. No arguments about who "deserves" loot more.
  After: <strong>Attendance is tracked and weighted.</strong> Show up consistently and your Loot Score goes up. Miss raids and it goes down. Everyone can see the attendance numbers, so there's less to argue about.
- Before: <strong>Scores are transparent and verifiable.</strong> The Loot Score combines list ranking, attendance points, and any modifiers (trial penalties, bonuses, etc.) into a single number that everyone in the guild can see. When an item drops, the system shows exactly who has priority and why.
  After: <strong>Everyone can see the scores.</strong> The Loot Score adds up list ranking, attendance points, and any modifiers (trial penalties, bonuses, etc.). When an item drops, you can see exactly who has priority and why.
- Before: <strong>The Master Sheet</strong> compiles every raider's list into one view. Officers can see at a glance who wants what, what the priority order is for any given item, and where potential conflicts exist, all before the raid even starts.
  After: <strong>The Master Sheet</strong> puts every raider's list in one view. Before the raid starts, officers can see who wants what, the priority order for any item, and where two raiders are going to collide.
- Before: <strong> It supports the expansions people actually play. </strong>{' '} Classic, TBC, WotLK, Cata, and MoP all have full item databases. You're not manually entering item IDs or linking wowhead URLs.
  After: <strong>It covers the Classic expansions.</strong> Classic, TBC, WotLK, Cata, and MoP all have full item databases. You're not manually entering item IDs or linking wowhead URLs.
- Before: <strong>Officers aren't buried in spreadsheets.</strong>{' '} Attendance syncs, scores calculate automatically, and the priority order is right there when loot drops. There's even a WoW addon that handles roll-offs and loot distribution in-game.
  After: <strong>Officers don't maintain a spreadsheet.</strong> Attendance syncs, scores calculate automatically, and the priority order is there when loot drops. There's also a WoW addon that handles roll-offs and loot distribution in-game.
- Before: The Attendance Problem, Solved
  After: Keeping Attendance Up to Date
- Before: One thing that surprised me building this: attendance tracking is where most guilds' systems quietly fall apart. They start strong, then someone forgets to log a raid, or the spreadsheet breaks, or the officer who maintained it quits. Three months later, nobody trusts the numbers.
  After: Building this, I was surprised how often attendance is the part that breaks. Guilds start strong, then someone forgets to log a raid, or the spreadsheet breaks, or the officer who maintained it quits. Three months later, nobody trusts the numbers.
- Before: LootList+ tracks attendance per raid with support for late joins, early leaves, excused absences, and bench time. It feeds directly into the Loot Score calculation. No separate spreadsheet, no manual entry after the raid. Your attendance record is always current and always visible to you.
  After: LootList+ tracks attendance per raid with support for late joins, early leaves, excused absences, and bench time, and it feeds straight into the Loot Score. There's no separate spreadsheet to update after the raid, and you can always see your own record.
- Before: If you're setting up a loot system from scratch, or replacing one that isn't working, here's the practical path:
  After: If you're setting up a loot system from scratch, or replacing one that isn't working, do it in this order:
- Before: <strong> Pick a tool that doesn't require a dedicated officer to maintain. </strong>{' '} The best system in the world fails if it depends on one person's free time.
  After: <strong>Pick a tool that doesn't require a dedicated officer to maintain.</strong> The best system in the world fails if it depends on one person's free time.
- Before: If you want to skip the spreadsheet phase entirely,{' '} <a href={APP_URL}>LootList+</a> is free to try. Set up your guild, import your roster, and have your raiders submit their lists before your next raid night. The priority order handles itself from there.
  After: If you want to skip the spreadsheet phase, <a href={APP_URL}>LootList+</a> is free to try. Set up your guild, import your roster, and have your raiders submit their lists before your next raid night.
- Before: Fair loot isn't about making everyone happy with every drop. It's about making sure everyone understands why decisions were made and trusts that the system treats them the same as everyone else. Get that right, and the drama takes care of itself.
  After: You won't make everyone happy with every drop. You can make sure they understand why it went where it did, and that the same rules applied to everyone else.

### `app/blog/loot-priority-lists-vs-loot-council/page.tsx`

- Before: 'Two of the most popular loot systems in WoW, compared honestly. When priority lists win, when council wins, and when you should use both.'
  After: "Priority lists and loot council are the two most popular loot systems in WoW. What each one does better, how each one fails, and when to use both."
- Before: 'Two of the most popular loot systems in WoW, compared honestly. When priority lists win, when council wins, and when you should use both.'
  After: "Priority lists and loot council are the two most popular loot systems in WoW. What each one does better, how each one fails, and when to use both."
- Before: 'Two of the most popular loot systems in WoW, compared honestly. When priority lists win, when council wins, and when you should use both.'
  After: "Priority lists and loot council are the two most popular loot systems in WoW. What each one does better, how each one fails, and when to use both."
- Before: These are the two most popular loot systems in WoW right now, and every guild argues about which one is better. The answer depends on your guild. Here's an honest breakdown of where each one wins, where each one fails, and why more guilds are starting to combine them.
  After: These are the two most popular loot systems in WoW right now, and every guild argues about which one is better. It depends on your guild. This covers what each one does well, how each one fails, and why more guilds are starting to combine them.
- Before: Both of them are half right. Both systems solve real problems and create real new ones. The question isn't which system is objectively better. It's which set of tradeoffs your guild can live with.
  After: Both of them are half right. Each system solves real problems and creates new ones, so pick the set of tradeoffs your guild can live with.
- Before: Before comparing, let's make sure we're talking about the same thing. Guilds use these terms loosely, and the definitions matter.
  After: Guilds use these terms loosely, so here's what I mean by each one.
- Before: Every raider submits a ranked list of items they want, ordered from most wanted to least. When an item drops, the raider who has it ranked highest (factoring in attendance, seniority, or whatever score the guild uses) gets it. The decision is mechanical: run the numbers, announce the winner.
  After: Every raider submits a ranked list of items they want, ordered from most wanted to least. When an item drops, the raider who has it ranked highest (factoring in attendance, seniority, or whatever score the guild uses) gets it. You run the numbers and announce the winner.
- Before: Some guilds add brackets, point costs, or caps to prevent one person from vacuuming up every drop. But the core idea is the same: raiders declare what they want in advance, and the system resolves conflicts automatically.
  After: Some guilds add brackets, point costs, or caps to prevent one person from vacuuming up every drop. Either way, raiders say what they want in advance and the rules settle who gets it.
- Before: A small group of officers (usually 3 to 5) decides who gets each item based on factors like performance, attendance, current gear, role needs, and how long since the raider last received loot. There's no formula. The council discusses, votes, and announces.
  After: A small group of officers (usually 3 to 5) decides who gets each item based on factors like performance, attendance, current gear, role needs, and how long since the raider last received loot. The council discusses, votes, and announces. There's no formula.
- Before: Some councils use soft guidelines ("prioritize tanks during prog"). Others wing it entirely. The range is wide, which is part of why loot council has a reputation problem.
  After: Some councils use soft guidelines ("prioritize tanks during prog"). Others wing it entirely. That range is part of why loot council has a reputation problem.
- Before: Transparency
  After: Everyone can see why
- Before: This is the biggest advantage, and it's not close. When everyone can see the lists and the scores, nobody has to wonder why they didn't get an item. The system made the call. The raider who lost can look at the other person's rank and attendance and understand exactly what happened.
  After: This is the biggest advantage, and it's not close. When everyone can see the lists and the scores, nobody has to wonder why they didn't get an item. The raider who lost can look at the other person's rank and attendance and understand exactly what happened.
- Before: Transparency doesn't just prevent drama. It prevents the suspicion that leads to drama. A raider who trusts the system doesn't need to trust every individual officer's judgment. The math is the math.
  After: It also stops the suspicion that leads to drama. A raider who trusts the system doesn't need to trust every individual officer's judgment.
- Before: Reduced officer workload
  After: Less work for officers
- Before: Council requires officers to evaluate every item for every eligible raider, in real time, while the raid is happening. That's cognitively expensive, and it gets worse as the roster grows. Priority lists do the heavy lifting before the raid starts. When the item drops, you check the list. Done.
  After: Council requires officers to evaluate every item for every eligible raider, in real time, while the raid is happening. That's a lot to hold in your head, and it gets worse as the roster grows. With priority lists, most of that work happens before the raid starts. When the item drops, you check the list.
- Before: For guilds already{' '} <a href="/blog/the-officer-burnout-problem-and-how-to-fix-it"> struggling with officer burnout </a>, this matters more than most people realize. Every minute spent debating loot during the raid is a minute of cognitive load on officers who are also calling mechanics, managing the roster, and trying to have fun themselves.
  After: For guilds already <a href="/blog/the-officer-burnout-problem-and-how-to-fix-it">struggling with officer burnout</a>, this matters more than most people realize. The officers debating loot are also calling mechanics, managing the roster, and trying to have fun themselves.
- Before: Raider agency
  After: Raiders choose for themselves
- Before: Raiders get to decide what matters to them. Maybe a fury warrior values a trinket over a weapon upgrade because they already have a decent weapon but their trinket is from two tiers ago. With a priority list, they make that call. With council, they have to hope the officers understand their gearing plan.
  After: Maybe a fury warrior values a trinket over a weapon upgrade because they already have a decent weapon but their trinket is from two tiers ago. With a priority list, they make that call. With council, they have to hope the officers understand their gearing plan.
- Before: Consistency across tiers
  After: Same rules every week
- Before: Priority lists produce consistent outcomes because the rules don't change based on who's on council that night. If an officer is absent, the system still works. If the GM is having a bad night, the system still works. The outcomes are a function of the rules, not the mood of the room.
  After: The rules don't change based on who's on council that night. If an officer is absent or the GM is having a bad night, the list gives the same answer.
- Before: Nuance
  After: Judging the upgrade
- Before: A formula can't weigh everything. Council can look at an item and say "this is a 15% DPS increase for our mage but a 2% sidegrade for our warlock" and make the call that a spreadsheet wouldn't. During prog, council can funnel gear to the roles that are bottlenecking the raid. A priority list treats every raider's claim as equal; council can prioritize the raid's needs.
  After: A formula can't weigh everything. Council can look at an item and say "this is a 15% DPS increase for our mage but a 2% sidegrade for our warlock" and make the call that a spreadsheet wouldn't. During prog, council can funnel gear to the roles that are bottlenecking the raid. A priority list treats every raider's claim as equal.
- Before: Flexibility in edge cases
  After: Handling edge cases
- Before: Priority lists have rules, and rules have edges. What happens when a brand-new trial has a BiS item ranked #1 and the three-year veteran has it at #2? The list says the trial gets it. Council can make a judgment call that accounts for context the formula can't see.
  After: What happens when a brand-new trial has a BiS item ranked #1 and the three-year veteran has it at #2? The list says the trial gets it. Council can make a judgment call that accounts for context the formula can't see.
- Before: This flexibility cuts both ways (more on that below), but when used well, it prevents the kind of outcomes that make raiders say "that's technically correct but clearly wrong."
  After: This cuts both ways (more on that below), but when used well, it prevents the kind of outcomes that make raiders say "that's technically correct but clearly wrong."
- Before: A 10-person guild with three officers who all know each raider's gear doesn't need a scoring system. Council in that context is fast and accurate because the decision-makers have full information. The overhead of maintaining priority lists might not be worth it when the council can eyeball it correctly in 30 seconds.
  After: A 10-person guild with three officers who all know each raider's gear doesn't need a scoring system. Council is fast and accurate there because the people deciding know everything they need to. Maintaining priority lists might not be worth it when the council can eyeball it correctly in 30 seconds.
- Before: <strong>Gaming the system.</strong> Raiders learn to exploit the rules. They rank strategically instead of honestly, skip small upgrades to save points for big ones, or avoid ranking items they actually want if they think they can't win them. The system rewards optimization, not honesty.
  After: <strong>Gaming the system.</strong> Raiders learn to exploit the rules. They rank strategically, skip small upgrades to save points for big ones, or avoid ranking items they actually want if they think they can't win them.
- Before: <strong>Setup cost.</strong> Someone has to build the system, teach raiders how to use it, maintain the data, and handle disputes when the rules produce unexpected outcomes. If the tooling isn't good, this becomes a significant time sink.
  After: <strong>Setup cost.</strong> Someone has to build the system, teach raiders how to use it, maintain the data, and handle disputes when the rules produce unexpected outcomes. If the tooling isn't good, that eats a lot of time.
- Before: <strong>Favoritism (real or perceived).</strong> This is the #1 reason raiders leave council guilds. It doesn't matter if the council is perfectly fair. If raiders <em> think</em> the officers are funneling gear to friends, the system has failed. And the less transparent the process, the more room there is for that perception.
  After: <strong>Favoritism (real or perceived).</strong> This is the #1 reason raiders leave council guilds. Even if the council is perfectly fair, it has failed once raiders <em>think</em> the officers are funneling gear to friends. The less raiders can see, the easier that is to believe.
- Before: <strong>Inconsistency.</strong> Without clear guidelines, different council members weigh different factors. One values attendance, another values performance, a third thinks about retention risk. The raider has no way to predict or understand the outcome, which erodes trust over time.
  After: <strong>Inconsistency.</strong> Without clear guidelines, different council members weigh different factors. One values attendance, another values performance, a third thinks about retention risk. The raider has no way to predict or understand the outcome, and trusts it less each time.
- Before: <strong>Scale problems.</strong> Council works great with 10 people. At 25, the officers can't realistically evaluate every raider's gear, performance, and history for every item in real time. Decisions get rushed, mistakes happen, and the quality of the system degrades as the roster grows.
  After: <strong>Scale problems.</strong> Council works great with 10 people. At 25, the officers can't realistically evaluate every raider's gear, performance, and history for every item in real time. Decisions get rushed and mistakes happen.
- Before: More guilds are figuring out that you don't have to choose one or the other. The strongest systems take the transparency of priority lists and layer in council-style overrides for the edge cases that a formula can't handle.
  After: You don't have to choose one or the other, and more guilds are running both. They let the list decide most drops and keep council-style overrides for the cases a formula can't handle.
- Before: Here's what that looks like in practice:
  After: A typical setup:
- Before: <strong>Raiders submit priority lists.</strong> Everyone ranks the items they want. This gives the officers a clear picture of demand across the roster.
  After: <strong>Raiders submit priority lists.</strong> Everyone ranks the items they want, so officers know who wants what across the roster.
- Before: <strong>Scores resolve most loot automatically.</strong> {' '}Attendance, ranking position, and any point modifiers determine the winner for the majority of drops. No discussion needed.
  After: <strong>Scores settle most loot.</strong> Attendance, ranking position, and any point modifiers determine the winner for the majority of drops.
- Before: <strong>Officers reserve the right to override.</strong> {' '}For progression-critical items or genuine edge cases, the officers can step in. But the override is visible: everyone can see that it happened, and the officers explain why.
  After: <strong>Officers reserve the right to override.</strong> For progression-critical items or genuine edge cases, the officers can step in. Everyone can see that it happened, and the officers explain why.
- Before: This approach gets you the transparency raiders want with the flexibility officers need. The key is that the default is the list. Council is the exception, not the rule.
  After: Raiders can see what's going on, and officers keep room to make a call. It only works if the list is the default and overrides stay rare.
- Before: Forget what the top guilds run. Your system needs to fit your guild, not theirs.
  After: Forget what the top guilds run and pick what fits your guild.
- Before: <strong>25-person roster, mixed tenure, moderate trust:</strong> priority lists with officer overrides. The system handles volume, the overrides handle edge cases, and the transparency keeps everyone honest.
  After: <strong>25-person roster, mixed tenure, moderate trust:</strong> priority lists with officer overrides. The list handles most of the volume, the overrides handle edge cases, and raiders can see both.
- Before: <strong>Hardcore prog guild:</strong> council during prog weeks (funnel gear strategically), switch to priority lists for farm. Officers only shoulder the council workload when it actually matters.
  After: <strong>Hardcore prog guild:</strong> council during prog weeks (funnel gear strategically), then priority lists for farm. Officers only carry the council workload during prog.
- Before: The Bottom Line
  After: My Recommendation
- Before: Loot council is the better system for making perfect individual decisions. Priority lists are the better system for making fair, consistent, scalable decisions. Most guilds need the second one more than the first.
  After: Loot council is better for making perfect individual decisions. Priority lists are better for making fair, consistent decisions across a big roster. Most guilds need the second one more than the first.
- Before: The real question isn't "which system is better?" It's "does my guild trust the system?" A mediocre system that everyone trusts produces better outcomes than a perfect system that nobody believes in. Transparency is the foundation. Everything else is details.
  After: Whichever you pick, your raiders have to trust it. A mediocre system that everyone trusts produces better outcomes than a perfect system that nobody believes in, so let them see how it works.
- Before: If you're ready to try priority lists (or a hybrid),{' '} <a href={APP_URL}>LootList+</a> handles the heavy lifting: raiders submit ranked lists, scores calculate automatically from attendance and ranking, and officers can override when needed with full visibility. No spreadsheets, no guesswork, no 20-minute loot breaks between pulls.
  After: If you're ready to try priority lists (or a hybrid), <a href={APP_URL}>LootList+</a> covers both: raiders submit ranked lists, scores calculate automatically from attendance and ranking, and officers can override when needed with the guild able to see it. You won't need a 20-minute loot break between pulls.

### `app/blog/the-officer-burnout-problem-and-how-to-fix-it/page.tsx`

- Before: 'Guild officers burn out quietly and take the guild down with them. Here\'s why it happens, what accelerates it, and how to build an officer structure that lasts.'
  After: "When a guild officer burns out, the guild often goes with them. Why it happens, the warning signs, and how to split the work so your officers last."
- Before: 'Guild officers burn out quietly and take the guild down with them. Here\'s why it happens and how to build an officer structure that lasts.'
  After: "When a guild officer burns out, the guild often goes with them. Why it happens, the warning signs, and how to split the work so your officers last."
- Before: 'Guild officers burn out quietly and take the guild down with them. Here\'s why it happens, what accelerates it, and how to build an officer structure that lasts.'
  After: "When a guild officer burns out, the guild often goes with them. Why it happens, the warning signs, and how to split the work so your officers last."
- Before: The officer who holds everything together quits the game, and within two weeks the guild is dead. You've seen it happen. Maybe you've been that officer. Here's why it keeps happening and what guilds can actually do about it.
  After: The officer who holds everything together quits the game, and within two weeks the guild is dead. You've seen it happen. Maybe you've been that officer. This is why it keeps happening and what guilds can do about it.
- Before: Officer burnout doesn't announce itself. There's no dramatic blowup, no guild meeting, no farewell post. What happens is quieter: the officer who used to update the spreadsheet every Tuesday starts doing it Thursday, then the following Monday, then not at all. The one who ran invites stops answering DMs about raid spots. The GM logs in less, says less in Discord, and one day posts a two-sentence message about needing a break.
  After: Officer burnout usually happens without a blowup, a guild meeting, or a farewell post. The officer who used to update the spreadsheet every Tuesday starts doing it Thursday, then the following Monday, then not at all. The one who ran invites stops answering DMs about raid spots. The GM logs in less, says less in Discord, and one day posts a two-sentence message about needing a break.
- Before: The guild doesn't collapse because of the absence. It collapses because everything that officer was doing was invisible, and now nobody knows how to pick it up. The loot data lives in a spreadsheet only they understand. The recruit pipeline was a series of DMs only they were having. The raid comp decisions were in their head. When they leave, they take the guild's operating system with them.
  After: The guild collapses because nobody knew how much that officer was doing, and now nobody knows how to pick it up. The loot data lives in a spreadsheet only they understand. The recruit pipeline was a series of DMs only they were having. The raid comp decisions were in their head.
- Before: It's easy to say "they took on too much." That's true, but it's not useful. The question is why they took on too much, and the answer is almost always the same set of structural problems.
  After: It's easy to say "they took on too much." That's true, but it doesn't tell you what to change. When you look at why they took on too much, you almost always find the same problems.
- Before: The work is invisible
  After: Nobody sees the work
- Before: When the work is invisible, nobody says thanks. When nobody says thanks, the officer starts asking themselves why they're doing this. That question has a shelf life. After a few weeks of asking it, the answer becomes "I shouldn't be."
  After: When nobody sees the work, nobody says thanks, and the officer starts asking themselves why they're doing this. After a few weeks of asking, the answer becomes "I shouldn't be."
- Before: The work concentrates
  After: One person ends up with all of it
- Before: Guilds start with two or three officers who split responsibilities roughly evenly. Over time, the most reliable officer picks up tasks that other officers drop. Not because anyone asks them to. Because the work needs doing and they care enough to notice.
  After: Guilds start with two or three officers who split responsibilities roughly evenly. Over time, the most reliable officer picks up tasks that other officers drop. Nobody asks them to. The work needs doing and they care enough to notice.
- Before: Six months later, one person is running loot, attendance, recruitment, raid comp, and conflict resolution. The other officers are still in the channel but functionally inactive. The guild doesn't realize it's a single point of failure until the point fails.
  After: Six months later, one person is running loot, attendance, recruitment, raid comp, and conflict resolution. The other officers are still in the channel but functionally inactive. The guild doesn't find out how much it relied on that one person until they stop.
- Before: Most guild management runs on spreadsheets, DMs, and tribal knowledge. These tools scale exactly until they don't. A spreadsheet that works for 10 raiders becomes a maintenance nightmare at 25. DMs that work for one officer become impossible when you try to hand them off to a second person.
  After: Most guild management runs on spreadsheets, DMs, and things people just know. A spreadsheet that works for 10 raiders becomes a maintenance nightmare at 25. DMs that work for one officer become impossible when you try to hand them off to a second person.
- Before: Every hour an officer spends fighting tools is an hour they could spend actually leading. But they keep doing it because the alternative is admitting the system is broken and rebuilding it from scratch, which is even more work. So they patch, they cope, and eventually they quit.
  After: Every hour an officer spends fighting tools is an hour they could spend leading. They keep doing it because the alternative is admitting the system is broken and rebuilding it from scratch, which is even more work. So they patch it and put up with it, and eventually they quit.
- Before: Raiders log off after the raid and play something else. Officers get DMs on off nights about loot disputes, roster questions, and recruit applications. The job follows them into every channel, every login, every notification. A raider can take a week off and nobody notices. An officer takes a week off and comes back to a fire.
  After: Raiders log off after the raid and play something else. Officers get DMs on off nights about loot disputes, roster questions, and recruit applications. A raider can take a week off and nobody notices. An officer takes a week off and comes back to a fire.
- Before: Officer burnout isn't a personal problem. It's a guild stability problem. When a key officer burns out, the guild loses more than a warm body in the roster:
  After: When a key officer burns out, the guild loses more than a spot on the roster:
- Before: <strong>Institutional knowledge disappears.</strong> How does the loot system actually work? What's the recruit pipeline? Which raiders are flight risks? That was all in the officer's head.
  After: <strong>What they knew goes with them.</strong> How does the loot system actually work? What's the recruit pipeline? Which raiders are flight risks? That was all in the officer's head.
- Before: <strong>Remaining officers inherit the load.</strong> The same concentration dynamic starts over, now with fewer people and higher stakes.
  After: <strong>Remaining officers inherit the load.</strong> The work piles up on one person again, now with fewer people to share it.
- Before: The answer isn't "find tougher officers." That's just finding someone with a longer fuse before the same thing happens again. The fix is structural: reduce the total amount of officer work, distribute what remains, and make the work visible.
  After: Finding tougher officers only buys you more time before the same thing happens again. You have to cut the total amount of officer work, split up what's left, and let the guild see it getting done.
- Before: Most officer hours go to data entry, not decision-making. Tracking attendance in a spreadsheet, updating loot records, calculating scores, reconciling who was where and when. This is exactly the kind of work that a tool should handle.
  After: Most officer hours go to data entry: tracking attendance in a spreadsheet, updating loot records, calculating scores, reconciling who was where and when. A tool should be doing that.
- Before: A purpose-built system like <a href={APP_URL}>LootList+</a> {' '}eliminates hours of weekly spreadsheet work. Attendance is tracked automatically, loot scores calculate themselves, and raiders can submit and manage their own loot lists without officer involvement. The officer's job shifts from data entry to decision-making, which is the part they actually signed up for.
  After: <a href={APP_URL}>LootList+</a> takes hours of weekly spreadsheet work off your officers. Attendance is tracked automatically, loot scores calculate themselves, and raiders can submit and manage their own loot lists without officer involvement. Officers get to make decisions, which is the part they signed up for.
- Before: Distribute ownership with clear boundaries
  After: Give each job an owner
- Before: "Everyone helps out" is not a plan. Specific people own specific things. Write it down. Post it somewhere visible. One officer owns loot. One owns recruitment. One owns raid logistics. If your guild only has two officers, that's fine. Two people with clear lanes is better than four people with vague shared responsibility.
  After: "Everyone helps out" is not a plan. Write down who owns what and post it somewhere visible. One officer owns loot. One owns recruitment. One owns raid logistics. If your guild only has two officers, that's fine. Two people who know their jobs are better than four people with vague shared responsibility.
- Before: The key detail: make the ownership visible to the guild, not just to the officers. When raiders know who handles what, they stop defaulting every question to the GM. That alone reduces the GM's message volume significantly.
  After: Post it where the whole guild can see it. When raiders know who handles what, they stop sending every question to the GM. That alone cuts the GM's message volume significantly.
- Before: Make the work visible
  After: Let the guild see the work
- Before: If raiders can't see what officers do, they can't appreciate it or help. A few ways to surface the work without being dramatic about it:
  After: If raiders can't see what officers do, they can't appreciate it or help. A few ways to show it without being dramatic about it:
- Before: <strong>Post attendance after every raid.</strong> Even a one-line summary in a dedicated channel ("14/15 raiders present, 2 late, 1 excused") signals that someone is tracking it. Raiders who see this tend to take attendance more seriously.
  After: <strong>Post attendance after every raid.</strong> Even a one-line summary in a dedicated channel ("14/15 raiders present, 2 late, 1 excused") shows that someone is tracking it. Raiders who see this tend to take attendance more seriously.
- Before: <strong>Make loot decisions transparent.</strong> If your loot system produces a score, show the score. If the decision was made by council, post the reasoning. When raiders can see the "why," they stop asking officers to justify every call.
  After: <strong>Show how loot was decided.</strong> If your loot system produces a score, show the score. If the decision was made by council, post the reasoning. When raiders can see the "why," they stop asking officers to justify every call.
- Before: <strong>Run a weekly "state of the guild" message.</strong> Three sentences. What went well, what needs work, what's coming. This takes two minutes to write and makes the guild feel managed instead of adrift.
  After: <strong>Run a weekly "state of the guild" message.</strong> Write three sentences: what went well, what needs work, what's coming. It takes two minutes, and the guild can tell someone is running things.
- Before: Nobody should run every raid forever. If you have two people who can call fights, alternate weeks. If recruitment is draining one officer, swap it with another responsibility for a tier. The goal is not equal suffering. It's that no single officer goes so long without a break that quitting starts to look attractive.
  After: Nobody should run every raid forever. If you have two people who can call fights, alternate weeks. If recruitment is draining one officer, swap it with another responsibility for a tier. Don't let any one officer go so long without a break that quitting starts to look attractive.
- Before: This only works if the officer knowledge lives somewhere accessible. If the loot system is in one person's spreadsheet with custom formulas nobody else understands, you can't rotate. If it's in a tool that any officer can log into, you can.
  After: This only works if other officers can get at the information. If the loot system is in one person's spreadsheet with custom formulas nobody else understands, you can't rotate. If it's in a tool that any officer can log into, you can.
- Before: This sounds obvious. It almost never happens. A GM who says "hey, thanks for handling loot last night, the distribution was clean" in officer chat is doing more for retention than any rank perk or loot bonus. Officers don't quit because the work is hard. They quit because the work is hard and nobody notices.
  After: This sounds obvious, and it almost never happens. A GM who says "hey, thanks for handling loot last night, the distribution was clean" in officer chat is doing more for retention than any rank perk or loot bonus. Officers can handle hard work. They quit when it's hard and nobody notices.
- Before: <strong>"I'll just do it myself."</strong> {' '}The moment an officer stops delegating and starts absorbing, the clock is ticking.
  After: <strong>"I'll just do it myself."</strong> Once an officer stops delegating and starts absorbing, you don't have long.
- Before: <strong>Venting about raiders.</strong> Frustration with individual raiders is normal. Frustration with the guild as a whole is a signal.
  After: <strong>Venting about raiders.</strong> Frustration with individual raiders is normal. Frustration with the guild as a whole is a warning.
- Before: The window between noticing these signs and losing the officer is shorter than you think. If you see two or more, have a real conversation. Not "are you okay?" but "what can we take off your plate this week?" The second question actually leads somewhere.
  After: Once you notice these signs, you have less time than you think before you lose the officer. If you see two or more, have a real conversation. "Are you okay?" doesn't get you far. Ask "what can we take off your plate this week?"
- Before: The Bottom Line
  After: Keeping Officers for Years
- Before: Officer burnout is a structural problem, not a willpower problem. The officers who burn out fastest are usually the ones who care the most, which means your guild loses its best leaders first. The fix is to reduce the total work through automation, distribute what remains across clear roles, and make the work visible enough that it gets recognized.
  After: The officers who burn out fastest are usually the ones who care the most, so your guild loses its best leaders first. Willpower won't fix that.
- Before: The guilds that keep officers for years aren't the ones with the lowest expectations. They're the ones where the tooling handles the repetitive work, the responsibilities are shared, and the GM says thanks often enough that the officers never have to wonder if anyone notices.
  After: The guilds that keep officers for years hand the repetitive work to a tool and share the rest, and the GM says thanks often enough that officers never have to wonder if anyone notices.
- Before: Want to take busywork off your officers' plate?{' '} <a href={APP_URL}>LootList+</a> automates attendance, loot scoring, and list management so your officers can focus on leading instead of updating spreadsheets. Set it up before your next raid tier and give your officers their evenings back.
  After: <a href={APP_URL}>LootList+</a> automates attendance, loot scoring, and list management. Set it up before your next raid tier and give your officers their evenings back.

### `app/blog/why-attendance-tracking-matters-more-than-loot-rules/page.tsx`

- Before: 'Your loot system is only as good as your attendance data. Learn why tracking attendance consistently is the single most important thing a WoW guild can do for fair loot.'
  After: "Your loot system is only as good as your attendance data. Why tracking attendance matters more than which loot system you run, and how to do it every raid."
- Before: 'Your loot system is only as good as your attendance data. Here\'s why attendance is the foundation of fair loot.'
  After: "Your loot system is only as good as your attendance data. Why tracking it matters more than which loot system you run."
- Before: 'Your loot system is only as good as your attendance data. Learn why tracking attendance consistently is the single most important thing a WoW guild can do for fair loot.'
  After: "Your loot system is only as good as your attendance data. Why tracking attendance matters more than which loot system you run, and how to do it every raid."
- Before: Your loot system is only as good as your attendance data. If you're spending hours debating DKP vs EPGP but tracking attendance in a spreadsheet that's three weeks out of date, you're solving the wrong problem.
  After: Your loot system is only as good as your attendance data. If you're spending hours debating DKP vs EPGP but tracking attendance in a spreadsheet that's three weeks out of date, fix the spreadsheet first.
- Before: Guild leaders love to debate loot systems. DKP vs EPGP vs Loot Council vs whatever hybrid someone cooked up on their server's Discord. But after running guilds across multiple expansions, I can tell you the single biggest factor in whether your loot system feels fair has nothing to do with the system itself.
  After: Guild leaders love to debate loot systems. DKP vs EPGP vs Loot Council vs whatever hybrid someone cooked up on their server's Discord. I've run guilds across multiple expansions, and the biggest factor in whether a loot system feels fair is whether you track attendance consistently.
- Before: It's whether you track attendance consistently.
  After: (removed)
- Before: Here's a scenario every guild leader has seen. Two raiders want the same weapon. Raider A has been at every raid for two months straight. Raider B shows up maybe half the time, sometimes late, sometimes leaves early. Under pure loot council, the officers probably give it to Raider A. Under DKP, it depends on who hoarded more points. Under rolls, it's a coin flip.
  After: Every guild leader has seen this one. Two raiders want the same weapon. Raider A has been at every raid for two months straight. Raider B shows up maybe half the time, sometimes late, sometimes leaves early. Under pure loot council, the officers probably give it to Raider A. Under DKP, it depends on who hoarded more points. Under rolls, it's a coin flip.
- Before: But here's the thing: in most guilds, when Raider B complains, nobody can actually prove that Raider A attended more. The attendance data is incomplete, outdated, or just doesn't exist. And without that data, every loot decision becomes a judgment call that someone will feel was unfair.
  After: In most guilds, when Raider B complains, nobody can prove that Raider A attended more. The attendance data is incomplete, outdated, or just doesn't exist. Without it, every loot decision becomes a judgment call that someone will feel was unfair.
- Before: Attendance is the one metric that nearly every raider agrees should matter. The person who shows up every week should have an edge over the person who doesn't. But if you can't prove it with numbers, you can't act on it.
  After: Nearly every raider agrees attendance should matter. The person who shows up every week should have an edge over the person who doesn't. But if you can't prove it with numbers, you can't act on it.
- Before: It's not that guilds don't try. Most start with something: a Google Sheet, a Discord bot, a hastily written note after raid. The problem is consistency. Attendance tracking has to happen every single raid night, without exception, or the data becomes unreliable.
  After: Most guilds start with something: a Google Sheet, a Discord bot, a hastily written note after raid. Keeping it going is the hard part. Attendance has to be recorded every single raid night, or the data becomes unreliable.
- Before: Here's how it usually falls apart:
  After: It usually falls apart in one of these ways:
- Before: <strong>Nobody can verify the numbers.</strong> Even when attendance is tracked, it's often locked in an officer-only sheet. Raiders can't check their own record, which defeats the purpose of transparent loot.
  After: <strong>Nobody can verify the numbers.</strong> Even when attendance is tracked, it's often locked in an officer-only sheet. Raiders can't check their own record, so they have to take your word for it.
- Before: Good attendance tracking isn't complicated. It just needs to be consistent, complete, and visible.
  After: You need four habits, and none of them are complicated.
- Before: If a raid happened, attendance gets recorded. Not "when we remember" or "for progression nights only." Every farm night, every alt run that counts toward loot. If it affects standings, it gets tracked.
  After: If a raid happened, attendance gets recorded. That includes every farm night and every alt run that counts toward loot. If it affects standings, it gets tracked.
- Before: Decide your rules before they come up. Does a late join get full credit? Half credit? Is a benched player counted as present? What about excused absences? These decisions are less important than the fact that you made them in advance and apply them the same way every time.
  After: Decide your rules before they come up. Does a late join get full credit? Half credit? Is a benched player counted as present? What about excused absences? What you decide matters less than deciding it in advance and applying it the same way every time.
- Before: Raiders should be able to see their own attendance record and everyone else's. This does two things: it lets people verify the data is correct, and it creates social accountability. When everyone can see who shows up and who doesn't, attendance tends to improve on its own.
  After: Raiders should be able to see their own attendance record and everyone else's. They'll catch mistakes in the data for you. And when everyone can see who shows up and who doesn't, attendance tends to improve on its own.
- Before: Attendance data that doesn't affect anything is just bookkeeping. For it to matter, it needs to feed directly into your loot system. Higher attendance should measurably improve your position, and that improvement should be visible before loot drops, not justified after the fact.
  After: If attendance doesn't affect anything, you're just doing bookkeeping. It needs to feed directly into your loot system. Higher attendance should measurably improve your position, and raiders should be able to see that before loot drops.
- Before: This is the core idea behind how{' '} <a href={APP_URL}>LootList+</a> handles loot priority. Your Loot Score is a combination of where an item falls on your ranked list, your attendance points, and any modifiers (trial penalty, officer bonus, etc.). Attendance isn't a tiebreaker. It's a major component of the score.
  After: <a href={APP_URL}>LootList+</a> scores loot this way. Your Loot Score is a combination of where an item falls on your ranked list, your attendance points, and any modifiers (trial penalty, officer bonus, etc.). Attendance is a major part of the score, so it does more than break ties.
- Before: What this means in practice: two raiders want the same item. One has it ranked #3 on their list, the other has it ranked #1. But the first raider has near-perfect attendance while the second has missed a third of the raids. The Loot Score balances these factors automatically. Everyone can see the math. No arguments, no judgment calls.
  After: Say two raiders want the same item. One has it ranked #3 on their list, the other has it ranked #1. But the first raider has near-perfect attendance while the second has missed a third of the raids. The Loot Score weighs both, and everyone can see the math.
- Before: See{' '} <a href="/research/wow-classic-loot-systems-2026"> how 84.8% of active guilds tune their attendance weighting </a>{' '} away from the shipped defaults.
  After: See <a href="/research/wow-classic-loot-systems-2026">how 84.8% of active guilds tune their attendance weighting</a> away from the shipped defaults.
- Before: The attendance data feeds directly into each raider's Loot Score, which is visible to everyone in the guild. When an item drops, the priority order is already settled. No spreadsheets, no debates.
  After: The attendance data feeds directly into each raider's Loot Score, which is visible to everyone in the guild. When an item drops, the priority order is already there.
- Before: The Compounding Effect
  After: What Changes After a Month or Two
- Before: Here's what guilds discover after a month or two of consistent attendance tracking: the loot arguments mostly stop. Not because people stop wanting the same items, but because the answer to "why did they get it over me?" is always available and always verifiable.
  After: After a month or two of consistent attendance tracking, the loot arguments mostly stop. People still want the same items, but anyone who asks "why did they get it over me?" can look it up.
- Before: Attendance tracking also has a secondary effect that guild leaders underestimate: it improves attendance. When raiders know their attendance directly affects their loot priority, and they can see the number, they show up more consistently. No nagging in Discord required.
  After: Attendance itself goes up too, which guild leaders underestimate. When raiders know their attendance directly affects their loot priority, and they can see the number, they show up more consistently. You can stop nagging in Discord.
- Before: And when attendance improves, progression improves. You're not subbing in undergeared pugs. You're not adjusting strats for a different comp every week. Your core team is there, they know the fights, and they know the system rewards them for it.
  After: Progression follows. You're not subbing in undergeared pugs or adjusting strats for a different comp every week. Your core team is there, and they know the fights.
- Before: <strong>Pick one method and stick with it.</strong> Doesn't matter if it's a spreadsheet, a bot, or a dedicated tool. What matters is doing it every raid.
  After: <strong>Pick one method and stick with it.</strong> A spreadsheet, a bot, or a dedicated tool will all do, as long as you use it every raid.
- Before: <strong>Tie it to loot.</strong> Attendance that doesn't affect anything is just a number. Make it count.
  After: <strong>Tie it to loot.</strong> Otherwise raiders have no reason to care about the number.
- Before: If you want to skip the spreadsheet entirely,{' '} <a href={APP_URL}>LootList+</a> handles attendance tracking, score calculation, and loot priority in one place. Set it up before your next raid night and let the data speak for itself.
  After: If you want to skip the spreadsheet entirely, <a href={APP_URL}>LootList+</a> handles attendance tracking, score calculation, and loot priority in one place. Set it up before your next raid night.
- Before: The best loot system in the world fails without good attendance data. Fix attendance first. The rest gets easier.
  After: (removed)

### `app/blog/page.tsx`

- Before: 'Most guild recruitment fills seats with raiders who quit in 4 weeks. Here\'s how to write apps, run trials, and build a roster that survives the tier.'
  After: 'Most guild recruitment fills seats with raiders who quit in 4 weeks. How to write a post that filters, run a trial, and build a roster that survives the tier.'
- Before: 'Loot drama kills more guilds than bad mechanics. Here\'s how to prevent it, defuse it when it happens, and build a system raiders actually trust.'
  After: 'Loot drama kills more guilds than bad mechanics. What causes it, how to answer the five most common disputes, and how to calm one down after it starts.'
- Before: 'Spreadsheets were the default for Classic loot tracking, but they break at scale. Here\'s how to run a clean loot system without one.'
  After: 'Spreadsheets were the default for Classic loot tracking, but they break at scale. Why they break, what guilds use now, and a three-week plan to switch.'
- Before: 'Two of the most popular loot systems in WoW, compared honestly. When priority lists win, when council wins, and when you should use both.'
  After: 'The two most popular loot systems in WoW. What each one does better, how each one fails, and when to use both.'
- Before: 'Guild officers burn out quietly and take the guild down with them. Here\'s why it happens, what accelerates it, and how to build an officer structure that lasts.'
  After: 'When a guild officer burns out, the guild often goes with them. Why it happens, the warning signs, and how to split the work so your officers last.'
- Before: 'New raiders quit in the first two weeks more than at any other point. Here\'s how to run a guild onboarding process that keeps them excited instead of overwhelmed.'
  After: 'New raiders quit in the first two weeks more than at any other point. A week-one plan for welcoming them, seating them, and running a trial they understand.'
- Before: 'DKP had its time, but Classic guilds in 2026 have moved on. Here\'s what replaced it, why, and what the best guilds are running today.'
  After: 'Most Classic guilds have moved off DKP. Where it breaks down, how loot council, EPGP, soft reserve and priority lists compare, and how to switch.'
- Before: 'Your loot system is only as good as your attendance data. If you\'re spending hours debating DKP vs EPGP but tracking attendance in a spreadsheet that\'s three weeks out of date, you\'re solving the wrong problem.'
  After: 'Your loot system is only as good as your attendance data. Why tracking it matters more than which loot system you run, and how to do it every raid.'
- Before: 'Compare DKP, EPGP, Loot Council, Suicide Kings, and more. A practical guide to building a loot system your raiders actually trust.'
  After: 'Where DKP, EPGP, Loot Council, and Suicide Kings break down, and how to build a loot system your raiders trust.'

### `app/components/landing/BlogRelatedPosts.tsx`

- Before: 'Recruiting raiders is easy. Keeping them past week 4 is the actual problem. Here\'s how to write apps, run trials, and retain who you find.'
  After: 'Recruiting raiders is easy. Keeping them past week 4 is harder. How to write a post that filters, run a trial, and keep who you find.'
- Before: 'Loot drama kills more guilds than bad mechanics. Here\'s how to prevent it and defuse it when it happens.'
  After: 'Loot drama kills more guilds than bad mechanics. What causes it, and how to calm it down after it starts.'
- Before: 'Spreadsheets were the default for Classic loot tracking, but they break at scale. Here\'s how to ditch them.'
  After: 'Spreadsheets were the default for Classic loot tracking, but they break at scale. Why, and how to switch in three weeks.'
- Before: 'Two of the most popular loot systems in WoW, compared honestly. When priority lists win, when council wins, and when you should use both.'
  After: 'The two most popular loot systems in WoW. What each one does better, how each one fails, and when to use both.'
- Before: 'Guild officers burn out quietly and take the guild down with them. Here\'s why and how to fix it.'
  After: 'When a guild officer burns out, the guild often goes with them. Why it happens, and how to split the work.'
- Before: 'New raiders quit in the first two weeks more than any other time. Here\'s how to onboard them without overwhelming them.'
  After: 'New raiders quit in the first two weeks more than any other time. A week-one plan for welcoming and seating them.'
- Before: 'DKP had its time, but Classic guilds in 2026 have moved on. Here\'s what replaced it and why.'
  After: 'Most Classic guilds have moved off DKP. Where it breaks down, and what they use now.'
- Before: 'Your loot system is only as good as your attendance data. Fix attendance first, the rest gets easier.'
  After: 'Your loot system is only as good as your attendance data. How to record it every raid and tie it to loot.'
- Before: 'A practical guide to building a loot system your raiders actually trust. Compare DKP, EPGP, Loot Council and more.'
  After: 'Where DKP, EPGP, Loot Council and Suicide Kings break down, and how to build a system your raiders trust.'

### `app/compare/page.tsx`

- Before: Every system solves a different part of the loot problem. Here is where each one works, where it creates officer work, and when LootList+ is the better fit.
  After: Every system solves a different part of the loot problem. This page covers where each one works, where it creates officer work, and when LootList+ is the better fit.
- Before: <span className="font-semibold text-foreground">Keep your current system</span> if it creates no officer overhead, raiders understand every decision, and the guild genuinely trusts it. Switching tools for sport is how officers invent new chores.
  After: <span className="font-semibold text-foreground">Keep your current system</span> if it creates no officer overhead, raiders understand every decision, and the guild trusts it. Switching tools is work, and you'd be doing it for nothing.
- Before: How LootList+ stacks up against the most common loot systems in Classic.
  After: What each of the common Classic loot systems does, feature by feature.
- Before: A few notes, because we'd rather be accurate than flattering: <strong className="text-foreground-secondary">TMB does track raid attendance.</strong> It has raid groups, attendance percentages, a configurable decay window, per-raid remarks (late, benched, no-show, gave notice), and it can pull attendees straight from Warcraft Logs. What it doesn't do is turn any of that into loot priority. The percentage is shown next to a raider's name while officers assign prios; the officers still do the math.
  After: <strong className="text-foreground-secondary">TMB does track raid attendance.</strong> It has raid groups, attendance percentages, a configurable decay window, per-raid remarks (late, benched, no-show, gave notice), and it can pull attendees straight from Warcraft Logs. It doesn't turn any of that into loot priority. The percentage is shown next to a raider's name while officers assign prios; the officers still do the math.
- Before: TMB also caps how many items a raider can wishlist and supports multiple lists, so it isn't a free-for-all, it just doesn't use per-item point costs the way brackets do. And its loot page compiles every raider's wishlists and prios per item, which is the closest thing to a Master Sheet outside LootList+, minus the computed scores.
  After: TMB also caps how many items a raider can wishlist and supports multiple lists. It doesn't use per-item point costs the way brackets do. Its loot page compiles every raider's wishlists and prios per item, which is the closest thing to a Master Sheet outside LootList+, minus the computed scores.
- Before: Zev is a guild officer and raid lead who built LootList+ after years of managing loot across spreadsheets, Discord channels, and broken addon configs. Here's a straight conversation about why LootList+ exists and how it stacks up.
  After: Zev is a guild officer and raid lead who built LootList+ after years of managing loot across spreadsheets, Discord channels, and broken addon configs. These are the questions guilds ask most.
- Before: Nothing's "wrong" with them, they just solve part of the problem. DKP tracks attendance but creates hoarding. EPGP fixes hoarding but ignores what raiders actually want. Suicide Kings keeps it to one simple rotation, but the list can't tell who needs a drop most. Loot council gives officers total control but zero transparency. TMB lets raiders rank items but doesn't help you decide who gets what.
  After: Nothing's "wrong" with them, they just solve part of the problem. DKP tracks attendance but creates hoarding. EPGP fixes hoarding but ignores what raiders actually want. Suicide Kings keeps it to one simple rotation, but the list can't tell who needs a drop most. Loot council gives officers total control, and raiders can't see how they decided. TMB lets raiders rank items but doesn't help you decide who gets what.
- Before: Every guild I've been in ended up duct-taping 2 or 3 of these together. TMB for wishlists and attendance, a spreadsheet to weigh it all up, Discord for the loot council argument. It works until it doesn't, and it usually stops working when someone feels like they got screwed.
  After: Every guild I've been in ended up duct-taping 2 or 3 of these together. TMB for wishlists and attendance, a spreadsheet to weigh it all up, Discord for the loot council argument. It usually stops working when someone feels like they got screwed.
- Before: LootList+ is the system I wished existed. Raiders rank the items they want, just like TMB. But then the system actually computes who should get each item based on their rank, attendance, guild rank, role, and other factors. Every raider can see their score, see how it's calculated, and understand exactly why they're #1 or #5 for a given item.
  After: LootList+ is the system I wished existed. Raiders rank the items they want, just like TMB. Then it computes who should get each item based on their rank, attendance, guild rank, role, and other factors. Every raider can see their score, how it's calculated, and why they're #1 or #5 for a given item.
- Before: It's the transparency of DKP, the wishlist functionality of TMB, and the flexibility of loot council, without the drama of any of them.
  After: So you can see the numbers like you can in DKP, raiders rank what they want like they do in TMB, and officers can still make the call like a loot council.
- Before: TMB is solid for what it does. If all you need is "who wants this item," TMB answers that. But it stops there. When Thunderfury binding drops and 4 people have it ranked #1, TMB just shows you a list. Your officers still have to figure out who gets it, and that conversation happens in a Discord channel or someone's head.
  After: TMB is solid for what it does. If all you need is "who wants this item," TMB answers that. When Thunderfury binding drops and 4 people have it ranked #1, TMB just shows you a list. Your officers still have to figure out who gets it, and that conversation happens in a Discord channel or someone's head.
- Before: LootList+ shows you a score for each of those 4 people with a full breakdown. "Player A has it ranked higher, has 95% attendance, and has been passed twice before. Player B ranked it lower and missed 3 raids last month." The decision still belongs to your officers, but now there's a framework backing it up. And when the raider who didn't get it asks why, you have an answer that isn't "the officers decided."
  After: LootList+ shows you a score for each of those 4 people with a full breakdown. "Player A has it ranked higher, has 95% attendance, and has been passed twice before. Player B ranked it lower and missed 3 raids last month." The decision still belongs to your officers, and they have numbers to back it up. When the raider who didn't get it asks why, you can tell them something better than "the officers decided."
- Before: It does, and I want to be careful here because people repeat that it doesn't. TMB has raid groups, attendance percentages, a decay window so old raids stop counting, remarks like late, benched, and no-show, and it can pull the attendee list straight out of a Warcraft Logs report. That's a real attendance system, and it's better than the spreadsheet most guilds were using before it.
  After: It does, and I want to be careful here because people repeat that it doesn't. TMB has raid groups, attendance percentages, a decay window so old raids stop counting, remarks like late, benched, and no-show, and it can pull the attendee list straight out of a Warcraft Logs report. It's better than the spreadsheet most guilds were using before it.
- Before: The difference is what happens to that number. In TMB, attendance is a number displayed next to a raider's name while your officers assign prios. It informs the decision, but a human still has to weigh it against everyone else's attendance, their list position, and what they've already received. In LootList+, attendance is a weighted component of the score itself, so a raider at 95% and a raider at 60% are already separated before anyone opens Discord, and both of them can see exactly how many points that gap was worth.
  After: What differs is where that number goes. In TMB, it sits next to a raider's name while your officers assign prios, and a human still has to weigh it against everyone else's attendance, their list position, and what they've already received. In LootList+, attendance is a weighted component of the score itself, so a raider at 95% and a raider at 60% are already separated before anyone opens Discord, and both of them can see exactly how many points that gap was worth.
- Before: DKP solved attendance back in 2005 and that part still works. The problem is the bidding and hoarding. Raiders sit on their points for months waiting for one specific item, then blow their whole stack. Meanwhile, upgrades that would've helped the raid rot because nobody wants to "waste" DKP on them.
  After: DKP solved attendance back in 2005 and that part still works. The bidding and hoarding is where it goes wrong. Raiders sit on their points for months waiting for one specific item, then blow their whole stack. Meanwhile, upgrades that would've helped the raid rot because nobody wants to "waste" DKP on them.
- Before: LootList+ gives you the attendance tracking that makes DKP good without the point economy that makes it weird. Your score is computed, not spent. Getting an item doesn't drain a bank. It just updates your history and bad luck protection adjusts naturally.
  After: LootList+ keeps the attendance tracking that makes DKP good and drops the point economy that makes it weird. You never spend your score. Getting an item updates your history, and bad luck protection adjusts from there.
- Before: EPGP fixed the hoarding problem by decaying points over time. Smart. But it still doesn't account for what raiders actually want. Two people with the same EP/GP ratio could both "deserve" an item equally, but one of them has it as their #1 priority and the other has it at #30. EPGP can't see that.
  After: EPGP fixed the hoarding problem by decaying points over time. It still doesn't account for what raiders actually want. Two people with the same EP/GP ratio could both "deserve" an item equally, but one of them has it as their #1 priority and the other has it at #30. EPGP can't see that.
- Before: LootList+ combines the decay concept (rolling attendance windows) with item-level priority (ranked lists). You get the fairness of EPGP with the specificity of wishlists.
  After: LootList+ has something like decay, because attendance is counted over a rolling window, and it knows where each raider ranked the item.
- Before: Suicide Kings is the simplest of the bunch, and that's the whole appeal. Everyone sits on one ordered list. The highest person who wants the drop gets it, then "suicides" to the bottom. No points, no bidding, no spreadsheets. For a small guild that just wants a fair rotation, it genuinely works.
  After: Suicide Kings is the simplest of the bunch, and that's the whole appeal. Everyone sits on one ordered list. The highest person who wants the drop gets it, then "suicides" to the bottom. There are no points and no bidding. For a small guild that just wants a fair rotation, it works.
- Before: Not really. The score is a recommendation, not a mandate. Officers still make the final call. But having a computed score means your loot council starts from data, not vibes. And every setting is configurable. You can adjust attendance weight, rank modifiers, role bonuses, bad luck protection, trial penalties. If you want a lighter touch, dial things down. The system adapts to how your guild runs, not the other way around.
  After: Not really. The score is a recommendation and officers still make the final call. Your loot council just starts with the numbers in front of them. Every setting is configurable: attendance weight, rank modifiers, role bonuses, bad luck protection, trial penalties. If you want a lighter touch, dial things down.
- Before: The guilds that tell me they don't need a formula are usually the same guilds that have loot drama in Discord after every raid night. A score doesn't remove officer judgment. It gives it a foundation.
  After: The guilds that tell me they don't need a formula are usually the same guilds that have loot drama in Discord after every raid night.
- Before: It is. If a raider has been passed on an item multiple times, their score for that item goes up automatically. It's a small incremental bonus, configurable, that prevents the "I've been waiting 3 months" frustration. No other loot system I've seen does this.
  After: It is. If a raider has been passed on an item multiple times, their score for that item goes up automatically. It's a small bonus you can configure, and it's there for the raider who's been waiting 3 months on one drop. No other loot system I've seen does this.
- Before: Raiders rank 50 items. The top slots are organized into brackets with allocation point limits. Reserved items (the big ones, weapons, tier tokens) cost more points. Limited items cost less. This forces raiders to make real choices instead of putting every weapon in their top 5. It mirrors how loot council officers think. "You can't have everything, so tell me what you actually care about."
  After: Raiders rank 50 items. The top slots are organized into brackets with allocation point limits. Reserved items (the big ones, weapons, tier tokens) cost more points. Limited items cost less. Raiders have to make real choices instead of putting every weapon in their top 5. A loot council thinks the same way: "You can't have everything, so tell me what you actually care about."
- Before: If your guild has zero loot drama, your officers aren't burned out, and nobody questions how decisions are made, keep doing what you're doing. But if you've ever had a raider quit because they felt the system was unfair, or an officer spend an hour after raid explaining a loot decision, or you've got 3 tabs of spreadsheets open during raid night, LootList+ is built for exactly that.
  After: If your guild has zero loot drama, your officers aren't burned out, and nobody questions how decisions are made, keep doing what you're doing. I built LootList+ for the guild where a raider quit because they felt the system was unfair, or an officer spends an hour after raid explaining a loot decision, or someone has 3 tabs of spreadsheets open during raid night.
- Before: It's free to try. Set up your guild, import your roster, and see what it looks like with real data. That's usually when it clicks.
  After: It's free to try. Set up your guild, import your roster, and see what it looks like with real data.
- Before: See it for yourself. Set up your guild in under 5 minutes.
  After: Set up your guild in under 5 minutes.

### `app/about/page.tsx`

- Before: 'LootList+ was built by a World of Warcraft guild to replace fragile loot spreadsheets with ranked lists, attendance, and transparent priority scores.'
  After: 'LootList+ was built by a World of Warcraft guild to replace its loot spreadsheets. Raiders rank what they want, attendance counts, and everyone can see the scores.'
- Before: LootList+ started inside Big Yikes after years of running DFT-style loot lists through spreadsheets, Discord channels, and addon exports. The underlying idea worked: raiders told us what they wanted, attendance mattered, and everyone could understand the rules. The administration was the problem.
  After: LootList+ started inside Big Yikes after years of running DFT-style loot lists through spreadsheets, Discord channels, and addon exports. The lists themselves worked: raiders told us what they wanted, attendance mattered, and everyone could understand the rules. Keeping the spreadsheet running was the hard part.
- Before: One broken formula, one stale attendance tab, or one officer stepping away could make the entire system feel unreliable. LootList+ keeps the fairness of ranked lists and replaces the fragile parts with a product the whole guild can inspect.
  After: One broken formula, one stale attendance tab, or one officer stepping away, and nobody trusted the numbers. LootList+ keeps the ranked lists and replaces the spreadsheet with something the whole guild can check.
- Before: Raiders submit ranked loot lists. Officers track attendance and configure the rules their guild actually uses. LootList+ combines those inputs into an item-specific Loot Score, so every drop has a visible priority order and every score can be explained.
  After: Raiders submit ranked loot lists. Officers track attendance and set the rules their guild uses. LootList+ turns those into a Loot Score for each raider on each item, so every drop has a priority order the guild can see, and every score opens to show how it was calculated.
- Before: Across active guilds,{' '} <a href="/research/wow-classic-loot-systems-2026" className="text-accent underline underline-offset-2 hover:text-accent/80" > 29.5% of awarded items went to a top-priority-bracket pick </a> , the kind of number a spreadsheet never surfaces.
  After: Across active guilds, <a href="/research/wow-classic-loot-systems-2026" className="text-accent underline underline-offset-2 hover:text-accent/80">29.5% of awarded items went to a top-priority-bracket pick</a>.
- Before: 'Raiders should have agency over the items they care about.'
  After: 'Raiders should have a say in the items they care about.'
- Before: 'Attendance should matter in a way everyone can verify.'
  After: 'Attendance should count, and everyone should be able to check it.'
- Before: 'Officers should keep judgment without relying on private math.'
  After: 'Officers should make the final call, and show the numbers behind it.'
- Before: 'A loot system should reduce drama and administration, not create more of both.'
  After: 'A loot system should leave officers with less work and fewer arguments than they had before.'
- Before: 'Comparisons should be honest. If another system fits a guild better, we will say so.'
  After: 'If another system fits your guild better, we will say so.'
- Before: LootList+ was created by Zev, a product designer, guild officer, and raid lead who spent six years using and maintaining loot-list systems in active WoW guilds. It is developed in public view through its{' '} <Link href="/changelog" className="text-white underline hover:text-[#9940ec] transition-colors">changelog</Link>, community feedback, and{' '} <a href="https://github.com/alexandermayes/loot-list-plus" className="text-white underline hover:text-[#9940ec] transition-colors">GitHub repository</a>, and it continues to run real raid nights.
  After: LootList+ was created by Zev, a product designer, guild officer, and raid lead who spent six years using and maintaining loot-list systems in active WoW guilds. You can follow the work in the <Link href="/changelog" className="text-white underline hover:text-[#9940ec] transition-colors">changelog</Link> and the <a href="https://github.com/alexandermayes/loot-list-plus" className="text-white underline hover:text-[#9940ec] transition-colors">GitHub repository</a>, and a lot of it comes from guild feedback.
- Before: Core LootList+ features are free. Premium is for guilds that run multiple raid teams, host reserve runs, or need a complete officer activity feed. One subscription covers the whole guild for $4.99 per month or $39 per year. See the full breakdown on the{' '} <Link href="/pricing" className="text-white underline hover:text-[#9940ec] transition-colors">pricing page</Link>.
  After: Core LootList+ features are free. Premium is for guilds that run multiple raid teams, host reserve runs, or need a complete officer activity feed. One subscription covers the whole guild for $4.99 per month or $39 per year. The <Link href="/pricing" className="text-white underline hover:text-[#9940ec] transition-colors">pricing page</Link> has the full breakdown.
- Before: Create a guild, configure the rules, and see what the priority order looks like with real data.
  After: Create a guild, set your rules, and see the priority order your own raiders would get.

### `app/components/landing/LandingCTA.tsx`

- Before: A better way to run loot.
  After: Sort out your guild's loot.
- Before: Bring loot lists, attendance, and fair distribution into one system your whole guild can trust.
  After: Set up your guild, import your roster, and have raiders submit their lists before your next raid night.

### `app/components/landing/LandingCompare.tsx`

- Before: 'Raiders rank up to 50 items by priority. Officers see exactly what everyone wants.'
  After: 'Raiders rank up to 50 items, most wanted first. Officers see what everyone wants.'
- Before: 'A 7-component formula computes who should get each item based on rank, attendance, role, and more.'
  After: 'A 7-component formula works out who should get each item, using rank, attendance, role, and more.'
- Before: 'Every raider can see exactly why they\'re ranked #1 or #5 for any item, with a full component-by-component explanation.'
  After: 'Every raider can see why they\'re ranked #1 or #5 for any item, component by component.'
- Before: 'Raiders who keep getting passed on an item get an incremental score boost automatically. Configurable by officers.'
  After: 'Raiders who keep getting passed on an item get an automatic score boost for it. Officers can adjust it.'
- Before: LootList+ combines ranked loot lists, attendance-weighted scoring, and transparent priority into one system. No spreadsheets, no guesswork.
  After: LootList+ puts ranked loot lists, attendance, and the priority order for every item in one place.

### `app/components/landing/LandingFeatures.tsx`

- Before: 'Create clear, transparent loot priorities'
  After: 'See the priority order for every item'
- Before: 'Track attendance and reward consistency'
  After: 'Count attendance toward every Loot Score'
- Before: "See every raider's loot needs in one place"
  After: "See every raider's list on one Master Sheet"
- Before: 'Manage loot across every raid and phase'
  After: 'Look up who won what, and when'
- Before: 'Get rewarded for showing up consistently'
  After: 'Raise your score by showing up'
- Before: 'Keep your priorities organized each phase'
  After: 'Keep a separate list for each phase'

### `app/components/landing/LandingHowItWorks.tsx`

- Before: Set up your guild and start getting loot in minutes.
  After: Set up your guild in three steps.
- Before: 'Link your WoW guild with Discord so members can join instantly.'
  After: 'Link your WoW guild with Discord so members can join.'
- Before: 'Raiders rank their most wanted items with a simple 50-level system.'
  After: 'Raiders put the items they want in order, from 50 down to 1. 50 is the one they want most.'
- Before: 'Distribute fairly'
  After: 'Award the drop'
- Before: 'Officers assign loot using transparent, attendance-based priority.'
  After: 'Officers see who has priority, based on list rank and attendance, and award the item.'

### `app/components/landing/LandingLootDecision.tsx`

- Before: When an item drops, the decision is already{' '} <span className="font-wow text-shimmer-purple text-32 md:text-44">explainable</span>.
  After: When an item drops, everyone can see <span className="font-wow text-shimmer-purple text-32 md:text-44">who's next</span>.
- Before: Every candidate's list rank, attendance, and bad-luck protection roll into one Loot Score anyone can inspect. See the real numbers:{' '} <a href="/research/wow-classic-loot-systems-2026" className="text-accent underline underline-offset-2 hover:text-accent/80" > 45.5% of active guilds turn on bad-luck protection </a> , according to our research report on how guilds actually run loot.
  After: Every candidate's list rank, attendance, and bad-luck protection add up to one Loot Score that anyone in the guild can open. Our research report has the numbers from real guilds: <a href="/research/wow-classic-loot-systems-2026" className="text-accent underline underline-offset-2 hover:text-accent/80">45.5% of active guilds turn on bad-luck protection</a>.

### `app/components/landing/LandingValueProps.tsx`

- Before: Built for guilds who take<br /> <span className="font-wow text-shimmer-purple text-32 md:text-44">loot seriously</span>.
  After: What officers and raiders<br /> <span className="font-wow text-shimmer-purple text-32 md:text-44">say about it</span>.

### `app/components/landing/PremiumHero.tsx`

- Before: <span className="font-wow text-shimmer-gold text-48 md:text-64 lg:text-80 leading-[0.82]">Legendary</span> {' '}tools for serious guilds.
  After: <span className="font-wow text-shimmer-gold text-48 md:text-64 lg:text-80 leading-[0.82]">Legendary</span> {' '}tools for bigger guilds.
- Before: Everything your guild already uses stays free. Premium adds the tools multi-team guilds ask for, at less than one raider's consumables budget.
  After: Everything your guild already uses stays free. Premium adds raid teams, reserve runs, and an officer activity feed, at less than one raider's consumables budget.

### `app/components/landing/PremiumFeatures.tsx`

- Before: 'Split your roster into separate raid groups, each with its own schedule, attendance tracking, and loot views. Built for guilds running more than one raid night.'
  After: 'Split your roster into separate raid groups, each with its own schedule, attendance tracking, and loot views. For guilds running more than one raid night.'
- Before: 'LootList+ is built by one person. Premium keeps the servers running and the features coming for every guild, free tier included.'
  After: 'LootList+ is built by one person. Premium pays for the servers and for new features, which every guild gets, free tier included.'

### `app/pricing/page.tsx`

- Before: 'Run ranked loot lists, attendance, and transparent item priority free. Premium adds raid teams, reserve runs, and Discord bot lookups for $4.99/month.'
  After: 'Run ranked loot lists, attendance, and item priority free. Premium adds raid teams, reserve runs, and Discord bot lookups for $4.99/month.'
- Before: 'Transparent item-by-item Loot Scores'
  After: 'A Loot Score for every raider on every item'
- Before: One guild. One plan. No per-raider pricing.
  After: One price covers the whole guild.
- Before: Start with the complete core loot system for free. Upgrade the whole guild only when you need multiple raid teams or deeper officer oversight.
  After: The core loot system is free. Upgrade when you need multiple raid teams, reserve runs, or the officer activity feed.
- Before: Curious how real guilds use it? Across our data,{' '} <a href="/research/wow-classic-loot-systems-2026" className="text-white underline hover:text-[#9940ec] transition-colors" > the median loot list runs 18 items long </a> .
  After: Across our data, <a href="/research/wow-classic-loot-systems-2026" className="text-white underline hover:text-[#9940ec] transition-colors">the median loot list runs 18 items long</a>.
- Before: For guilds running multiple teams or needing deeper officer visibility.
  After: For guilds running multiple teams, or officers who want to see every change.

### `app/layout.tsx`

- Before: "LootList+ is a transparent loot-management system for World of Warcraft guilds. Raiders submit ranked loot lists, officers track attendance, and Loot Scores show who has priority for each item and why. Core features are free; Premium adds multi-team support, an officer activity feed, and reserve runs for $4.99 per month or $39 per year per guild."
  After: "LootList+ is loot management for World of Warcraft guilds. Raiders submit ranked loot lists, officers track attendance, and Loot Scores show who has priority for each item and why. Core features are free; Premium adds multi-team support, an officer activity feed, and reserve runs for $4.99 per month or $39 per year per guild."
- Before: "LootList+ combines ranked loot lists, attendance, and transparent item-priority scores for World of Warcraft guilds."
  After: "LootList+ turns ranked loot lists and attendance into a Loot Score, so World of Warcraft guilds can see who has priority for each item and why."
- Before: "LootList+ combines ranked loot lists, attendance, and transparent item-priority scores for World of Warcraft guilds."
  After: "LootList+ turns ranked loot lists and attendance into a Loot Score, so World of Warcraft guilds can see who has priority for each item and why."

### `lib/help-content.ts`

- Before: description: 'Learn the basics of LootList+ and set up your account',
  After: description: 'Join a guild, create a character and set up your account',
- Before: description: 'An introduction to LootList+ and its features',
  After: description: 'What LootList+ does and how a raid week works',
- Before: LootList+ is a loot priority system for World of Warcraft guilds. It speeds up raid loot distribution, sets clear expectations and removes drama.
  After: LootList+ is a loot priority system for World of Warcraft guilds. Raiders rank the items they want, and when one drops, everyone can see who is next in line and why.
- Before: - **Attendance tracking** - Attendance factors into your Loot Score automatically
  After: - **Attendance tracking** - Attendance counts toward your Loot Score automatically
- Before: - **Loot Score** - A transparent formula combining ranking, attendance and role modifiers
  After: - **Loot Score** - Adds up your ranking, attendance and role modifiers
- Before: - **Master Sheet** - Officers see everyone's priorities at a glance during raids
  After: - **Master Sheet** - Officers see everyone's priorities during raids
- Before: The **Overview** page is your home base. It shows:
  After: The **Overview** page shows:
- Before: Ready to get started? Check out the guides below.
  After: (removed)
- Before: description: 'How to join an existing guild using an invite code or Discord',
  After: description: 'Join an existing guild with an invite code or through Discord',
- Before: description: 'How to add your WoW characters to LootList+',
  After: description: 'Add your WoW characters to LootList+',
- Before: Characters are how you submit Loot Lists and track your priority.
  After: You submit Loot Lists and build priority on a character, so you need at least one.
- Before: Your **main** character is your primary raider. It's prioritized in the character selector and used for guild-wide views. You can change which character is your main anytime from the manage characters page.
  After: Your **main** character is the one you raid on most. It comes first in the character selector and is used for guild-wide views. You can change which character is your main anytime from the manage characters page.
- Before: description: 'Customize your account settings and appearance',
  After: description: 'Change your account settings, theme and accent color',
- Before: LootList+ is built around characters, so mains and alts each keep their own Loot Lists, attendance and Loot Score.
  After: Each character keeps its own Loot Lists, attendance and Loot Score, mains and alts alike.
- Before: Use the character switcher in the top bar to move between your characters. Everything on screen — Loot List, Overview, scores — follows the character you have selected.
  After: Use the character switcher in the top bar to move between your characters. Your Loot List, Overview and scores all change to the character you have selected.
- Before: A single character can belong to more than one guild. Each guild has its own loot rules, scoring and Master Sheet, so your Loot Score in one guild is independent of another. Use the guild switcher to change which guild you're viewing.
  After: A single character can belong to more than one guild. Each guild has its own loot rules, scoring and Master Sheet, so your Loot Score in one guild doesn't affect another. Use the guild switcher to change which guild you're viewing.
- Before: Battle.net is optional — you can always create characters manually. Linking it just saves typing.
  After: Battle.net is optional. You can always create characters by hand.
- Before: description: 'Submit and manage your item priorities',
  After: description: 'Rank the items you want and send them for review',
- Before: Your Loot Score determines where you stand in line for each item. It's fully transparent so there are no surprises.
  After: Your Loot Score decides where you stand in line for each item. You can open it on any item to see how it was added up.
- Before: BLP is **per item**, not a global modifier. Each item you've been passed over for gets its own bonus. When loot is awarded through raid tracking and you don't win, your BLP for that specific item increases by the guild's configured increment. When you receive the item, your BLP for it resets to zero.
  After: BLP is tracked **per item**. Each item you've been passed over for gets its own bonus. When loot is awarded through raid tracking and you don't win, your BLP for that specific item increases by the guild's configured increment. When you receive the item, your BLP for it resets to zero.
- Before: - **Rank items thoughtfully.** High ranks on fewer items beats spreading thin.
  After: - **Put your high ranks on the items you want most.** A few high ranks beat spreading thin.
- Before: - **Be patient.** Priority naturally improves as others receive items and your Bad Luck Protection builds up.
  After: - **Wait it out.** Your priority goes up as others receive their items and your Bad Luck Protection builds up.
- Before: Every item on your Loot List has a **classification** set by your officers. It controls how much it "costs" to rank the item and whether you can pair it with another.
  After: Every item on your Loot List has a **classification** set by your officers. It controls how many points it costs to rank the item and whether you can pair it with another.
- Before: - **Reserved** — high-demand items. Costs **1 allocation point**, and it must sit **alone at its rank** (no companion item in the second slot).
  After: - **Reserved**: high-demand items. Costs **1 allocation point**, and it must sit **alone at its rank** (no companion item in the second slot).
- Before: - **Limited** — also costs **1 allocation point**, but it *can* share a rank with another item.
  After: - **Limited**: also costs **1 allocation point**, but it *can* share a rank with another item.
- Before: - **Unlimited** — costs **0 points**. Rank as many as you like; there's no allocation cost.
  After: - **Unlimited**: costs **0 points**. Rank as many as you like.
- Before: Each bracket gives you a limited pool of allocation points (default **3** per bracket, configurable by your guild). Reserved and Limited items draw from that pool; Unlimited items don't. This forces you to choose which high-demand items matter most at your top ranks.
  After: Each bracket gives you a limited pool of allocation points (default **3** per bracket, configurable by your guild). Reserved and Limited items draw from that pool; Unlimited items don't. You have to choose which high-demand items go in your top ranks.
- Before: Classifications keep everyone from stacking every big-ticket item at the top. Spend your points where you most want priority, and fill the rest with Unlimited items.
  After: Without classifications, everyone would stack every big-ticket item at the top. Spend your points where you most want priority, and fill the rest with Unlimited items.
- Before: After you submit a Loot List it moves through a review workflow. Here's what each status means:
  After: After you submit a Loot List, an officer reviews it. These are the statuses you can see:
- Before: - **Draft** — you're still editing. Nothing is submitted yet.
  After: - **Draft**: you're still editing. Nothing is submitted yet.
- Before: - **Pending review** — submitted and waiting for an officer to look at it.
  After: - **Pending review**: submitted and waiting for an officer to look at it.
- Before: - **Approved** — an officer accepted it. It now counts on the Master Sheet.
  After: - **Approved**: an officer accepted it. It now counts on the Master Sheet.
- Before: - **Revision requested** — an officer wants changes. Open the list to read their notes, edit, and resubmit.
  After: - **Revision requested**: an officer wants changes. Open the list to read their notes, edit, and resubmit.
- Before: - **Rejected** — the list wasn't accepted. Check the review notes for why.
  After: - **Rejected**: the list wasn't accepted. Check the review notes for why.
- Before: description: 'Quickly build your Loot List from a BiS import',
  After: description: 'Build your Loot List from a BiS import',
- Before: Imported items land on your list so you can drag them into the ranks and brackets you want. Importing doesn't submit anything — you still arrange your priorities and submit for review when you're ready.
  After: Imported items land on your list so you can drag them into the ranks and brackets you want. Importing doesn't submit anything. Arrange your priorities, then submit for review when you're ready.
- Before: Remember allocation points still apply: Reserved and Limited items cost points in each bracket, so a raw BiS import may need trimming at the top ranks.
  After: Allocation points still apply. Reserved and Limited items cost points in each bracket, so you may need to trim a raw BiS import at the top ranks.
- Before: description: 'Initial configuration for new guilds',
  After: description: 'What to set up first in a new guild',
- Before: When you create a guild, you'll see a **Setup Guide** on your Overview page. It tracks your progress through 5 steps and links directly to each action. The guide auto-hides once everything is done.
  After: When you create a guild, you'll see a **Setup Guide** on your Overview page. It tracks 5 steps and links to each one. It hides itself once everything is done.
- Before: 2. Review each submission for reasonable rankings
  After: 2. Review each submission and check the rankings make sense
- Before: Control who's in your guild and what they can do.
  After: Change roles, set trials, and add or remove people.
- Before: Custom roles can be created with positions between Officer and Member for more granular permissions.
  After: You can create custom roles that sit between Officer and Member, each with its own permissions.
- Before: description: 'How to review and approve Loot Lists from your raiders',
  After: description: 'Check and approve Loot Lists from your raiders',
- Before: Officers review Loot Lists before they become active on the Master Sheet.
  After: A Loot List doesn't count on the Master Sheet until an officer approves it.
- Before: ## Best practices
  After: ## Tips
- Before: - Review submissions promptly so raiders can see their priority
  After: - Review submissions soon after they come in, so raiders can see their priority
- Before: - Be consistent with feedback across all members
  After: - Give everyone the same kind of feedback
- Before: - Communicate ranking guidelines before the submission deadline
  After: - Tell raiders your ranking guidelines before the submission deadline
- Before: description: 'Configure items, classifications and spec assignments',
  After: description: 'Set classifications, specs and priorities for each item',
- Before: The Loot Management page lets officers configure which items are available and how they're classified.
  After: On the Loot Management page, officers choose which items are available and how they're classified.
- Before: Every item has a classification that affects how it can be ranked:
  After: An item's classification decides how raiders can rank it:
- Before: Spec assignments help raiders know which items are relevant to them.
  After: Raiders see which items are meant for their spec.
- Before: description: 'Split a guild into multiple teams with their own lists and scoring',
  After: description: 'Split a guild into teams with their own lists and scoring',
- Before: Raid teams let a single guild run more than one roster — for example a Tuesday team and a Thursday team, or a main team and an alt team — each with its own Loot Lists, attendance and Loot Score.
  After: Raid teams let a single guild run more than one roster, for example a Tuesday team and a Thursday team, or a main team and an alt team. Each has its own Loot Lists, attendance and Loot Score.
- Before: description: 'Grant granular officer permissions with custom roles',
  After: description: 'Give members only the officer permissions they need',
- Before: Beyond Guild Master and Officer, you can create **custom roles** with exactly the permissions you want, so trusted members can help without full officer access.
  After: Beyond Guild Master and Officer, you can create **custom roles** with the permissions you pick, so trusted members can help without full officer access.
- Before: ## Granular permissions
  After: ## Permissions
- Before: - **Manage submissions** — review and approve Loot Lists
  After: - **Manage submissions**: review and approve Loot Lists
- Before: - **Manage loot** — award loot, edit history, set item classifications
  After: - **Manage loot**: award loot, edit history, set item classifications
- Before: - **Manage attendance** — record attendance, create raid events
  After: - **Manage attendance**: record attendance, create raid events
- Before: - **Manage members** — change roles, set trial status, remove members
  After: - **Manage members**: change roles, set trial status, remove members
- Before: - **Manage settings** — edit guild rules and loot config
  After: - **Manage settings**: edit guild rules and loot config
- Before: - **Manage roster** — create raid teams and assign members
  After: - **Manage roster**: create raid teams and assign members
- Before: - **Manage reserves** — create and manage reserve runs
  After: - **Manage reserves**: create and manage reserve runs
- Before: There are two ways for players to join your guild on LootList+.
  After: Players can join your guild on LootList+ in two ways.
- Before: If your Discord server is linked, members of that server can discover and join your guild automatically — no code needed. This is the easiest path for guilds that already live in Discord.
  After: If your Discord server is linked, members of that server can find and join your guild without a code.
- Before: Use invite codes when you want tight control over who joins, and Discord auto-join when you want your whole server to onboard quickly.
  After: Use invite codes when you want to control who joins, and Discord auto-join when you want your whole server in.
- Before: Reserve runs let raiders soft-reserve items for a specific raid, separate from their standing Loot List — handy for pug nights or one-off runs.
  After: Reserve runs let raiders soft-reserve items for a specific raid, separate from their standing Loot List. Use one for a pug night or a one-off run.
- Before: Each run has a share link (token). Send it to your raiders — including people who aren't full guild members — and they can submit their reserves through it without needing full access.
  After: Each run has a share link (token). Send it to your raiders, including people who aren't full guild members, and they can submit their reserves without full access.
- Before: - \`/score <character>\` — show a raider's Loot Score breakdown
  After: - \`/score <character>\`: show a raider's Loot Score breakdown
- Before: - \`/priority <item>\` — show who ranks an item highest
  After: - \`/priority <item>\`: show who ranks an item highest
- Before: - \`/help <question>\` — ask the help bot a question
  After: - \`/help <question>\`: ask the help bot a question
- Before: Officers can react to any message with 🐛 (bug) or 💡 (feature) to file it to the LootList+ tracker, and the bot replies with a link and follows up when it's resolved.
  After: Officers can react to any message with 🐛 (bug) or 💡 (feature) to file it to the LootList+ tracker. The bot replies with a link and follows up when it's resolved.
- Before: Use **Transfer ownership** to make another officer the Guild Master — for example when a guild leader steps down. The new owner gains full permissions; you become a regular officer.
  After: Use **Transfer ownership** to make another officer the Guild Master, for example when a guild leader steps down. The new owner gets full permissions and you become a regular officer.
- Before: description: 'How attendance affects your Loot Score',
  After: description: 'How attendance counts toward your Loot Score',
- Before: Attendance rewards players who consistently show up to raids.
  After: The more raids you attend, the more attendance points you get toward your Loot Score.
- Before: Your guild tracks raid attendance over a **rolling window** (e.g., last 4 weeks). Your attendance score factors directly into your Loot Score.
  After: Your guild tracks raid attendance over a **rolling window** (e.g., last 4 weeks). Only raids inside that window count.
- Before: The Raid Tracking page is where officers log raids, record attendance and track loot distribution.
  After: Officers use the Raid Tracking page to log raids, record attendance and record who won what.
- Before: description: 'View all loot priorities during raids',
  After: description: 'See who has priority on every item during a raid',
- Before: The Master Sheet compiles all approved Loot Lists into a single view. It's the primary tool for loot distribution during raids.
  After: The Master Sheet puts every approved Loot List in one view. Officers use it during raids to see who is next for each item.
- Before: Switch to **Raid Mode** using the view toggle at the top (Rankings / Summary / Raid mode). Designed for use during raids when 25 people are waiting:
  After: Switch to **Raid Mode** using the view toggle at the top (Rankings / Summary / Raid mode). It's for the middle of a raid, when 25 people are waiting:
- Before: - Minimal chrome, fast scan
  After: (removed)
- Before: Your attendance score is based on a **rolling window** — a recent stretch of raids (for example the last 4 weeks) rather than your entire history. This keeps scores reflecting who's showing up *now*.
  After: Your attendance score is based on a **rolling window**, a recent stretch of raids (for example the last 4 weeks). Raids older than that don't count, so scores show who is turning up *now*.
- Before: If you join partway through, your window starts counting from the raids that fall inside it — you're not penalized for raids that happened before you joined.
  After: If you join partway through, your window starts counting from the raids that fall inside it. You're not penalized for raids that happened before you joined.
- Before: Some scoring modes (fair and minimum-gate) support **reset weeks**, which restart attendance accumulation at a chosen point — useful at the start of a new tier or season so everyone begins fresh.
  After: Some scoring modes (fair and minimum-gate) support **reset weeks**, which restart attendance at a date you pick. You can use one at the start of a new tier or season so everyone begins fresh.
- Before: An **excused absence** set by an officer is excluded from your score entirely, so it doesn't drag down your attendance percentage.
  After: An **excused absence** set by an officer is left out of your score entirely, so it doesn't lower your attendance percentage.
- Before: description: 'Present, absent, bench, standby and excused explained',
  After: description: 'What present, absent, bench, standby and excused mean',
- Before: - **Present / Attended** — you were there. Full attendance credit.
  After: - **Present / Attended**: you were there. Full attendance credit.
- Before: - **Absent** — you missed it. Counts against your attendance percentage.
  After: - **Absent**: you missed it. Counts against your attendance percentage.
- Before: - **Bench / Standby** — you were available but not in the active roster. Whether bench counts toward your score (and Bad Luck Protection) is a guild setting.
  After: - **Bench / Standby**: you were available but not in the active roster. Whether bench counts toward your score (and Bad Luck Protection) is a guild setting.
- Before: - **Excused** — an officer excused you. Excluded from scoring entirely.
  After: - **Excused**: an officer excused you. Excluded from scoring entirely.
- Before: If a status looks wrong, ask an officer — they can adjust it, and Loot Scores recalculate automatically.
  After: If a status looks wrong, ask an officer. They can change it, and Loot Scores recalculate automatically.
- Before: Instead of marking everyone by hand, officers can import attendance straight from a WarcraftLogs (WCL) report.
  After: Officers can import attendance from a WarcraftLogs (WCL) report instead of marking everyone by hand.
- Before: description: 'What happens when two players have the same Loot Score',
  After: description: 'What happens when two raiders have the same Loot Score',
- Before: Getting an item earlier in the night doesn't automatically disqualify you from winning another piece. Recent loot is context, not a hard "one item per night" rule. If your Loot Score is higher (or you win the tiebreak roll), the item is yours.
  After: Getting an item earlier in the night doesn't automatically disqualify you from winning another piece. There is no hard "one item per night" rule. If your Loot Score is higher (or you win the tiebreak roll), the item is yours.
- Before: Your Loot List should reflect what you actually want. Here are common questions about how to approach it.
  After: Rank the items you actually want. These are the questions raiders ask most.
- Before: Yes, if they're a big upgrade. Don't avoid ranking a strong item high because you're worried it'll "cost" you your BiS later. The system rewards honest rankings.
  After: Yes, if they're a big upgrade. Don't avoid ranking a strong item high because you're worried it'll "cost" you your BiS later.
- Before: If an item is a major upgrade for you now, rank it where it deserves to be. Your priority on other items isn't affected by winning something else (unless your guild uses Bad Luck Bonus, which resets on loot).
  After: If an item is a major upgrade for you now, rank it high. Your priority on other items isn't affected by winning something else (unless your guild uses Bad Luck Bonus, which resets on loot).
- Before: That's fine. You don't need to fill every slot. A focused list with 10-15 high-priority items beats padding your list with things you don't care about.
  After: That's fine. You don't need to fill every slot. A list with 10-15 items you really want beats one padded with things you don't care about.
- Before: No. Each item can only appear once on your list. If you want a specific piece badly, rank it high and let the Loot Score do the work.
  After: No. Each item can only appear once on your list. If you want a specific piece badly, rank it high.
- Before: Both are valid strategies:
  After: Both work:
- Before: Most raiders do best with a mix: stack your top bracket with the pieces you need most, then fill in solid upgrades in the middle ranks.
  After: Most raiders do best with a mix: put the pieces you need most in your top bracket, then fill in solid upgrades in the middle ranks.
- Before: Tier tokens (like Conqueror, Protector, Vanquisher) follow the same ranking system as other items, with a few notes.
  After: Tier tokens (like Conqueror, Protector, Vanquisher) are ranked the same way as other items, with a few notes.
- Before: description: 'Understanding when and why LC overrides happen',
  After: description: 'When officers override the Loot Score',
- Before: The short answer: rarely. LootList+ is designed to resolve almost everything through Loot Score alone. Loot Council exists as a final check, not a regular part of distribution.
  After: Rarely. The Loot Score settles almost every drop, and officers step in only when following it would hurt the raid.
- Before: Ties are handled by /roll. Loot Council is a separate tool that lets officers redirect loot when the numbers alone would hurt the raid. Think of it as a safety net for situations like:
  After: Ties are handled by /roll. Loot Council is separate. It lets officers redirect loot when the numbers alone would hurt the raid, in situations like:
- Before: - **Progression-sensitive bottlenecks** - Gearing a specific role would meaningfully help the raid clear content
  After: - **Progression bottlenecks** - Gearing a specific role would help the raid clear content
- Before: ## The system is list-first
  After: (removed)
- Before: The vast majority of loot decisions are settled by Loot Score alone. LC intervention is the exception, not the rule. Officers aren't sitting in judgment on every drop. They're watching for the rare case where following the numbers blindly would hurt the guild.
  After: (removed)
- Before: ## Transparency
  After: ## Check the numbers yourself
- Before: All Loot Scores are visible on the Master Sheet. Every player can see exactly where they stand for every item. If you disagree with a decision, the numbers are right there.
  After: All Loot Scores are visible on the Master Sheet, so you can see where you stand for every item. If you disagree with a decision, start there.
- Before: If an item isn't showing up in your loot list item picker, here are the common reasons.
  After: If an item isn't showing up in your loot list item picker, check these first.
- Before: Bad Luck Protection (BLP) is an optional per-item bonus that rewards raiders who consistently lose out on items they want.
  After: Bad Luck Protection (BLP) is an optional per-item bonus for raiders who keep losing out on an item they want.
- Before: BLP is tracked **per item**, not globally. Each item you've been passed over for gets its own bonus that grows over time.
  After: BLP is tracked **per item**. Each item you've been passed over for gets its own bonus that grows over time.
- Before: If your guild accrued BLP during testing, officers can zero it with **Hard reset** in the bad luck prevention settings. It sets an anchor date — raids before it stop counting toward BLP, so everyone restarts at zero.
  After: If your guild accrued BLP during testing, officers can zero it with **Hard reset** in the bad luck prevention settings. It sets an anchor date. Raids before that date stop counting toward BLP, so everyone restarts at zero.
- Before: LootList+ produces a Gargul-compatible export so your priorities show up in-game.
  After: LootList+ exports your guild's priorities in a format Gargul reads, so they show up in-game.
- Before: - Make sure you **re-exported** after they joined — an old export won't have them
  After: - Make sure you **re-exported** after they joined. An old export won't have them
- Before: If they're in the guild and still absent from a fresh export, file it with 🐛 in Discord so an officer can take a look.
  After: If they're in the guild and still missing from a fresh export, file it with 🐛 in Discord so an officer can take a look.
- Before: LootList+ has an in-game **addon** that surfaces loot suggestions during raids, and a desktop **companion app** that keeps it in sync with the website.
  After: LootList+ has an in-game **addon** that shows loot suggestions during raids, and a desktop **companion app** that keeps it in sync with the website.
- Before: - **Addon** (in-game) — shows master-loot suggestions based on your guild's live rankings, so officers can award quickly. It records the awards and who attended.
  After: - **Addon** (in-game): shows master-loot suggestions based on your guild's live rankings, so officers can award quickly. It records the awards and who attended.
- Before: - **Companion app** (desktop) — syncs data between the website and the addon's saved variables, and can auto-detect your WoW install. It sends the addon's awards and attendance to **Raid Tracking**.
  After: - **Companion app** (desktop): syncs data between the website and the addon's saved variables, and can auto-detect your WoW install. It sends the addon's awards and attendance to **Raid Tracking**.
- Before: The addon shows your latest synced data. The companion app automates keeping that data fresh; without it you'd rely on manual export/import. For most officers running loot in real time, the companion makes life easier.
  After: The addon shows your latest synced data. The companion app keeps that data fresh for you. Without it, you export and import by hand, so most officers who award loot during the raid will want it.
- Before: If the addon says it's out of sync, run the companion app (or re-import your export) to refresh, and make sure you're on the current addon version — update it if a newer one is available.
  After: If the addon says it's out of sync, run the companion app (or re-import your export) to refresh. Make sure you're on the current addon version too.
- Before: 'Points earned from attending raids within the rolling window. Contributes directly to your Loot Score.',
  After: 'Points earned from attending raids within the rolling window. Added directly to your Loot Score.',
- Before: 'Milestone thresholds (High, Mid, Low) that unlock bonus attendance points. Configured by officers.',
  After: 'Attendance milestones (High, Mid, Low) that unlock bonus points. Set by officers.',
- Before: 'The compiled view of all approved Loot Lists. Shows who has priority on each item during raids.',
  After: 'Every approved Loot List in one view. Shows who has priority on each item during raids.',
- Before: 'Position of an item on your Loot List (50 = highest, 1 = lowest). The single biggest factor in your Loot Score.',
  After: 'Position of an item on your Loot List (50 = highest, 1 = lowest). The biggest factor in your Loot Score.',
- Before: 'Attendance status set by officers. Excluded from your score entirely, so it doesn\'t count against your attendance percentage.',
  After: 'Attendance status set by officers. Left out of your score entirely, so it doesn\'t count against your attendance percentage.',
- Before: 'Compact Master Sheet view for officers during raids. Searchable item list with top 3 candidates per item. Click to expand full comparison.',
  After: 'Compact Master Sheet view for officers during raids. Search for an item and see its top 3 candidates. Click to expand the full comparison.',
- Before: 'Progress tracker shown to officers on the Overview page for new guilds. Tracks 5 setup steps and auto-completes as you configure.',
  After: 'Checklist shown to officers on the Overview page for new guilds. Tracks 5 setup steps and ticks them off as you go.',

### `lib/updates-data.ts`

- Before: 'The beta tag is gone. LootList+ has been running real raids for months, and now it says so.'
  After: 'The beta tag is gone. LootList+ has been running real raids for months.'
- Before: 'A rare bug could create two copies of the same raid day, so skipping one left the other showing as active. Existing duplicates are merged, new ones are impossible, and the skip button now reports a failure instead of pretending it worked.'
  After: 'A rare bug could create two copies of the same raid day, so skipping one left the other showing as active. Existing duplicates are merged, new ones can\'t be created, and the skip button now tells you when it fails.'
- Before: 'Clear the BLP your raiders banked while testing the loot system. A hard reset sets an anchor date, so raids before it stop counting and everyone starts from zero. It is non-destructive and reversible: your loot and attendance history stay intact, and clearing the anchor brings the old values back. Officers set it under bad luck prevention in loot settings.'
  After: 'Clear the BLP your raiders banked while testing the loot system. A hard reset sets an anchor date, so raids before it stop counting and everyone starts from zero. Your loot and attendance history stay intact, and clearing the anchor brings the old values back. Officers set it under bad luck prevention in loot settings.'
- Before: 'Rearrange ranked items by dragging them. No more deleting and re-adding to fix a slot.'
  After: 'Rearrange ranked items by dragging them. You no longer have to delete and re-add an item to fix a slot.'
- Before: 'Server-rendered page headers, code-split modals and tabs, cached layout prefetch, and PostHog deferred so it no longer blocks LCP. Noticeably faster overview, loot list, master sheet, loot management, attendance, profile, and submissions pages.'
  After: 'The overview, loot list, master sheet, loot management, attendance, profile and submissions pages all load noticeably faster.'
- Before: 'Raid tracking polish'
  After: 'Raid tracking week headers'
- Before: 'Week headers show a date range plus a "This week"/"Last week" tag and an inline raid/attended/loot summary, top 2 weeks auto-expand, and per-raid actions tuck into an overflow menu. Plus a spinner on the Import button while it prepares.'
  After: 'Week headers show a date range, a "This week" or "Last week" tag, and a raid, attendance and loot summary. The top 2 weeks open by default, and actions for each raid moved into a menu. The Import button shows a spinner while it prepares.'
- Before: 'Hover any cell and press 1-5 to cycle status. Two-handed officer workflow.'
  After: 'Hover any cell and press 1-5 to set the status.'
- Before: 'Alts now render as their own rows instead of being tucked under a main. Toolbar pins to the top and alts collapse by default.'
  After: 'Alts now have their own rows instead of being tucked under a main. The toolbar stays at the top and alts are collapsed by default.'
- Before: 'Pagination past 1000 rows everywhere'
  After: 'Complete data for large guilds'
- Before: 'Attendance, master sheet, overview, dashboard, loot management, and admin analytics now paginate past the Supabase 1000-row default. Large guilds finally see complete data.'
  After: 'Attendance, master sheet, overview, dashboard and loot management stopped reading after 1000 rows, so large guilds were missing data. They now load everything.'
- Before: 'Item search dropdowns near the bottom of the page now flip upward and clamp to the viewport instead of getting cut off.'
  After: 'Item search dropdowns near the bottom of the page now open upward instead of getting cut off.'
- Before: 'The guild Discord link now reflects connection state accurately and offers a reconnect path when the OAuth round-trip drops.'
  After: 'The guild Discord link now shows whether it is connected, and lets you reconnect if the sign-in drops partway through.'
- Before: '"How to Recruit for Your WoW Guild" is live on the blog with full SEO and sitemap coverage.'
  After: '"How to Recruit for Your WoW Guild" is live on the blog.'
- Before: 'Discord submission notifications now use rich embeds colored by the submitter\'s class, both for the submitter\'s receipt and the officer alert. Spot who submitted what at a glance.'
  After: 'Discord submission notifications are now colored by the submitter\'s class, for both the raider\'s receipt and the officer alert.'
- Before: 'Each loot award now writes a structured decision receipt to the audit log so you can review exactly what was awarded.'
  After: 'Each loot award is now recorded in the audit log with the details behind the decision, so you can review exactly what was awarded.'
- Before: 'Tables no longer shuffle rows when you change pages. Every paginated query now uses a deterministic sort.'
  After: 'Tables no longer shuffle rows when you change pages.'
- Before: 'Phase deadlines, raid tier toggles, and loot rules now save automatically as you change them. Save status moved into the modal header so you always know your changes persisted.'
  After: 'Phase deadlines, raid tier toggles, and loot rules now save as you change them. The save status moved into the modal header.'
- Before: 'The audit log is now an activity feed with clearer event grouping and faster scanning.'
  After: 'The audit log is now an activity feed, with related events grouped together.'
- Before: 'Onboarding flow polish'
  After: 'Onboarding updates'
- Before: 'Welcome screen redesigned to reduce drop-off between signup and guild creation. Setup guide steps are clearer, and the first-character modal handles dismissal correctly.'
  After: 'The welcome screen is redesigned, the setup guide steps are clearer, and closing the first-character window now works correctly.'
- Before: 'Replaced the logo spinner with skeleton loaders tailored to each page. Routes now show structure instantly while data fetches in the background.'
  After: 'Pages now show their layout while data loads, instead of a logo spinner.'
- Before: 'Granular submission permissions'
  After: 'Separate submission permission'
- Before: 'Give feedback moved from a floating button to the sidebar nav. A subtle fade gradient at the bottom hints at scrollable content.'
  After: 'Give feedback moved from a floating button to the sidebar. The sidebar also fades at the bottom when there is more to scroll to.'
- Before: 'Eliminated redundant auth network calls and added optimistic updates for team and role changes.'
  After: 'Pages make fewer sign-in checks, and team and role changes show up right away.'
- Before: 'Trial penalties were silently dropped due to an RLS issue, so trial members showed inflated scores. Now applied correctly across all views.'
  After: 'Trial penalties were being left out because of a permissions bug, so trial members showed inflated scores. They are now applied everywhere.'
- Before: 'Loot submissions occasionally showed 0 items due to a 1000-row default limit from Supabase. Counts now load reliably regardless of submission size.'
  After: 'Loot submissions occasionally showed 0 items in large guilds. Counts now load correctly whatever the size.'
- Before: 'Renaming a custom role now propagates everywhere it appears, and a missing default role no longer locks members out.'
  After: 'Renaming a custom role now updates it everywhere it appears, and a missing default role no longer locks members out.'
- Before: 'Modal layout polish'
  After: 'Modal layout fixes'
- Before: 'Modal backdrops cover the full viewport even when content scrolls, and the submission detail modal now has a properly sticky table header.'
  After: 'Modal backdrops cover the whole screen even when content scrolls, and the table header in the submission detail modal stays in place.'
- Before: 'Granular officer permissions'
  After: 'Permissions per officer'
- Before: 'The reserve join page now polls for new submissions every 15 seconds, so you see updates without manually refreshing.'
  After: 'The reserve join page now checks for new submissions every 15 seconds, so you see updates without refreshing.'
- Before: 'UI polish pass'
  After: 'Small visual fixes'
- Before: 'Smoother modal animations, balanced text wrapping on headings, tabular number alignment on scores, and subtle icon outlines across the app.'
  After: 'Smoother modal animations, headings that wrap evenly, and score digits that line up in columns.'
- Before: 'Server-side data prefetching, code-split settings pages, parallelized dashboard queries, and collapsed API waterfalls on loot list and loot settings pages.'
  After: 'Pages across the app load faster, especially the loot list, loot settings and dashboard.'
- Before: 'Smaller landing page'
  After: 'Faster landing page'
- Before: 'Converted landing images from PNG to WebP (21MB down to 3.7MB), optimized fonts, and improved caching for faster first load.'
  After: 'Landing page images went from 21MB to 3.7MB, so the first load is much quicker.'
- Before: 'Creating a reserve run now uses a step-by-step wizard with smart defaults instead of a single long form.'
  After: 'Creating a reserve run is now a step-by-step wizard with defaults filled in, instead of a single long form.'
- Before: 'Fixed an issue where stale auth cookies could cause a login redirect loop. Sessions now clean up correctly across devices.'
  After: 'Old sign-in cookies could cause a login redirect loop. Sessions now clean up correctly across devices.'
- Before: 'Fixed reserve submissions failing for some users due to a database index conflict.'
  After: 'Reserve submissions were failing for some users. They now save.'
- Before: 'When a run locks, the public page pivots to a reserve board grouped by item and sorted by most contested, with awards rendered inline. A "By player" toggle keeps the old view, and your own submission is highlighted in both.'
  After: 'When a run locks, the public page switches to a reserve board grouped by item, most contested first, with awards shown in place. A "By player" toggle keeps the old view, and your own submission is highlighted in both.'
- Before: 'The overview now leads with the info a raider actually cares about: their next-in-line item, current Loot Score, and upcoming raid night, with a tighter meta line.'
  After: 'The overview now leads with your next-in-line item, current Loot Score, and upcoming raid night.'
- Before: 'Guild item priorities are treated as direct point bonuses on Loot Score instead of a separate tiebreaker, so officers can see the weight they\'re applying in real numbers.'
  After: 'Guild item priorities now add points straight to the Loot Score instead of acting as a separate tiebreaker, so officers can see how much weight they are applying.'
- Before: 'Landing page LCP is down significantly on mobile. Static rewrite via middleware, WebP poster, lazy-loaded below-fold sections, and CSS animations in place of framer-motion on the hero.'
  After: 'The landing page loads much faster on phones.'
- Before: 'Next.js 16 and security hardening'
  After: 'Security updates'
- Before: 'Upgraded to Next.js 16.1.7, closed 12 CodeQL alerts, added a responsible disclosure policy, and fixed all dependency vulnerabilities.'
  After: 'We updated the framework LootList+ runs on, closed 12 code-scanning alerts, fixed every known dependency vulnerability, and added a responsible disclosure policy.'
- Before: 'Capped attendance at 100% so fill-ins can\'t push a player over the denominator, fixed timezone drift on raid event dates, and corrected the tracked raids count so it matches the overview.'
  After: 'Attendance is capped at 100% so fill-ins can\'t go over it, raid event dates no longer drift between timezones, and the tracked raids count matches the overview.'
- Before: 'Landing page polish'
  After: 'Landing page items'
- Before: 'A guide to what Classic guilds are running instead of DKP in 2026, and why priority lists are winning.'
  After: 'What Classic guilds are running instead of DKP in 2026, and why more of them are moving to priority lists.'
- Before: 'Newly awarded items in loot history now briefly glow when they first appear, so you can spot fresh awards at a glance.'
  After: 'Newly awarded items in loot history now glow briefly when they first appear.'
- Before: 'The overview subtitle now shows contextual info like upcoming raid nights, Loot List deadlines, pending reviews, or your #1 priority item.'
  After: 'The overview subtitle now shows upcoming raid nights, Loot List deadlines, pending reviews, or your #1 priority item.'
- Before: 'Empty states and success notifications across the app now use clearer, more helpful copy that guides you to the next action.'
  After: 'Empty states and success notifications across the app now tell you what to do next.'
- Before: 'Completely redesigned landing page with new layout, animations, and interactive feature previews.'
  After: 'The landing page has a new layout, animations, and feature previews you can click through.'
- Before: 'Replaced the fullscreen loading spinner with a skeleton app shell that renders instantly while data loads in the background.'
  After: 'The app layout now appears right away while your data loads, instead of a fullscreen spinner.'
- Before: 'We hid a few things around the app for you to find. Keep your eyes open.'
  After: 'We hid a few things around the app for you to find.'
- Before: 'Switching characters now triggers a full page remount so all data refreshes correctly, matching guild switch behavior.'
  After: 'Switching characters now reloads all the data on the page, the same way switching guilds does.'
- Before: 'The "Recent awards" section in the item comparison modal was showing random recent loot instead of awards for the specific item. Now correctly filtered.'
  After: 'The "Recent awards" section in the item comparison modal was showing random recent loot. It now shows awards for the item you opened.'
- Before: 'Clicking between pages after a site update no longer shows stale or broken content. The app now detects new deployments and refreshes automatically.'
  After: 'Clicking between pages after a site update no longer shows old or broken content. The app spots the new version and refreshes itself.'
- Before: 'BLP was only updating from one of seven loot award paths. Now handled server-side so every loot award correctly increments BLP for non-winners and resets for winners.'
  After: 'BLP was only updating from one of the seven ways to award loot. Now every loot award raises BLP for non-winners and resets it for the winner.'
- Before: 'BLP is no longer shown as a confusing global modifier in the score breakdown. It now appears per item in your "Next in line" section where it makes sense.'
  After: 'BLP no longer appears as one number in the score breakdown, because it is tracked per item. It now shows on each item in your "Next in line" section.'
- Before: 'Officers can now check a raider\'s data integrity via /api/admin/diagnose. Returns character info, submission status, attendance records, and computed score to help troubleshoot issues.'
  After: 'Officers can now check a raider\'s data to troubleshoot a score: character info, submission status, attendance records, and the computed score.'
- Before: 'Personal attendance score could show 0 even when the guild table showed the correct value. Now uses the same computation path as the guild table.'
  After: 'Your own attendance score could show 0 even when the guild table showed the correct value. Both now use the same calculation.'
- Before: 'Officers can now mark raiders as excused for a raid. Excused raids are excluded from your attendance score denominator, so they won\'t hurt your Loot Score.'
  After: 'Officers can now mark raiders as excused for a raid. That raid is left out of their attendance, so it won\'t hurt their Loot Score.'
- Before: 'Raiders who haven\'t ranked any items yet see a helpful banner explaining how to get started with their loot list.'
  After: 'Raiders who haven\'t ranked any items yet see a banner explaining how to start their loot list.'
- Before: 'Reduced Largest Contentful Paint and layout shift across the app for snappier navigation.'
  After: 'Pages load faster, and move around less while they do.'
- Before: 'Optimized Largest Contentful Paint and reduced layout shift across the app.'
  After: 'Pages load faster, and move around less while they do.'
- Before: 'Officers can assign score bonuses or penalties by role (tank, healer, physical DPS, caster DPS). Useful for incentivizing underrepresented roles.'
  After: 'Officers can assign score bonuses or penalties by role (tank, healer, physical DPS, caster DPS), for example to attract a role you\'re short on.'
- Before: 'Lazy-loaded item icon data and memoized expensive computations on the raid tracking page.'
  After: 'The raid tracking page and item icons load faster.'
- Before: 'Map alternate names (alts, name changes) so imported attendance and loot auto-resolves to the right member. Unmatched names trigger a step-through picker during import.'
  After: 'Map alternate names (alts, name changes) so imported attendance and loot go to the right member. If a name doesn\'t match, the import asks you who it is.'
- Before: 'Date handling overhaul'
  After: 'Date fixes'
- Before: 'Fixed attendance, signups and loot imports failing silently for officers.'
  After: 'Attendance, signups and loot imports were failing for officers without an error. They now save.'
- Before: 'New overview widgets for score breakdown, attendance snapshot, trial progress, upcoming raids and competition indicators.'
  After: 'New overview widgets for score breakdown, attendance, trial progress, upcoming raids and competition on your items.'
- Before: 'Spot items on your list with little or no competition for easy wins.'
  After: 'See which items on your list have little or no competition.'
- Before: 'Fixed an issue where officer notifications would silently fail for non-officer submissions.'
  After: 'Officer notifications were sometimes not sent for submissions from non-officers. They now go out.'
- Before: 'Personalize your interface with WoW item quality colors (Legendary, Epic, Rare and more).'
  After: 'Pick an accent color from the WoW item quality colors (Legendary, Epic, Rare and more).'
- Before: 'Record who received loot and when for better transparency.'
  After: 'Record who received loot and when.'
- Before: 'Consolidated admin menu from 7 items to 3 for easier access.'
  After: 'The admin menu went from 7 items to 3.'
- Before: 'View a complete history of loot awards and administrative actions.'
  After: 'See every loot award and admin action in your guild.'
- Before: 'Addressed issues identified in our Supabase security audit.'
  After: 'Fixed the issues found in our database security audit.'
- Before: 'Faster page loads with caching and parallel queries.'
  After: 'Pages load faster.'
- Before: 'Reduced Discord OAuth scopes to minimum required permissions.'
  After: 'We ask Discord for fewer permissions when you sign in.'
- Before: 'Compare your score against the winner to understand loot decisions.'
  After: 'Compare your score against the winner\'s to see why they got the item.'
- Before: 'Multi-step wizard with animations to guide new users.'
  After: 'A step-by-step guide for new users.'
- Before: 'Prevented a privilege escalation vulnerability in member promotion.'
  After: 'Fixed a bug that could let a member promote themselves further than they should.'
- Before: 'Items now have sensible default classifications based on their type.'
  After: 'Items now get a default classification based on their type.'
- Before: 'Replaced browser alerts with styled toast notifications.'
  After: 'Browser alerts are now in-app notifications.'
- Before: 'Fixed bottlenecks identified in load testing.'
  After: 'Fixed slow spots found in load testing.'

### `app/components/ScoreComparisonModal.tsx`

- Before: "Attendance made the difference here. Staying consistent with raids will help your score over time."
  After: "Attendance made the difference here. The more raids you attend, the higher your score."
- Before: "They ranked this item higher than you did. For future tiers, consider how you prioritize your most-wanted items."
  After: "They ranked this item higher than you did. Next tier, put the items you want most nearer the top."
- Before: "This item has priority set for certain roles or specs. The leading raider matched a priority that gave them a boost."
  After: "Officers set a priority on this item for certain roles or specs, and the leading raider matched it."
- Before: "Guild rank contributed to their score. This reflects their role and responsibilities in the guild."
  After: "Their guild rank adds to their score."
- Before: "Their raid role (Tank, Healer, DPS) has a higher bonus configured. This is set by officers in loot settings."
  After: "Their raid role (Tank, Healer, DPS) has a higher bonus. Officers set this in loot settings."
- Before: "Your trial status applies a penalty to your score. Once promoted to full member, this penalty will be removed."
  After: "Your trial status takes points off your score. That stops when you're promoted to full member."
- Before: "Keep showing up consistently and you'll be well-positioned for future drops."
  After: "Keep showing up and you'll be in a better spot for future drops."

### `app/components/ScoreBreakdownModal.tsx`

- Before: Understanding how your priority is calculated
  After: How the points add up
- Before: Officers can give a raider a bonus or penalty on every item, either permanent or for set dates, like a reward for full enchants next week. Your dashboard shows each bonus, its reason and when it ends.
  After: Officers can give a raider a bonus or penalty on every item, either permanent or for set dates. A reward for full enchants next week is one example. Your dashboard shows each bonus, its reason and when it ends.
- Before: <span className="text-foreground font-medium">Tiebreaker:</span> When scores are equal, winners are determined by random roll.
  After: <span className="text-foreground font-medium">Tiebreaker:</span> When scores are equal, raiders roll for it.

### `app/(app)/loot-management/components/SettingsModal.tsx`

- Before: Configure how Loot Scores are displayed.
  After: How Loot Scores are shown.
- Before: Control how attendance bonuses are calculated. Consistent raiders get priority on loot.
  After: How attendance adds to a Loot Score. Raiders who show up more get more points.
- Before: Control how new members are treated for loot eligibility and trial periods.
  After: When new members can win loot, and how trials work.
- Before: Score calculated against full rolling window. New members naturally have lower priority until they've attended enough raids.
  After: Scored against the full rolling window. New members have lower priority until they've attended enough raids.
- Before: Score only counts raids since member joined guild. New members can compete equally if they're consistent.
  After: Only counts raids since the member joined the guild. New members who keep showing up can compete equally.
- Before: Members must attend a minimum number of raids before becoming eligible for loot. Uses fair attendance calculation once eligible.
  After: Members have to attend a minimum number of raids before they can win loot. After that, they're scored with fair attendance.
- Before: When enabled, new members joining the guild will automatically be set to trial status
  After: When enabled, new members start on trial status
- Before: Compensate raiders who lose rolls or get passed over for items they want. When a raider is "in running" (has the item ranked and attended the raid) but doesn't receive it, their BLP bonus increases. Resets to 0 when they finally win the item.
  After: Adds points for raiders who keep losing out on items they want. A raider is "in running" when they ranked the item and attended the raid. If they don't get it, their BLP bonus goes up. It resets to 0 when they win the item.
- Before: "Cap on how high bad luck protection can stack. Prevents runaway scores from long absence periods."
  After: "The most bad luck protection a raider can build up. Stops scores from running away after a long absence."
- Before: "Count benched raiders as in running. They showed up and were in the pool but got sat by officers, so they accrue BLP even though they couldn't roll."
  After: "Count benched raiders as in running. They showed up but officers sat them, so they earn BLP even though they couldn't roll."
- Before: `Raids before ${today} will no longer count toward BLP, so every raider's accrued bonus restarts at zero. Loot and attendance history stay intact. This is non-destructive and can be undone.`
  After: `Raids before ${today} will no longer count toward BLP, so every raider's bonus restarts at zero. Your loot and attendance history won't change, and you can undo this.`
- Before: Control how raiders can arrange items in their priority brackets.
  After: What raiders can put in each priority bracket.
- Before: Fine-tune priority systems to value guild rank, raid roles, class needs or individual contributions.
  After: Give bonuses for guild rank, raid role, class or individual raiders.
- Before: Ensure you have assigned roles for each raider in the Master Sheet or calculations will not work.
  After: Give every raider a role in the Master Sheet first, or these bonuses won't calculate.
- Before: Roles are determined by each raider's spec. Make sure specs are set correctly.
  After: Roles come from each raider's spec, so check that specs are set correctly.
- Before: Limit max donation bonus to prevent pay-to-win
  After: Stops raiders from buying their way to the top
- Before: `Donations dated before ${today} will no longer count toward Loot Score. Records stay in the audit log. This is non-destructive.`
  After: `Donations dated before ${today} will no longer count toward Loot Score. Records stay in the audit log.`

### `app/(app)/loot-management/components/LogDonationModal.tsx`

- Before: 'Update the details. The original timestamp is preserved.'
  After: 'Update the details. The original date and time are kept.'
- Before: Free-form description for the audit trail.
  After: What they gave, in your own words. It shows in the audit log.
- Before: Signed. Negative values clawback prior bonuses. Range: -1000 to 1000.
  After: Use a negative number to take back an earlier bonus. Range: -1000 to 1000.

### `app/(app)/loot-management/components/DonationsTab.tsx`

- Before: `This logs an offsetting ${formatPoints(-row.points)} entry, preserving the original in the audit trail.`
  After: `This adds a ${formatPoints(-row.points)} entry that cancels it out. The original stays in the audit log.`
- Before: "Donations are logged by officers. Ask an officer if you contributed something to the bank."
  After: "Officers log donations. If you gave something to the bank, tell an officer."
- Before: "Revoke (log offsetting entry)"
  After: "Revoke (adds an entry that cancels it out)"

### `app/components/FeedbackModal.tsx`

- Before: Help us improve LootList+
  After: Tell us what broke
- Before: We'll look into this and get back to you if needed.
  After: We'll look into it and get back to you if we need more.
- Before: Help us improve LootList+
  After: Tell us what broke
- Before: "Describe the bug or issue you encountered..."
  After: "What were you doing, and what happened?"
- Before: 'Please describe the bug or feedback'
  After: 'Describe the bug first'

### `app/components/GuardianConversionModal.tsx`

- Before: Feral Druid has been split into two specs for more accurate loot scoring.
  After: Feral Druid is now two specs, so loot scoring can tell tanks from DPS.

### `app/(app)/loot-list/components/LootListContent.tsx`

- Before: `Your ${emptyColumn} column is completely empty. Filling both columns gives you a backup option if your first choice is taken.`
  After: `Your ${emptyColumn} column is empty. Filling both columns gives you a backup if your first choice is taken.`
- Before: 'Still considered main-spec priority'
  After: 'Still main-spec priority'
- Before: 'Items for your secondary spec or role. Lower priority than main-spec but helps with guild flexibility.'
  After: 'Items for your secondary spec or role. Lower priority than main-spec.'
- Before: 'Off-spec items to support guild flexibility'
  After: 'Items for your secondary spec or role'
- Before: The system uses <Text as="span" size="sm" weight="semibold" color="default">50 desirability levels</Text> (level 50 = most desirable), with each level containing <Text as="span" size="sm" weight="semibold" color="default">2 item slots</Text>, divided into 6 brackets.
  After: Your list has <Text as="span" size="sm" weight="semibold" color="default">50 ranks</Text> (rank 50 = the item you want most). Each rank holds <Text as="span" size="sm" weight="semibold" color="default">2 items</Text>, and the ranks are split into 6 brackets.
- Before: 'Guild flexibility'
  After: 'Below main-spec'
- Before: 'Must be the sole entry at that desirability level. Cannot share a rank with another item.'
  After: 'Must be alone at its rank. It can\'t share the rank with another item.'
- Before: 'Both item slots at a level receive equal priority when filled.'
  After: 'Both items at a rank have the same priority.'
- Before: 'Off-spec importance'
  After: 'Off-spec ranks'
- Before: 'Completing off-spec selections enhances guild flexibility and is encouraged.'
  After: 'Filling these in is encouraged. It gives officers more options when an item drops.'
- Before: Items in "No Bracket" don't guarantee unavailability. They indicate other classes receive priority.
  After: You can still win items in "No Bracket". Other classes have priority on them.

### `app/(app)/guild-settings/components/GuildSettingsContent.tsx`

- Before: Manage your guild configuration, members and settings
  After: Guild details, members, roles and Discord
- Before: Manage guild members and roles
  After: See who's in the guild and change their roles
- Before: Irreversible and destructive actions
  After: None of these can be undone
- Before: Once you delete a guild, there is no going back. This will permanently delete all guild data including members, loot lists, attendance records and settings.
  After: Permanently deletes the guild and all of its data, including members, loot lists, attendance records and settings.
- Before: Create and manage custom roles for your guild members
  After: Create roles and choose what each one can do
- Before: 'Please select a ruleset'
  After: 'Pick a ruleset'
- Before: 'Please select a realm'
  After: 'Pick a realm'

### `app/(app)/attendance/components/AttendanceContent.tsx`

- Before: Track raid attendance and view attendance scores
  After: Who raided, and how much attendance credit they have
- Before: "Points earned from attending raids within the rolling window. Contributes directly to your Loot Score."
  After: "Points earned from attending raids within the rolling window. Added directly to your Loot Score."
- Before: Guild members with loot submissions will appear here
  After: Raiders show up here once they submit a loot list

### `app/(app)/profile/components/ProfileContent.tsx`

- Before: Control what Discord DMs you receive from the LootList+ bot
  After: Choose which Discord DMs you get from the LootList+ bot
- Before: Irreversible and destructive actions
  After: Disconnect Discord or delete your account
- Before: Customize how LootList+ looks
  After: Theme and accent color
- Before: Choose your preferred appearance
  After: Light, dark, or match your system
- Before: Choose your preferred accent color
  After: Used for buttons, links and highlights

### `app/(app)/help/_client.tsx`

- Before: 'The Master Sheet shows everyone\'s priorities at a glance.'
  After: 'The Master Sheet shows who wants each item and who is next.'
- Before: 'Answers grown from questions people asked the help bot'
  After: 'Answers to questions people asked the help bot'
- Before: Find answers to common questions about LootList+
  After: Search the help articles, or start with a popular one
- Before: Quick definitions for common terms
  After: What the terms in LootList+ mean
- Before: Reach out to your guild officers or contact us on Discord
  After: Ask your guild officers, or ask us on Discord

### `app/(app)/audit-log/_client.tsx`

- Before: Track every officer action across your guild.
  After: Every change officers make in your guild.

### `app/(app)/raid-teams/_client.tsx`

- Before: Create and manage raid teams, assign roster members
  After: Create teams and choose who raids on each one
- Before: Configure team name, color, and optional schedule overrides
  After: Change the name, color, or raid days for this team

### `app/(landing)/landing/page.tsx`

- Before: 'Rank loot lists, track attendance, and calculate transparent item priority for your World of Warcraft guild. Create your guild free with Discord.'
  After: 'Rank loot lists, track attendance, and see who has priority on each item for your World of Warcraft guild. Create your guild free with Discord.'
- Before: 'LootList+ is a transparent loot management system for World of Warcraft guilds. Track attendance, manage priority lists, and streamline loot distribution.'
  After: 'LootList+ is loot management for World of Warcraft guilds. Raiders rank what they want, attendance counts, and everyone can see who is next for each item.'
- Before: 'A transparent loot management system for World of Warcraft guilds.'
  After: 'Loot management for World of Warcraft guilds. Raiders rank what they want, and everyone can see who is next for each item.'

### `discord-bot/help.js`

- Before: '🤖 Auto-answer — an officer will confirm if this isn\'t quite right.'
  After: '🤖 Answered automatically. An officer will correct it if something is off.'
- Before: "I couldn't find a confident answer in the help articles or known issues, so I'll leave this one for a human. An officer will help you out — hang tight! 🙏"
  After: "I couldn't find an answer in the help articles or known issues, so I'll leave this one for an officer."
- Before: (instruction to the help bot: no writing style rule)
  After: - In ANSWER and ARTICLE_*: write like an officer explaining it to a guildie. Short, plain sentences, "you" for the reader. No em dashes, no sales language, no opening filler, no closing summary.

### `discord-bot/help-review.js`

- Before: `✅ Published by ${user.tag} — now searchable via /help.`
  After: `✅ Published by ${user.tag}. Anyone can now find it with /help.`

### `discord-bot/commands.js`

- Before: 'Ask a question — answered from the LootList+ FAQ and known issues'
  After: 'Ask a question and get an answer from the LootList+ FAQ and known issues'

### `discord-bot/digest.js`

- Before: `📋 **Discord feedback digest** — last 24h`
  After: `📋 **Discord feedback digest** (last 24h)`

### `discord-bot/feedback.js`

- Before: ${duplicate.title}** — <${duplicate.html_url}>
  After: ${duplicate.title}**: <${duplicate.html_url}>
- Before: Thanks — this ${kind} is tracked
  After: Thanks. This ${kind} is tracked
- Before: Possible duplicate of #${duplicate.number} — flagged automatically by the feedback bot.
  After: Possible duplicate of #${duplicate.number}, flagged automatically by the feedback bot.

### `app/(app)/attendance/page.tsx`

- Before: Track raid attendance and view attendance scores
  After: Who raided, and how much attendance credit they have

### `app/(app)/characters/manage/_client.tsx`

- Before: Manage your characters and their guild memberships
  After: Your characters and the guilds they're in
- Before: Create your first character to start managing loot lists and joining guilds
  After: Create your first character to join a guild and start a loot list

### `app/(app)/guild-settings/components/InviteCodeManager.tsx`

- Before: Generate and manage invite codes for your guild
  After: Create and remove invite codes for your guild
- Before: "Generate a code to start recruiting guildies."
  After: "Generate a code and share it with your guildies."

### `app/(app)/loot-management/components/LootSettingsContent.tsx`

- Before: 'Manage loot items and configure classifications'
  After: 'Loot items and how each one is classified'
- Before: "No items match your filters. Try broadening your search."
  After: "No items match your filters. Try a wider search."

### `app/(app)/loot-management/page.tsx`

- Before: Manage loot items and configure classifications
  After: Loot items and how each one is classified

### `app/(app)/master-sheet/components/ItemCandidateModal.tsx`

- Before: Scores are identical. Consider a roll or loot council decision.
  After: Scores are identical. Roll for it, or let loot council decide.

### `app/(app)/raid-tracking/_client.tsx`

- Before: 'Raid data cleared successfully'
  After: 'Raid data cleared.'
- Before: Once raids begin, you'll be able to track attendance, signups, and manage raid days here.
  After: Once raids begin, you'll track attendance, signups and raid days here.

### `app/(app)/raid-tracking/import/_client.tsx`

- Before: 'Member import requires user authentication. Please add members through the app interface.'
  After: 'Members can\'t be imported from a CSV. Add them in the app instead.'

### `app/(app)/sheet-import/_client.tsx`

- Before: Migrate your guild's loot configuration from the Master Sheet system.
  After: Bring your guild's loot settings over from the Master Sheet spreadsheet.

### `app/components/BisImportModal.tsx`

- Before: 'Please paste your WowSims export JSON'
  After: 'Paste your WowSims export JSON first'
- Before: Auto-fill your loot list with Best-in-Slot items for <strong>{characterName}</strong>
  After: Fill your loot list with Best-in-Slot items for <strong>{characterName}</strong>
- Before: Items you already own were automatically excluded
  After: Items you already own were left out
- Before: This will replace your current {rankedCount} ranked items with BIS items.
  After: This replaces the {rankedCount} ranked items on your list with BIS items.
- Before: This will populate your loot list with spec-appropriate BIS items, ranked by priority. Items you already own will be automatically excluded.
  After: This fills your loot list with BIS items for your spec, ranked by priority. Items you already own are left out.
- Before: `${gearItemCount} items tracked - owned items will be excluded`
  After: `${gearItemCount} items tracked. Owned items will be left out.`
- Before: 'Optional: Import gear to exclude items you already own'
  After: 'Optional: import your gear to leave out items you already own'
- Before: Gear imported successfully.
  After: Gear imported.

### `app/components/WowSimsImportModal.tsx`

- Before: 'Please paste your WowSims export JSON'
  After: 'Paste your WowSims export JSON first'
- Before: Import your current equipped gear for <strong>{characterName}</strong>
  After: Import the gear <strong>{characterName}</strong> has equipped
- Before: Successfully imported {successInfo.itemCount} items
  After: Imported {successInfo.itemCount} items

### `app/components/JoinGuildModal.tsx`

- Before: 'Discord rate limit reached. Please wait a moment and try again.'
  After: 'Discord rate limit reached. Wait a moment and try again.'
- Before: 'Please enter an invite code'
  After: 'Enter an invite code'
- Before: Choose how you'd like to join
  After: Use your Discord server or an invite code
- Before: Automatically join guilds from your Discord servers
  After: Guilds linked to your Discord servers
- Before: We didn't find any LootList+ guilds linked to your Discord servers.
  After: None of your Discord servers are linked to a LootList+ guild.
- Before: Use an invite code, or ask a guild officer to enable Discord integration.
  After: Use an invite code, or ask a guild officer to link your Discord server.
- Before: We check which Discord servers you're a member of and match them with LootList+ guilds that have Discord integration enabled.
  After: We check which Discord servers you're in and match them with LootList+ guilds.

### `app/components/WelcomeScreen.tsx`

- Before: 'Please log in first'
  After: 'Log in first'
- Before: 'Please enter an invite code'
  After: 'Enter an invite code'
- Before: Automatically join guilds from your Discord servers
  After: Guilds linked to your Discord servers

### `lib/discord-server-access.ts`

- Before: 'Discord connection expired. Please log in again to reconnect.'
  After: 'Discord connection expired. Log in again to reconnect.'
- Before: 'Discord rate limit reached. Please wait a moment and try again.'
  After: 'Discord rate limit reached. Wait a moment and try again.'

### `lib/wowsims-parser.ts`

- Before: 'Invalid JSON format. Please paste the complete export from WowSims.'
  After: 'Invalid JSON format. Paste the complete export from WowSims.'

### `app/api/battlenet/characters/route.ts`

- Before: 'Battle.net session expired. Please reconnect your account in profile settings.'
  After: 'Battle.net session expired. Reconnect your account in profile settings.'

### `app/api/bis-items/route.ts`

- Before: 'Character has no spec set. Please set your specialization first.'
  After: 'Character has no spec set. Set your specialization first.'

### `app/api/discord-guilds/join/route.ts`

- Before: 'Discord connection expired. Please log in again to reconnect.'
  After: 'Discord connection expired. Log in again to reconnect.'
- Before: 'Discord connection expired. Please log in again to reconnect.'
  After: 'Discord connection expired. Log in again to reconnect.'

### `app/api/discord-guilds/route.ts`

- Before: 'Discord connection expired. Please log in again to reconnect.'
  After: 'Discord connection expired. Log in again to reconnect.'
- Before: 'Discord rate limit reached. Please wait a moment and try again.'
  After: 'Discord rate limit reached. Wait a moment and try again.'
- Before: 'Discord connection expired. Please log in again to reconnect.'
  After: 'Discord connection expired. Log in again to reconnect.'

### `app/api/discord-servers/route.ts`

- Before: 'Discord rate limit reached. Please wait a moment and try again.'
  After: 'Discord rate limit reached. Wait a moment and try again.'

### `app/api/discord/send-notification/route.ts`

- Before: 'Please review the feedback and resubmit.'
  After: 'Check the feedback, then resubmit.'
- Before: 'Please review the feedback and make the requested changes.'
  After: 'Check the feedback and make the changes they asked for.'

### `app/api/raid-tiers/route.ts`

- Before: 'Raid tier changed, please try again'
  After: 'Raid tier changed. Try again.'
- Before: 'Raid tier changed, please try again'
  After: 'Raid tier changed. Try again.'
- Before: 'Raid tier changed, please try again'
  After: 'Raid tier changed. Try again.'

### `app/api/verify-discord/route.ts`

- Before: 'Please log in with Discord to verify'
  After: 'Log in with Discord to verify'
- Before: 'Could not find Discord ID. Please re-login with Discord.'
  After: 'Could not find Discord ID. Log in with Discord again.'

## Follow-up: facts corrected against the app

The list has 50 ranks with two slots each, some items can be listed twice, and the paid plan is called Premium.

- `app/(app)/help/_client.tsx`
  - Before: You can rank up to 50 items on your Loot List.
  - After: Your Loot List has 50 ranks, and each rank holds up to two items.
- `app/(app)/audit-log/_client.tsx`
  - Before: Pro feature
  - After: Premium feature
- `app/(app)/audit-log/_client.tsx`
  - Before: Audit log is available on the Pro plan.
  - After: The audit log is part of LootList+ Premium.
- `app/compare/page.tsx`
  - Before: Raiders rank 50 items. The top slots are
  - After: Raiders get 50 ranks with up to two items on each. The top ranks are
- `app/components/landing/LandingCompare.tsx`
  - Before: Raiders rank up to 50 items, most wanted first. Officers see what everyone wants.
  - After: Raiders rank the items they want from 50 down to 1. Officers see what everyone wants.
- `app/blog/how-to-set-up-a-fair-loot-system-for-your-wow-guild/page.tsx`
  - Before: Raiders submit ranked loot lists of up to 50 items, in the order they want them.
  - After: Raiders submit ranked loot lists, from rank 50 for the item they want most down to rank 1.
- `lib/help-content.ts`
  - Before: No. Each item can only appear once on your list. If you want a specific piece badly, rank it high.
  - After: Usually not. Most items can appear once, even if more than one boss drops them. The exceptions: - **Rings, trinkets and one-handed weapons** that aren't Unique can appear twice. - **Tokens** can appear once for each gear slot they turn into, plus the same again in Off-spec. If you want a specific piece badly, rank it high.
- `lib/help-content.ts`
  - Before: Your ranked list of up to 50 items, submitted for officer review. Higher rank = higher priority when that item drops.
  - After: The items you want, ranked from 50 (most wanted) down to 1, with up to two items per rank. An officer reviews it. Higher rank = higher priority when that item drops.
- `app/terms/page.tsx` (owner asked for this one; "Last updated" moved to December 20, 2026)
  - Before: Submit ranked loot priority lists (up to 50 items across multiple brackets)
  - After: Submit ranked loot priority lists (50 ranks across multiple brackets, with up to two items per rank)
- `app/privacy/page.tsx` (owner asked for this one; "Last updated" moved to December 20, 2026)
  - Before: Loot priority lists and item preferences (up to 50 ranked items)
  - After: Loot priority lists and item preferences (50 ranks, with up to two items per rank)

## Follow-up: signed-in screens read on the live site

- `app/(app)/characters/manage/_client.tsx` (the import already exists)
  - Before: Battle.net integration for automatic character import coming soon
  - After: Connect Battle.net in your profile to import characters and gear
- Counts of one now read "1 member", "1 officer", "1 item" instead of "1 members", "1 officers", "1 items": member list, raid teams, loot import, Gargul export, reserve run setup, sheet import, gear import. Text for other counts is unchanged.

## Follow-up: deleting a raid team

- `app/(app)/raid-teams/_client.tsx` (delete dialog)
  - Before: Raid events assigned to **{team}** will become unassigned. Attendance records are not affected.
  - After: Raids of **{team}** stay, with no team. If there is already a raid with no team on the same date, the two become one raid with the attendance and loot of both.
- `lib/help-content.ts` (Raid teams, "Can someone be on multiple teams?")
  - Before: Yes. A character can belong to more than one team; their priority is calculated separately for each. If you don't see your team on the Loot List, ask an officer to confirm you're assigned to it.
  - After: Not yet. A character can be on one team at a time, and adding them to a second team takes them off the first. If you don't see your team on the Loot List, ask an officer to confirm you're assigned to it.

## Follow-up: a character on several raid teams (GH 619)

- `app/(app)/attendance/components/AttendanceContent.tsx` (header, All teams view, raider on several teams only)
  - Before: • Your attendance
  - After: • Your attendance with **{team}**, your best team
- Attendance, "Which raids counted?" (a missed raid that another raid made up for)
  - Before: Counts
  - After: Covered by another raid
- `app/(app)/overview/components/DashboardContent.tsx` (Attendance card, raider on several teams only)
  - Before: no line
  - After: With **{team}**, your best team
- `app/(app)/guild-settings/components/TeamPicker.tsx` (member list; was a one-team select)
  - Before: No team / **{team}**
  - After: No team / **{team}** / 2 teams
- `app/(app)/guild-settings/components/MemberManager.tsx` (messages after a change)
  - Before: **{name}** assigned to **{team}** / **{name}** removed from team / Couldn't update **{name}**'s team. Try again.
  - After: **{name}** added to **{team}** / **{name}** removed from **{team}** / Couldn't update **{name}**'s teams. Try again.
- `app/(app)/guild-settings/components/MemberManager.tsx` (sorted by team, when the teams could not be read)
  - Before: Unassigned
  - After: Couldn't load teams
- `app/(app)/master-sheet/components/ItemCandidateModal.tsx` (after an award with "All teams" selected that was saved with no raid, raider on several teams only)
  - Before: **{item}** awarded to **{name}**
  - After: **{item}** awarded to **{name}**, with no raid set. They're on several teams, so choose a team on this page before you award.
- `app/(app)/raid-teams/_client.tsx` (Manage roster, next to a character on another team)
  - Before: nothing
  - After: Also on **{team}**, **{team}**
- `lib/help-content.ts` (Raid teams, description)
  - Before: Split a guild into teams with their own lists and scoring
  - After: Split a guild into teams with their own raid days, attendance and Master Sheet
- `lib/help-content.ts` (Raid teams, first paragraph)
  - Before: Each has its own Loot Lists, attendance and Loot Score.
  - After: Each team has its own roster, raid days, attendance and Master Sheet. A character has one Loot List, whichever teams they raid with.
- `lib/help-content.ts` (Raid teams, "What's separate per team")
  - Before: Loot Lists and the Master Sheet / Attendance tracking and the rolling window / Loot Score
  - After: The roster and the raid days / Attendance and the rolling window / The Master Sheet, and the attendance part of each Loot Score. Then: Loot Lists and loot received are shared. An item won with one team counts as received on every team's Master Sheet.
- `lib/help-content.ts` (Raid teams, "Can someone be on multiple teams?")
  - Before: Not yet. A character can be on one team at a time, and adding them to a second team takes them off the first. If you don't see your team on the Loot List, ask an officer to confirm you're assigned to it.
  - After: Yes, with how to add them, how a missed raid is covered, which score shows where there is room for one, and what happens when two of their teams raid on one night. The full text is in the article.

## Follow-up: moving raids to a team

- `app/(app)/raid-teams/_client.tsx` (Assign events dialog)
  - Before: Move raid events to this team. Attendance and loot history move with the events.
  - After: Move raid events to this team. Attendance and loot history move with the events. If the team already has a raid with attendance, loot or notes on the same date, the event stays where it is.
- `app/(app)/raid-teams/_client.tsx` (new, in the dialog when some events stayed, followed by the list of dates)
  - Before: duplicate key value violates unique constraint "raid_events_guild_date_team_key" (the database's own message)
  - After: 6 events moved to **{team}**. 2 stayed where they were, because **{team}** already has a raid on these dates:
  - After, one stayed: 6 events moved to **{team}**. 1 stayed where it was, because **{team}** already has a raid on this date:
  - After, none moved: No events moved, because **{team}** already has a raid on these dates:
- `app/(app)/raid-teams/_client.tsx` and `app/api/raid-teams/[id]/assign-events/route.ts` (the move failed)
  - Before: Failed to assign events / Internal server error / the database's own message
  - After: Couldn't move the events. Try again.
- `app/(app)/raid-teams/_client.tsx` (notification): a count of one now reads "1 event moved to", not "1 events moved to".

## Follow-up: errors that showed the database's own message

Before, each of these showed whatever the database said, for example: loot_history.character_id is not an active member of this guild. The real error now goes to the server log.

- `app/api/raid-teams/route.ts` and `app/api/raid-teams/[id]/route.ts` (Raid Teams notifications)
  - Before: the database's own message
  - After, creating a team: Couldn't create the team. Try again.
  - After, editing a team or making it the default: Couldn't update the team. Try again.
  - After, deleting a team: Couldn't delete the team. Try again.
  - After, loading teams: Couldn't load raid teams. Try again. (the page shows its own message, so this is only in the response)
- `app/api/attendance/bulk/route.ts` (Raid Tracking, marking a raider)
  - Before: the database's own message
  - After: Couldn't save attendance. Try again.
  - After, removing: Couldn't remove attendance. Try again. (the page shows its own message, so this is only in the response)
- `app/(app)/raid-tracking/components/attendance-save.ts` (notification after an import, when the server failed)
  - Before: Some attendance from this import wasn't saved. (then the database's own message, or "Internal server error")
  - After: Some attendance from this import wasn't saved. Refresh the page, then import again.
- `app/api/loot-history/bulk/route.ts`
  - Before: the database's own message in every case below
  - After, awarding loot: The award wasn't saved. Try again.
    - Master Sheet shows: Failed to award: The award wasn't saved. Try again.
    - Record loot shows it on its own. The loot import only counts failures, so it does not show it.
  - After, removing one award: The loot entry wasn't removed. Try again.
    - Master Sheet shows: Failed to undo: The loot entry wasn't removed. Try again.
  - After, clearing a raid's loot: Couldn't clear loot data. Try again. (the page already says the same)
  - After, reassigning: Couldn't reassign loot. Try again.
- `app/api/loot-items/route.ts` (Loot settings, changing an item)
  - Before: the database's own message
  - After: Couldn't save changes. Try again.
- `app/api/loot-items/specs/route.ts` (Loot settings, changing an item's specs)
  - Before: the database's own message
  - After: Couldn't save spec change. Try again.
- `app/api/raid-tiers/route.ts` (expansion page)
  - Before: the database's own message
  - After, showing or hiding a raid or its rankings: Couldn't update raid. Try again.
  - After, changing the list mode: Couldn't change the list mode. Try again.
- `app/api/guild-roles/route.ts` (Guild settings, editing a role)
  - Before: the database's own message
  - After: Couldn't save role. Try again.
- `app/api/raid-events/bonus/route.ts` (Raid Tracking, bonus raid day)
  - Before: the database's own message / Insert failed
  - After: Couldn't add bonus raid day. Try again.
- `app/api/raid-events/ensure/route.ts` (the page shows its own message, so this is only in the response)
  - Before: the database's own message
  - After: Couldn't load raid days. Try again.
- `app/api/raid-teams/[id]/members/route.ts` (Raid Teams, Manage roster, and the team menu in Guild settings)
  - Before: the database's own message
  - After, adding people: Couldn't add members to {team}. Try again.
  - After, removing people: Couldn't remove members from {team}. Try again.
  - After, loading a team's members: Couldn't load the team's members. Try again. (the page shows its own message, so this is only in the response)

## Follow-up: picking a raid team while creating a character

- `app/components/CreateCharacterModal.tsx` (Create character, "Raid team" menu)
  - Before: shown to everyone in a guild with raid teams, although the server refuses the pick from anyone who can't manage the roster
  - After: shown only to people who can manage the roster. The words in the menu are unchanged.
- `app/components/CreateCharacterModal.tsx` (notification when the character is created but not put on the team)
  - Before, when the server refused or failed: nothing
  - Before, when the request never got through: Character created but couldn't add to raid team. (the page reloaded at once, so nobody could read it)
  - After, in every case: Character created, but not added to {team}. Add them on the Raid Teams page.

## Follow-up: a new character that was not set as active

- `app/components/CreateCharacterModal.tsx` (notification when the character is created but the old one stays active)
  - Before, when the server refused or failed: nothing
  - Before, when the request never got through: Character created but couldn't set as active. Switch to it manually. (the page reloaded at once, so nobody could read it)
  - After, in every case: Character created, but not set as active. Switch to it in the character selector.
  - After, for someone's first character: nothing, because it becomes the active one anyway.
  - After, when it was not added to the guild either: only the guild warning, because the character selector can't switch to a character outside the guild.

## Follow-up: scoring all of a raider's teams together

Shown only while a guild has the new setting on, except for the setting itself and the help article.

- `app/(app)/loot-management/components/SettingsModal.tsx` (Loot settings, Attendance card; guilds with raid teams)
  - Before: nothing
  - After, label: Raiders on several raid teams
  - After, choices: Score teams separately (the default) / Score teams together
  - After, help icon: For guilds whose raiders are on more than one team, such as a 10-man and a 40-man. Scoring teams together gives each raider the same attendance on every team's Master Sheet.
  - After, under the first choice: Missing one team's raid doesn't lower a raider's score with their other teams
  - After, under the second choice: Missing a raid with any of their teams counts against a raider on all of them
  - After, under the second choice with Points per raid: Raids with any of their teams add points. A raider at the most points can still miss raids, so choose Linear to make every miss count.
- `app/(app)/attendance/components/AttendanceContent.tsx` (header, raider on several teams)
  - Before: • Your attendance with **{team}**, your best team
  - After: • Your attendance across all your teams
- Attendance (line under the table's heading)
  - Before: Last {N} reset weeks
  - After: Last {N} reset weeks. Credit counts the raids of every team a raider is on.
- `app/(app)/overview/components/DashboardContent.tsx` (Attendance card, raider on several teams)
  - Before: With **{team}**, your best team
  - After: Across all your teams
- `lib/help-content.ts` (Raid teams)
  - Before: For a raider on several teams, that is their score with their best team.
  - After: For a raider on several teams, that is their score with their best team, unless your guild scores all their teams together.
  - After, new section: Scoring all of a raider's teams together

## Follow-up: vacation weeks (GH 164, finding 91)

New and off by default, so nothing shows until an officer turns it on. The setting itself and the help articles always show.

- `app/(app)/loot-management/components/SettingsModal.tsx` (Loot settings, Attendance card)
  - Before: nothing
  - After, label: Vacation weeks
  - After, choices: Off (the default) / Raiders can bank weeks off
  - After, help icon: A reward for steady attendance. An officer uses a raider's banked week for them on the Attendance page, and the raids they miss that week count as made.
  - After, under Off: Every missed raid counts, however long a raider has gone without missing one
  - After, under the other choice: Making every raid for {N} weeks in a row banks a week off. Weeks already raided this expansion count.
  - After, two more choices: Weeks in a row to bank one (1 to 26, starts at 8) / Most weeks banked at once (1 to 4, starts at 1)
- `app/(app)/attendance/components/VacationWeeksCard.tsx` (Attendance, new card)
  - After, heading and rule: Vacation weeks / Make every raid for {N} weeks in a row to bank a week off. Raids you miss that week count as made.
  - After, added for raiders: Ask an officer when you want to use one.
  - After, each raider: **{name}** · {N} of {N} weeks toward one / · {N} week banked / · {N} week banked, {N} of {N} weeks toward the next
  - After, under a raider: On vacation Jan 5 to Jan 11
  - After, buttons: Everyone else (or All raiders) / Use a week / Take back
  - After, when it doesn't load: Couldn't load vacation weeks. Check your connection and try again.
  - After, dialog: Use a vacation week for {name} / Raids they miss that week count as made. They have {N} week banked. / Week / Choose a week / Weeks they missed a raid / This week and later / {dates} (this week) / Cancel / Use week
  - After, dialog problems: Couldn't save the vacation week. Try again. / Couldn't save the vacation week. Check your connection and try again. / the server's own answer, below
  - After, taking one back: Take back vacation week / Take back {name}'s vacation week of {dates}? Any raid they missed that week counts as missed again, and the week goes back in their bank. / Take back week
  - After, messages: {name} is on vacation {dates} / {name}'s vacation week taken back / Couldn't take back {name}'s vacation week. Check your connection and try again.
- `app/api/attendance/vacations/route.ts` (shown in that dialog)
  - After: {name} has no vacation week banked. / {name} already has that week off. / Choose a week {name} missed a raid in, this week, or one in the next 12 weeks. / That raider is not in this guild. / Vacation weeks are off for this guild.
- `app/(app)/attendance/components/your-raids.ts` (Attendance table, its legend, Which raids counted?, and Overview)
  - Before: No record, No-show, Excused or Signed up, for a raid they missed
  - After, in a vacation week: V, Vacation, and "Counts as made"
- `app/(app)/audit-log/_client.tsx`
  - After: used a vacation week for {name} / took back a vacation week from {name} / Week of Jan 5, 2027 / filter: Vacation weeks
- `lib/help-content.ts` (Attendance tracking, The attendance window, Attendance statuses, glossary)
  - After: a Vacation weeks section, the Vacation status, how officers turn it on, and a glossary entry

## Follow-up: Battle.net gear sync that kept failing (finding 86)

- `app/components/EditCharacterModal.tsx` and `app/(app)/characters/[id]/edit/_client.tsx` (Battle.net card, linked character with no realm saved)
  - Before: Battle.net gear sync / Replace equipped gear with the latest data from Battle.net / button: Sync gear (it always failed)
  - After: Relink to Battle.net / This character has no realm saved. Relink it to sync gear. / button: Relink (edit page: Relink character)
- `app/api/battlenet/characters/sync-gear/route.ts` (error, no realm saved)
  - Before: Character is missing realm data needed for Battle.net sync
  - After: This character has no realm saved. Relink it to Battle.net, then sync again.
- `app/api/battlenet/characters/sync-gear/route.ts` (error, Battle.net can't be reached)
  - Before: Internal server error
  - After: Couldn't connect to Battle.net. Your saved gear hasn't changed. Try again in a few minutes.
- Importing or linking a character after the Battle.net sign-in has expired (`import/route.ts`, `link-battlenet/route.ts`)
  - Before: Internal server error
  - After: Battle.net session expired. Reconnect your account in profile settings. (the words the character list already used)
- `app/(app)/profile/components/ProfileContent.tsx` (notification after connecting Battle.net)
  - Before: Battle.net linked. Your characters are syncing. (nothing syncs at that point)
  - After: Battle.net linked. You can import characters and sync gear now.
- `app/(app)/attendance/components/AttendanceContent.tsx` (Attendance, All teams, under "Guild attendance", in a guild with a team that counts its own number of weeks)
  - Before: Last 4 reset weeks
  - After: Last 4 reset weeks (Red: 8, Blue: 2). Only teams whose number isn't the guild's are listed.

## Follow-up: the loot history API (GH 271)

- `app/(app)/guild-settings/components/ApiKeyManager.tsx` (new card in Guild settings, above Premium)
  - After, heading: API keys
  - After, under it: Show your loot history on your own website, spreadsheet or bot. / link: How to use the API
  - After, button: Create key
  - After, no keys yet: No API keys / Create one for each website, spreadsheet or bot that reads your loot history.
  - After, a key: {name} / Ends in {last 4 characters} / Created {date}. Last used {date}. or Not used yet.
  - After, guild without Premium: The API is part of LootList+ Premium. / button: See what's in Premium
  - After, guild whose Premium ended: The API needs LootList+ Premium, so these keys are off. They work again when your guild has Premium.
  - After, can't load: Couldn't load your API keys. Check your connection and try again.
  - After, create dialog: Create API key / It can read your guild's loot history and can't change anything. / field: Name, example Guild website / buttons: Cancel, Create key
  - After, new key dialog: Copy your key / This is the only time you'll see it. If you lose it, delete it and create another. / Anyone with this key can read your guild's loot history. Keep it out of public code and pages. / button: Done
  - After, copy: Key copied, or Your browser blocked the copy. The key is selected, so you can copy it yourself.
  - After, delete dialog: Delete API key / Delete {name}? Anything that uses this key stops getting your loot history right away. You can't undo this. / button: Delete key
  - After, notifications: {name} deleted / Couldn't delete {name}. Check your connection and try again. / Couldn't create the key. Try again.
- `app/api/guild-api-keys/route.ts` (errors under the name field)
  - After: Name the key, in 60 characters or fewer. / A guild can have 5 keys. Delete one you no longer use first. / The API is a LootList+ Premium feature.
- `app/(app)/audit-log/_client.tsx` (Activity)
  - After: created an API key / deleted an API key, with the key's name under it
- `app/components/UpgradeModal.tsx` and `app/pricing/page.tsx` (what Premium includes)
  - After, new line: An API for your loot history, for your own website or spreadsheet
- `app/pricing/page.tsx` (Is LootList+ actually free?)
  - Before: Premium adds multi-team support, the officer activity feed, reserve runs, and Discord bot lookups.
  - After: Premium adds multi-team support, the officer activity feed, reserve runs, Discord bot lookups, and the loot history API.
- `lib/help-content.ts`
  - After, new article: The loot history API
