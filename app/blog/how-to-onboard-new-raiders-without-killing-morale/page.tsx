import type { Metadata } from 'next'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingCTA from '@/app/components/landing/LandingCTA'
import LandingFooter from '@/app/components/landing/LandingFooter'
import BlogRelatedPosts from '@/app/components/landing/BlogRelatedPosts'
import BlogTracker from '@/app/components/landing/BlogTracker'

export const metadata: Metadata = {
  title:
    'How to Onboard New Raiders Without Killing Morale',
  description:
    "New raiders quit in the first two weeks more than at any other point. A week-one plan for welcoming them, seating them, and running a trial they understand.",
  keywords: [
    'wow guild onboarding',
    'new raider trial period',
    'wow guild recruitment',
    'wow trial raider',
    'how to run a guild',
    'wow guild management',
    'guild morale',
    'wow raid roster',
    'loot list wow',
    'wow classic guild guide',
  ],
  alternates: {
    canonical:
      'https://www.getlootlist.com/blog/how-to-onboard-new-raiders-without-killing-morale',
  },
  openGraph: {
    title: 'How to Onboard New Raiders Without Killing Morale',
    description:
      "New raiders quit in the first two weeks more than at any other point. A week-one plan for welcoming them, seating them, and running a trial they understand.",
    type: 'article',
    publishedTime: '2026-04-10T00:00:00Z',
    authors: ['LootList+'],
    url: 'https://www.getlootlist.com/blog/how-to-onboard-new-raiders-without-killing-morale',
  },
}

const APP_URL = 'https://www.lootlistplus.com'

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: 'How to Onboard New Raiders Without Killing Morale',
  description:
    "New raiders quit in the first two weeks more than at any other point. A week-one plan for welcoming them, seating them, and running a trial they understand.",
  datePublished: '2026-04-10T00:00:00Z',
  dateModified: '2026-12-20T00:00:00Z',
  author: {
    '@type': 'Person',
    '@id': 'https://www.getlootlist.com/about#creator',
    name: 'Zev',
    description: 'Creator of LootList+ and guild officer and raid lead',
    url: 'https://www.getlootlist.com/about',
  },
  publisher: {
    '@type': 'Organization',
    name: 'LootList+',
    url: 'https://www.getlootlist.com',
    logo: {
      '@type': 'ImageObject',
      url: 'https://www.getlootlist.com/lootlist-icon.svg',
    },
  },
  mainEntityOfPage: {
    '@type': 'WebPage',
    '@id':
      'https://www.getlootlist.com/blog/how-to-onboard-new-raiders-without-killing-morale',
  },
  wordCount: 1800,
  articleSection: 'Guild Management',
  keywords: [
    'wow guild onboarding',
    'new raider trial period',
    'wow guild recruitment',
    'wow trial raider',
    'wow guild management',
  ],
}

const breadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Home',
      item: 'https://www.getlootlist.com',
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'Blog',
      item: 'https://www.getlootlist.com/blog',
    },
    {
      '@type': 'ListItem',
      position: 3,
      name: 'How to Onboard New Raiders Without Killing Morale',
    },
  ],
}

