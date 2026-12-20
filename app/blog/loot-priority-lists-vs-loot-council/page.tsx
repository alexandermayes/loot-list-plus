import type { Metadata } from 'next'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingCTA from '@/app/components/landing/LandingCTA'
import LandingFooter from '@/app/components/landing/LandingFooter'
import BlogRelatedPosts from '@/app/components/landing/BlogRelatedPosts'
import BlogTracker from '@/app/components/landing/BlogTracker'

export const metadata: Metadata = {
  title:
    'Loot Priority Lists vs Loot Council: An Honest Comparison',
  description:
    "Priority lists and loot council are the two most popular loot systems in WoW. What each one does better, how each one fails, and when to use both.",
  keywords: [
    'loot council vs priority list',
    'wow loot system comparison',
    'loot council wow',
    'loot priority list wow',
    'wow classic loot system',
    'best wow loot system',
    'wow guild loot rules',
    'loot council problems',
    'priority list wow classic',
    'wow loot distribution',
  ],
  alternates: {
    canonical:
      'https://www.getlootlist.com/blog/loot-priority-lists-vs-loot-council',
  },
  openGraph: {
    title: 'Loot Priority Lists vs Loot Council: An Honest Comparison',
    description:
      "Priority lists and loot council are the two most popular loot systems in WoW. What each one does better, how each one fails, and when to use both.",
    type: 'article',
    publishedTime: '2026-04-28T00:00:00Z',
    authors: ['LootList+'],
    url: 'https://www.getlootlist.com/blog/loot-priority-lists-vs-loot-council',
  },
}

