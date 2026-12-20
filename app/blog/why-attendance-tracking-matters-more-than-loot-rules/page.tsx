import type { Metadata } from 'next'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingCTA from '@/app/components/landing/LandingCTA'
import LandingFooter from '@/app/components/landing/LandingFooter'
import BlogRelatedPosts from '@/app/components/landing/BlogRelatedPosts'
import BlogTracker from '@/app/components/landing/BlogTracker'

export const metadata: Metadata = {
  title:
    'Why Attendance Tracking Matters More Than Loot Rules',
  description:
    "Your loot system is only as good as your attendance data. Why tracking attendance matters more than which loot system you run, and how to do it every raid.",
  keywords: [
    'wow attendance tracking',
    'wow raid attendance',
    'wow guild attendance',
    'wow classic raid tracking',
    'wow loot fairness',
    'wow guild management',
    'raid attendance system',
    'wow dkp attendance',
  ],
  alternates: {
    canonical:
      'https://www.getlootlist.com/blog/why-attendance-tracking-matters-more-than-loot-rules',
  },
  openGraph: {
    title: 'Why Attendance Tracking Matters More Than Loot Rules',
    description:
      "Your loot system is only as good as your attendance data. Why tracking it matters more than which loot system you run.",
    type: 'article',
    publishedTime: '2026-03-26T00:00:00Z',
    authors: ['LootList+'],
    url: 'https://www.getlootlist.com/blog/why-attendance-tracking-matters-more-than-loot-rules',
  },
}