export default function BlogPost() {
  return (
    <main className="bg-background overflow-x-hidden" style={{ background: 'linear-gradient(180deg, #0f0e12 0%, #080808 40%)' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <LandingNav />

      {/* Article */}
      <article className="relative pt-32 pb-20 px-6 md:px-12 lg:px-20">
        <BlogTracker slug="how-to-onboard-new-raiders-without-killing-morale" title="How to Onboard New Raiders Without Killing Morale" />
        <div className="prose-measure mx-auto">
          {/* Breadcrumb */}
          <nav className="mb-8 text-sm text-foreground-secondary">
            <a
              href="/blog"
              className="hover:text-foreground transition-colors"
            >
              Blog
            </a>
            <span className="mx-2 text-foreground-muted">/</span>
            <span className="text-foreground-muted">Guild Management</span>
          </nav>

          {/* Header */}
          <header className="mb-12">
            <p className="text-sm font-medium text-accent mb-3">Guide</p>
            <h1 className="text-3xl md:text-4xl font-bold text-foreground leading-tight mb-4">
              How to Onboard New Raiders Without Killing Morale
            </h1>
            <p className="text-lg text-foreground-secondary leading-relaxed">
              Most new raiders decide whether they&apos;re staying in your guild before their second raid. Nothing else you do as an officer has more effect than those first two weeks, and most officers waste them on rules lectures and vibes.
            </p>
            <div className="flex items-center gap-4 mt-6 text-sm text-foreground-muted">
              <span>By <a href="/about" className="text-foreground-secondary hover:text-foreground underline underline-offset-2 transition-colors">Zev</a>, creator of LootList+</span>
              <span>&middot;</span>
              <time dateTime="2026-04-10">April 10, 2026</time>
              <span>&middot;</span>
              <span>8 min read</span>
            </div>
          </header>

          {/* Content */}
          <div className="prose prose-invert prose-lg max-w-none [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-foreground [&_h2]:mt-12 [&_h2]:mb-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-foreground [&_h3]:mt-8 [&_h3]:mb-3 [&_p]:text-foreground-secondary [&_p]:leading-relaxed [&_p]:mb-4 [&_li]:text-foreground-secondary [&_li]:leading-relaxed [&_ul]:mb-4 [&_ol]:mb-4 [&_strong]:text-foreground [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-accent/80">
            <p>
              Recruit a new raider, invite them to Discord, link them the guild rules doc, and hope for the best. That&apos;s the standard onboarding flow in most Classic guilds, and it&apos;s why so many recruits ghost after their first or second raid. Your guild might be great. The first two weeks are still confusing and lonely, and the new raider spends them deciding whether this is worth it.
            </p>
            <p>
              Few things pay off like onboarding, and few get less attention. A recruit who feels settled by the end of week one will carry your roster for months. One who feels lost will drop out without saying much, and you&apos;ll never get a clear answer about why.
            </p>

            <h2>Why New Raiders Quit</h2>
            <p>
              Recruits who leave in the first two weeks almost never give the real reason in their goodbye message. These are the ones I&apos;d look at first.
            </p>

            <h3>They don&apos;t know anyone</h3>
            <p>
              A new raider joins a Discord full of inside jokes and long conversations about an officer drama they have no context for. Nobody greets them. Nobody pings them into a group. They sit in a voice channel on raid night listening to people call each other names they don&apos;t recognize. Nobody is being hostile, but everyone else already has their people.
            </p>

            <h3>They don&apos;t understand how loot works</h3>
            <p>
              You sent them the rules doc and they read it. They still don&apos;t know what it means in practice. When the first item drops, they have no idea whether they&apos;re supposed to roll, reserve, wait, speak up, or stay quiet. They pick wrong, get corrected, and now they feel stupid in front of strangers.
            </p>

            <h3>They can&apos;t see their progress</h3>
            <p>
              Your guild has a trial period. They don&apos;t know how long it is, what counts, or whether they&apos;re doing well. Is their parse good enough? Is their attendance being tracked? Are the officers even paying attention? When nobody tells them, raiders assume the worst.
            </p>

            <h3>Their first raid felt like an audition</h3>
            <p>
              Being benched on your first raid night tells a recruit they were brought in to fill a slot. So does sitting in voice while officers talk over them, or having their mistakes called out publicly while veterans get a pass for the same thing. Recruits notice, and a lot of them stop logging in without ever bringing it up.
            </p>

            <h2>What Onboarding Is Actually For</h2>
            <p>
              You already decided the recruit was good enough when you invited them. Onboarding is there to give them enough context, company, and confidence that they can be themselves by the end of week two.
            </p>
            <p>
              For that, three things have to happen:
            </p>
            <ul>
              <li>
                <strong>They learn how your guild operates.</strong> When raids start, how pulls are called, how loot is distributed, what the loot chat shorthand means. The rules doc doesn&apos;t cover any of this.
              </li>
              <li>
                <strong>They meet other raiders.</strong> The officer who interviewed them doesn&apos;t count. Ideally they meet a few people, by name, in context. If they can ping one person the day after their first raid and ask a dumb question, you&apos;ve won.
              </li>
              <li>
                <strong>They can see where they stand.</strong> Tell them how long the trial is, what officers are watching, and what the bar is for going full member. Raiders who can see the finish line tend to reach it.
              </li>
            </ul>

            <h2>A Week-One Playbook That Works</h2>
            <p>
              You don&apos;t have to do all of this, but the more of it you do, the better your retention gets.
            </p>

            <h3>Day zero: a real welcome</h3>
            <p>
              Before the recruit joins Discord, post a short message in your
              general channel: name, class, what they&apos;re known for, when
              they start. When they join, someone who isn&apos;t an officer
              should greet them. A recruit who hears from a regular raider in
              the first 24 hours treats the guild differently from one who
              only hears from officers.
            </p>
            <p>
              Pin a short onboarding message in a dedicated channel with the five things they need for their first raid: invite time, summon location, addons required, loot system in one sentence, and who to ping if they&apos;re stuck. Save the philosophy for later.
            </p>

            <h3>Before the first raid</h3>
            <p>
              Have them submit their loot list before they show up. If you only do one thing in their first week, do this. Ranking their items makes them think about what they actually want, so they walk into the first raid with a plan. It also gives officers something to react to, which is a much better first interaction than &quot;please read the rules doc.&quot;
            </p>
            <p>
              If you use a tool like <a href={APP_URL}>LootList+</a>, the new raider can set up their list themselves and see exactly how the scoring works before they ever pull a boss, so an officer doesn&apos;t have to explain it.
            </p>

            <h3>First raid: give them a spot</h3>
            <p>
              Unless your roster physically cannot fit them, put the new raider in for the first pull. Sitting a recruit on night one tells them they&apos;re not one of you yet. One questionable DPS on a farm boss costs you basically nothing. Benching a new raider costs you a lot of goodwill.
            </p>
            <p>
              Assign a buddy: an existing raider, not an officer, whose job is to answer questions in whispers during the raid and keep an eye on whether the new person looks lost. It&apos;s a small ask for a veteran and makes the recruit&apos;s night a lot easier.
            </p>
            <p>
              Call out one positive thing publicly after the raid, and make it specific: a clean interrupt, a good positioning call, a correct defensive cooldown. Recruits remember the first time an officer said something nice about their play.
            </p>

            <h3>The first loot moment</h3>
            <p>
              The first time a new raider gets an item, or doesn&apos;t, shapes how they see your loot system from then on. If they can see why they didn&apos;t win it, they accept it. If the decision looks arbitrary, they assume the system is rigged.
            </p>
            <p>
              Veterans trust you already. Recruits don&apos;t, so they need to see the reasoning more than anyone else. A loot system that can&apos;t explain itself to a new raider will cost you new raiders. Let them pull up a score breakdown and see why the item went where it did.
            </p>

            <h2>Trial Periods Done Right</h2>
            <p>
              Most guilds have a trial period, and most trial periods are vague, which defeats the point. Tell them what you&apos;re looking for, how long they have to show it, and what happens at the end.
            </p>
            <p>
              Three things a trial period needs:
            </p>
            <ol>
              <li>
                <strong>A fixed length.</strong> Two weeks, three weeks, a full tier. Whatever you pick, say it out loud on day one. Trial periods that keep getting extended for months are a guild culture red flag.
              </li>
              <li>
                <strong>A specific bar.</strong> &quot;Good attitude and solid performance&quot; is too vague to meet. &quot;80% attendance in the trial window, keeping up on damage on your assigned role, and showing willingness to take feedback&quot; gives them something to aim at. The more specific you are, the less it feels like a popularity contest.
              </li>
              <li>
                <strong>A real decision at the end.</strong> Promote them, extend them with a clear reason, or cut them. Raiders who feel permanently on probation start looking for the exit.
              </li>
            </ol>
            <p>
              If your scoring system supports it, trial raiders should be able
              to see their own progress. Knowing their attendance is at 6 of 7
              raids and their trial window ends in one week is much better than
              guessing whether anyone is paying attention.
            </p>

            <h2>Small Habits Worth Keeping</h2>
            <p>
              A lot of onboarding comes down to what officers do without having to think about it. Some habits to build:
            </p>
            <ul>
              <li>
                <strong>Ping the new raider by name in voice once per raid.</strong> A simple &quot;hey, great kick there&quot; is worth more than any written welcome message.
              </li>
              <li>
                <strong>Include them in post-raid chat.</strong> If your guild hangs out for 15 minutes after clearing, invite the new raider. Otherwise they&apos;re standing around waiting for a summon that isn&apos;t coming.
              </li>
              <li>
                <strong>Send a quick check-in on day three.</strong> Something
                like, &quot;Hey, how&apos;s week one feeling? Anything
                confusing?&quot; The answers will tell you more about your
                guild than any exit survey.
              </li>
              <li>
                <strong>Don&apos;t schedule meetings.</strong> Recruits hate
                &quot;hop in voice so we can chat&quot; messages from
                officers. If you need to talk to them, do it in writing first.
              </li>
            </ul>

            <h2>When Onboarding Fails</h2>
            <p>
              If a recruit drops out in the first two weeks, the instinct is to assume they weren&apos;t a fit. Sometimes that&apos;s true. More often, something in the first week felt off and they couldn&apos;t put it into words. Send a short message to anyone who leaves early, asking what they would change about the first two weeks. You&apos;ll learn more about your guild than you would from a year of officer meetings.
            </p>
            <p>
              You don&apos;t need a full exit interview. Try: &quot;Hey, no hard feelings, would love any honest feedback on what didn&apos;t land.&quot; A surprising number of people will tell you.
            </p>

            <h2>If You Only Do a Few Things</h2>
            <p>
              Greet them by name, seat them in the first pull, give them a buddy, make the trial specific, and let them see where they stand. Most of that costs nothing.
            </p>
            <p>
              In the guilds with the best retention, a recruit feels settled by day four and stops thinking of themselves as a recruit before the trial period is even over.
            </p>
            <p>
              <a href={APP_URL}>LootList+</a> handles trial tracking, visible scores, and the reason behind each loot decision, so new raiders can see exactly where they stand from day one.
            </p>
          </div>
        </div>
      </article>

      <BlogRelatedPosts currentSlug="how-to-onboard-new-raiders-without-killing-morale" />
      <LandingCTA />
      <LandingFooter />
    </main>
  )
}