const APP_URL = 'https://www.lootlistplus.com'

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: 'Loot Priority Lists vs Loot Council: An Honest Comparison',
  description:
    "Priority lists and loot council are the two most popular loot systems in WoW. What each one does better, how each one fails, and when to use both.",
  datePublished: '2026-04-28T00:00:00Z',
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
      'https://www.getlootlist.com/blog/loot-priority-lists-vs-loot-council',
  },
  wordCount: 2100,
  articleSection: 'Loot Systems',
  keywords: [
    'loot council vs priority list',
    'wow loot system comparison',
    'loot council wow',
    'loot priority list wow',
    'wow classic loot system',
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
      name: 'Loot Priority Lists vs Loot Council: An Honest Comparison',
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
        <BlogTracker slug="loot-priority-lists-vs-loot-council" title="Loot Priority Lists vs Loot Council: An Honest Comparison" />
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
            <span className="text-foreground-muted">Loot Systems</span>
          </nav>

          {/* Header */}
          <header className="mb-12">
            <p className="text-sm font-medium text-accent mb-3">Guide</p>
            <h1 className="text-3xl md:text-4xl font-bold text-foreground leading-tight mb-4">
              Loot Priority Lists vs Loot Council: An Honest Comparison
            </h1>
            <p className="text-lg text-foreground-secondary leading-relaxed">
              These are the two most popular loot systems in WoW right now, and every guild argues about which one is better. It depends on your guild. This covers what each one does well, how each one fails, and why more guilds are starting to combine them.
            </p>
            <div className="flex items-center gap-4 mt-6 text-sm text-foreground-muted">
              <span>By <a href="/about" className="text-foreground-secondary hover:text-foreground underline underline-offset-2 transition-colors">Zev</a>, creator of LootList+</span>
              <span>&middot;</span>
              <time dateTime="2026-04-28">April 28, 2026</time>
              <span>&middot;</span>
              <span>9 min read</span>
            </div>
          </header>

          {/* Content */}
          <div className="prose prose-invert prose-lg max-w-none [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-foreground [&_h2]:mt-12 [&_h2]:mb-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-foreground [&_h3]:mt-8 [&_h3]:mb-3 [&_p]:text-foreground-secondary [&_p]:leading-relaxed [&_p]:mb-4 [&_li]:text-foreground-secondary [&_li]:leading-relaxed [&_ul]:mb-4 [&_ol]:mb-4 [&_strong]:text-foreground [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-accent/80">
            <p>
              If you&apos;ve run a guild for more than one tier, someone has
              told you to switch loot systems. Running council? A raider who
              didn&apos;t get the item they wanted says you need a priority
              list so it&apos;s &quot;more fair.&quot; Running priority lists?
              An officer says you need council so you can make
              &quot;smarter&quot; decisions about who gets what.
            </p>
            <p>
              Both of them are half right. Each system solves real problems and creates new ones, so pick the set of tradeoffs your guild can live with.
            </p>

            <h2>How Each System Works</h2>
            <p>
              Guilds use these terms loosely, so here&apos;s what I mean by each one.
            </p>

            <h3>Priority lists</h3>
            <p>
              Every raider submits a ranked list of items they want, ordered from most wanted to least. When an item drops, the raider who has it ranked highest (factoring in attendance, seniority, or whatever score the guild uses) gets it. You run the numbers and announce the winner.
            </p>
            <p>
              Some guilds add brackets, point costs, or caps to prevent one person from vacuuming up every drop. Either way, raiders say what they want in advance and the rules settle who gets it.
            </p>
            <p>
              Across our data,{' '}
              <a href="/research/wow-classic-loot-systems-2026">
                the median loot list runs 18 items long
              </a>
              .
            </p>

            <h3>Loot council</h3>
            <p>
              A small group of officers (usually 3 to 5) decides who gets each item based on factors like performance, attendance, current gear, role needs, and how long since the raider last received loot. The council discusses, votes, and announces. There&apos;s no formula.
            </p>
            <p>
              Some councils use soft guidelines (&quot;prioritize tanks during prog&quot;). Others wing it entirely. That range is part of why loot council has a reputation problem.
            </p>

            <h2>Where Priority Lists Win</h2>

            <h3>Everyone can see why</h3>
            <p>
              This is the biggest advantage, and it&apos;s not close. When everyone can see the lists and the scores, nobody has to wonder why they didn&apos;t get an item. The raider who lost can look at the other person&apos;s rank and attendance and understand exactly what happened.
            </p>
            <p>
              It also stops the suspicion that leads to drama. A raider who trusts the system doesn&apos;t need to trust every individual officer&apos;s judgment.
            </p>

            <h3>Less work for officers</h3>
            <p>
              Council requires officers to evaluate every item for every eligible raider, in real time, while the raid is happening. That&apos;s a lot to hold in your head, and it gets worse as the roster grows. With priority lists, most of that work happens before the raid starts. When the item drops, you check the list.
            </p>
            <p>
              For guilds already <a href="/blog/the-officer-burnout-problem-and-how-to-fix-it">struggling with officer burnout</a>, this matters more than most people realize. The officers debating loot are also calling mechanics, managing the roster, and trying to have fun themselves.
            </p>

            <h3>Raiders choose for themselves</h3>
            <p>
              Maybe a fury warrior values a trinket over a weapon upgrade because they already have a decent weapon but their trinket is from two tiers ago. With a priority list, they make that call. With council, they have to hope the officers understand their gearing plan.
            </p>

            <h3>Same rules every week</h3>
            <p>
              The rules don&apos;t change based on who&apos;s on council that night. If an officer is absent or the GM is having a bad night, the list gives the same answer.
            </p>

            <h2>Where Loot Council Wins</h2>

            <h3>Judging the upgrade</h3>
            <p>
              A formula can&apos;t weigh everything. Council can look at an item and say &quot;this is a 15% DPS increase for our mage but a 2% sidegrade for our warlock&quot; and make the call that a spreadsheet wouldn&apos;t. During prog, council can funnel gear to the roles that are bottlenecking the raid. A priority list treats every raider&apos;s claim as equal.
            </p>

            <h3>Handling edge cases</h3>
            <p>
              What happens when a brand-new trial has a BiS item ranked #1 and the three-year veteran has it at #2? The list says the trial gets it. Council can make a judgment call that accounts for context the formula can&apos;t see.
            </p>
            <p>
              This cuts both ways (more on that below), but when used well, it prevents the kind of outcomes that make raiders say &quot;that&apos;s technically correct but clearly wrong.&quot;
            </p>

            <h3>Speed for small rosters</h3>
            <p>
              A 10-person guild with three officers who all know each raider&apos;s gear doesn&apos;t need a scoring system. Council is fast and accurate there because the people deciding know everything they need to. Maintaining priority lists might not be worth it when the council can eyeball it correctly in 30 seconds.
            </p>

            <h2>Where Each System Fails</h2>

            <h3>Priority list failure modes</h3>
            <ul>
              <li>
                <strong>Gaming the system.</strong> Raiders learn to exploit the rules. They rank strategically, skip small upgrades to save points for big ones, or avoid ranking items they actually want if they think they can&apos;t win them.
              </li>
              <li>
                <strong>Rigidity during prog.</strong> If your guild is
                stuck on a boss and your off-tank needs a specific piece to
                survive, but a DPS has it ranked higher, the list says give
                it to the DPS. Following the system is &quot;fair&quot; but
                might cost the guild a kill.
              </li>
              <li>
                <strong>Setup cost.</strong> Someone has to build the system, teach raiders how to use it, maintain the data, and handle disputes when the rules produce unexpected outcomes. If the tooling isn&apos;t good, that eats a lot of time.
              </li>
            </ul>

            <h3>Loot council failure modes</h3>
            <ul>
              <li>
                <strong>Favoritism (real or perceived).</strong> This is the #1 reason raiders leave council guilds. Even if the council is perfectly fair, it has failed once raiders <em>think</em> the officers are funneling gear to friends. The less raiders can see, the easier that is to believe.
              </li>
              <li>
                <strong>Officer gear bias.</strong> Officers on council are
                often also raiders. Deciding who gets loot when you&apos;re
                one of the candidates is a conflict of interest that most
                guilds handle poorly. Some solve this by having officers sit
                out decisions on items they want, but that reduces council
                size and creates its own problems.
              </li>
              <li>
                <strong>Inconsistency.</strong> Without clear guidelines, different council members weigh different factors. One values attendance, another values performance, a third thinks about retention risk. The raider has no way to predict or understand the outcome, and trusts it less each time.
              </li>
              <li>
                <strong>Scale problems.</strong> Council works great with 10 people. At 25, the officers can&apos;t realistically evaluate every raider&apos;s gear, performance, and history for every item in real time. Decisions get rushed and mistakes happen.
              </li>
            </ul>

            <h2>The Hybrid Approach</h2>
            <p>
              You don&apos;t have to choose one or the other, and more guilds are running both. They let the list decide most drops and keep council-style overrides for the cases a formula can&apos;t handle.
            </p>
            <p>
              A typical setup:
            </p>
            <ul>
              <li>
                <strong>Raiders submit priority lists.</strong> Everyone ranks the items they want, so officers know who wants what across the roster.
              </li>
              <li>
                <strong>Scores settle most loot.</strong> Attendance, ranking position, and any point modifiers determine the winner for the majority of drops.
              </li>
              <li>
                <strong>Officers reserve the right to override.</strong> For progression-critical items or genuine edge cases, the officers can step in. Everyone can see that it happened, and the officers explain why.
              </li>
              <li>
                <strong>Overrides are tracked and rare.</strong> If
                officers are overriding every other drop, the system
                isn&apos;t working. Good hybrid systems have clear
                criteria for when an override is appropriate (prog gear
                funneling, BoE handling, tier tokens) and everything else
                follows the list.
              </li>
            </ul>
            <p>
              Raiders can see what&apos;s going on, and officers keep room to make a call. It only works if the list is the default and overrides stay rare.
            </p>

            <h2>Which One Should Your Guild Use?</h2>
            <p>
              Forget what the top guilds run and pick what fits your guild.
            </p>
            <ul>
              <li>
                <strong>10-person roster, tight-knit group, high
                trust:</strong> pure council works fine. You know your
                raiders, they know you, and the overhead of a priority system
                isn&apos;t worth it.
              </li>
              <li>
                <strong>25-person roster, mixed tenure, moderate trust:</strong> priority lists with officer overrides. The list handles most of the volume, the overrides handle edge cases, and raiders can see both.
              </li>
              <li>
                <strong>Any size roster, low trust or recovering from
                drama:</strong> strict priority lists with no overrides.
                Rebuild trust by proving the system is impartial. You can
                add overrides back later once raiders believe the system
                works.
              </li>
              <li>
                <strong>Hardcore prog guild:</strong> council during prog weeks (funnel gear strategically), then priority lists for farm. Officers only carry the council workload during prog.
              </li>
            </ul>

            <h2>My Recommendation</h2>
            <p>
              Loot council is better for making perfect individual decisions. Priority lists are better for making fair, consistent decisions across a big roster. Most guilds need the second one more than the first.
            </p>
            <p>
              Whichever you pick, your raiders have to trust it. A mediocre system that everyone trusts produces better outcomes than a perfect system that nobody believes in, so let them see how it works.
            </p>
            <p>
              If you&apos;re ready to try priority lists (or a hybrid), <a href={APP_URL}>LootList+</a> covers both: raiders submit ranked lists, scores calculate automatically from attendance and ranking, and officers can override when needed with the guild able to see it. You won&apos;t need a 20-minute loot break between pulls.
            </p>
          </div>
        </div>
      </article>

      <BlogRelatedPosts currentSlug="loot-priority-lists-vs-loot-council" />
      <LandingCTA />
      <LandingFooter />
    </main>
  )
}