const APP_URL = 'https://www.lootlistplus.com'

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: 'Why Attendance Tracking Matters More Than Loot Rules',
  description:
    "Your loot system is only as good as your attendance data. Why tracking attendance matters more than which loot system you run, and how to do it every raid.",
  datePublished: '2026-03-26T00:00:00Z',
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
      'https://www.getlootlist.com/blog/why-attendance-tracking-matters-more-than-loot-rules',
  },
  wordCount: 1500,
  articleSection: 'Guild Management',
  keywords: [
    'wow attendance tracking',
    'wow raid attendance',
    'wow guild attendance',
    'wow classic raid tracking',
    'wow loot fairness',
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
      name: 'Why Attendance Tracking Matters More Than Loot Rules',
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
        <BlogTracker slug="why-attendance-tracking-matters-more-than-loot-rules" title="Why Attendance Tracking Matters More Than Loot Rules" />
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
            <span className="text-foreground-muted">Attendance Tracking</span>
          </nav>

          {/* Header */}
          <header className="mb-12">
            <p className="text-sm font-medium text-accent mb-3">Guide</p>
            <h1 className="text-3xl md:text-4xl font-bold text-foreground leading-tight mb-4">
              Why Attendance Tracking Matters More Than Loot Rules
            </h1>
            <p className="text-lg text-foreground-secondary leading-relaxed">
              Your loot system is only as good as your attendance data. If you&apos;re spending hours debating DKP vs EPGP but tracking attendance in a spreadsheet that&apos;s three weeks out of date, fix the spreadsheet first.
            </p>
            <div className="flex items-center gap-4 mt-6 text-sm text-foreground-muted">
              <span>By <a href="/about" className="text-foreground-secondary hover:text-foreground underline underline-offset-2 transition-colors">Zev</a>, creator of LootList+</span>
              <span>&middot;</span>
              <time dateTime="2026-03-26">March 26, 2026</time>
              <span>&middot;</span>
              <span>7 min read</span>
            </div>
          </header>

          {/* Content */}
          <div className="prose prose-invert prose-lg max-w-none [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-foreground [&_h2]:mt-12 [&_h2]:mb-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-foreground [&_h3]:mt-8 [&_h3]:mb-3 [&_p]:text-foreground-secondary [&_p]:leading-relaxed [&_p]:mb-4 [&_li]:text-foreground-secondary [&_li]:leading-relaxed [&_ul]:mb-4 [&_ol]:mb-4 [&_strong]:text-foreground [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-accent/80">
            <p>
              Guild leaders love to debate loot systems. DKP vs EPGP vs Loot Council vs whatever hybrid someone cooked up on their server&apos;s Discord. I&apos;ve run guilds across multiple expansions, and the biggest factor in whether a loot system feels fair is whether you track attendance consistently.
            </p>

            <h2>The Attendance Gap</h2>
            <p>
              Every guild leader has seen this one. Two raiders want the same weapon. Raider A has been at every raid for two months straight. Raider B shows up maybe half the time, sometimes late, sometimes leaves early. Under pure loot council, the officers probably give it to Raider A. Under DKP, it depends on who hoarded more points. Under rolls, it&apos;s a coin flip.
            </p>
            <p>
              In most guilds, when Raider B complains, nobody can prove that Raider A attended more. The attendance data is incomplete, outdated, or just doesn&apos;t exist. Without it, every loot decision becomes a judgment call that someone will feel was unfair.
            </p>
            <p>
              Nearly every raider agrees attendance should matter. The person who shows up every week should have an edge over the person who doesn&apos;t. But if you can&apos;t prove it with numbers, you can&apos;t act on it.
            </p>

            <h2>Why Most Guilds Fail at Tracking</h2>
            <p>
              Most guilds start with something: a Google Sheet, a Discord bot, a hastily written note after raid. Keeping it going is the hard part. Attendance has to be recorded every single raid night, or the data becomes unreliable.
            </p>
            <p>
              It usually falls apart in one of these ways:
            </p>
            <ul>
              <li>
                <strong>One person owns it.</strong> The officer who tracks
                attendance takes a break, gets burnt out, or forgets one week.
                Suddenly there&apos;s a gap in the data that nobody fills.
              </li>
              <li>
                <strong>Edge cases pile up.</strong> Someone joined 20 minutes
                late. Someone had to leave after the 5th boss. Someone was
                online but got benched because comp was full. How do you count
                those? Most guilds don&apos;t have rules, so they wing it.
              </li>
              <li>
                <strong>The spreadsheet gets stale.</strong> Three weeks go by
                without an update. Now you&apos;re guessing based on memory,
                which is exactly what attendance tracking was supposed to
                replace.
              </li>
              <li>
                <strong>Nobody can verify the numbers.</strong> Even when attendance is tracked, it&apos;s often locked in an officer-only sheet. Raiders can&apos;t check their own record, so they have to take your word for it.
              </li>
            </ul>

            <h2>What Good Attendance Tracking Looks Like</h2>
            <p>
              You need four habits, and none of them are complicated.
            </p>

            <h3>1. Every raid, no exceptions</h3>
            <p>
              If a raid happened, attendance gets recorded. That includes every farm night and every alt run that counts toward loot. If it affects standings, it gets tracked.
            </p>

            <h3>2. Handle the gray areas upfront</h3>
            <p>
              Decide your rules before they come up. Does a late join get full credit? Half credit? Is a benched player counted as present? What about excused absences? What you decide matters less than deciding it in advance and applying it the same way every time.
            </p>

            <h3>3. Make it visible to everyone</h3>
            <p>
              Raiders should be able to see their own attendance record and everyone else&apos;s. They&apos;ll catch mistakes in the data for you. And when everyone can see who shows up and who doesn&apos;t, attendance tends to improve on its own.
            </p>

            <h3>4. Connect it to loot priority</h3>
            <p>
              If attendance doesn&apos;t affect anything, you&apos;re just doing bookkeeping. It needs to feed directly into your loot system. Higher attendance should measurably improve your position, and raiders should be able to see that before loot drops.
            </p>

            <h2>Attendance and the Loot Score</h2>
            <p>
              <a href={APP_URL}>LootList+</a> scores loot this way. Your Loot Score is a combination of where an item falls on your ranked list, your attendance points, and any modifiers (trial penalty, officer bonus, etc.). Attendance is a major part of the score, so it does more than break ties.
            </p>
            <p>
              Say two raiders want the same item. One has it ranked #3 on their list, the other has it ranked #1. But the first raider has near-perfect attendance while the second has missed a third of the raids. The Loot Score weighs both, and everyone can see the math.
            </p>
            <p>
              See <a href="/research/wow-classic-loot-systems-2026">how 84.8% of active guilds tune their attendance weighting</a> away from the shipped defaults.
            </p>
            <p>
              LootList+ tracks attendance per raid with support for:
            </p>
            <ul>
              <li>
                <strong>Late joins and early leaves</strong>, with configurable
                point values
              </li>
              <li>
                <strong>Benched players</strong> who were online and available
                but sat out for comp
              </li>
              <li>
                <strong>Excused absences</strong> that don&apos;t penalize
                raiders for real life
              </li>
              <li>
                <strong>Automatic score recalculation</strong> when attendance
                is updated, so the priority order is always current
              </li>
            </ul>
            <p>
              The attendance data feeds directly into each raider&apos;s Loot Score, which is visible to everyone in the guild. When an item drops, the priority order is already there.
            </p>

            <h2>What Changes After a Month or Two</h2>
            <p>
              After a month or two of consistent attendance tracking, the loot arguments mostly stop. People still want the same items, but anyone who asks &quot;why did they get it over me?&quot; can look it up.
            </p>
            <p>
              Attendance itself goes up too, which guild leaders underestimate. When raiders know their attendance directly affects their loot priority, and they can see the number, they show up more consistently. You can stop nagging in Discord.
            </p>
            <p>
              Progression follows. You&apos;re not subbing in undergeared pugs or adjusting strats for a different comp every week. Your core team is there, and they know the fights.
            </p>

            <h2>Getting Started</h2>
            <p>
              If your guild isn&apos;t tracking attendance consistently today,
              start simple:
            </p>
            <ol>
              <li>
                <strong>Pick one method and stick with it.</strong> A spreadsheet, a bot, or a dedicated tool will all do, as long as you use it every raid.
              </li>
              <li>
                <strong>Define your edge cases now.</strong> Late, benched,
                excused. Write it down, post it in your guild Discord, and apply
                it the same way every time.
              </li>
              <li>
                <strong>Make the data public.</strong> If your raiders
                can&apos;t see their own attendance, they have no reason to
                trust that it&apos;s accurate.
              </li>
              <li>
                <strong>Tie it to loot.</strong> Otherwise raiders have no reason to care about the number.
              </li>
            </ol>
            <p>
              If you want to skip the spreadsheet entirely, <a href={APP_URL}>LootList+</a> handles attendance tracking, score calculation, and loot priority in one place. Set it up before your next raid night.
            </p>
          </div>
        </div>
      </article>

      <BlogRelatedPosts currentSlug="why-attendance-tracking-matters-more-than-loot-rules" />
      <LandingCTA />
      <LandingFooter />
    </main>
  )
}
