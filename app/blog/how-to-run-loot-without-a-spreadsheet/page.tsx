import type { Metadata } from 'next'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingCTA from '@/app/components/landing/LandingCTA'
import LandingFooter from '@/app/components/landing/LandingFooter'
import BlogRelatedPosts from '@/app/components/landing/BlogRelatedPosts'
import BlogTracker from '@/app/components/landing/BlogTracker'

export const metadata: Metadata = {
  title:
    'How to Run Loot in World of Warcraft Without a Spreadsheet',
  description:
    "Spreadsheets were the default for Classic loot tracking, but they break at scale. Why they break, what guilds use now, and a three-week plan to switch.",
  keywords: [
    'wow classic loot spreadsheet',
    'wow loot tracking without spreadsheet',
    'wow classic loot system tool',
    'wow guild loot management',
    'wow classic loot addon',
    'loot tracking wow classic',
    'wow guild spreadsheet alternative',
    'wow loot list tool',
    'classic wow loot automation',
    'wow guild management tool',
  ],
  alternates: {
    canonical:
      'https://www.getlootlist.com/blog/how-to-run-loot-without-a-spreadsheet',
  },
  openGraph: {
    title: 'How to Run Loot in World of Warcraft Without a Spreadsheet',
    description:
      "Spreadsheets were the default for Classic loot tracking, but they break at scale. Why they break, what guilds use now, and a three-week plan to switch.",
    type: 'article',
    publishedTime: '2026-05-07T00:00:00Z',
    authors: ['LootList+'],
    url: 'https://www.getlootlist.com/blog/how-to-run-loot-without-a-spreadsheet',
  },
}

const APP_URL = 'https://www.lootlistplus.com'

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: 'How to Run Loot in World of Warcraft Without a Spreadsheet',
  description:
    "Spreadsheets were the default for Classic loot tracking, but they break at scale. Why they break, what guilds use now, and a three-week plan to switch.",
  datePublished: '2026-05-07T00:00:00Z',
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
      'https://www.getlootlist.com/blog/how-to-run-loot-without-a-spreadsheet',
  },
  wordCount: 2000,
  articleSection: 'Loot Systems',
  keywords: [
    'wow classic loot spreadsheet',
    'wow loot tracking without spreadsheet',
    'wow classic loot system tool',
    'wow guild loot management',
    'classic wow loot automation',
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
      name: 'How to Run Loot in World of Warcraft Without a Spreadsheet',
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
        <BlogTracker slug="how-to-run-loot-without-a-spreadsheet" title="How to Run Loot in World of Warcraft Without a Spreadsheet" />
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
              How to Run Loot in World of Warcraft Without a Spreadsheet
            </h1>
            <p className="text-lg text-foreground-secondary leading-relaxed">
              Every Classic guild starts with a spreadsheet. It works fine for the first month. Then someone pastes into the wrong cell, the formulas break, and the officer who built it is the only person who can fix it.
            </p>
            <div className="flex items-center gap-4 mt-6 text-sm text-foreground-muted">
              <span>By <a href="/about" className="text-foreground-secondary hover:text-foreground underline underline-offset-2 transition-colors">Zev</a>, creator of LootList+</span>
              <span>&middot;</span>
              <time dateTime="2026-05-07">May 7, 2026</time>
              <span>&middot;</span>
              <span>8 min read</span>
            </div>
          </header>

          {/* Content */}
          <div className="prose prose-invert prose-lg max-w-none [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-foreground [&_h2]:mt-12 [&_h2]:mb-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-foreground [&_h3]:mt-8 [&_h3]:mb-3 [&_p]:text-foreground-secondary [&_p]:leading-relaxed [&_p]:mb-4 [&_li]:text-foreground-secondary [&_li]:leading-relaxed [&_ul]:mb-4 [&_ol]:mb-4 [&_strong]:text-foreground [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-accent/80">
            <p>
              The spreadsheet era of WoW loot management lasted about 20 years, and for most of that time there was nothing better. Google Sheets was free, everyone could access it, and if you were willing to learn INDEX MATCH and conditional formatting, you could build something that mostly worked.
            </p>
            <p>
              When it broke, it broke at the worst possible time: right before a raid, right after a contested drop, or right when the officer who built it decided to take a break from the game.
            </p>

            <h2>Why Spreadsheets Break</h2>
            <p>
              Spreadsheets are great software. They just don&apos;t know anything about loot. Class restrictions, attendance windows and tie-breakers all have to be built by hand in a grid that doesn&apos;t know what a warrior is, and every workaround makes the next one harder.
            </p>

            <h3>One person holds it all up</h3>
            <p>
              The officer who builds the spreadsheet understands it. Nobody else does. The formulas reference other sheets, the macros are undocumented, and the conditional formatting logic was written at 2 AM after a six-hour prog night. When that officer takes a break, the spreadsheet becomes read-only. When they quit, it becomes a museum exhibit.
            </p>
            <p>
              This is a small version of the <a href="/blog/the-officer-burnout-problem-and-how-to-fix-it">officer burnout problem</a>. One person has the knowledge, so one person gets the work, and the guild is stuck if they leave.
            </p>

            <h3>No validation</h3>
            <p>
              A spreadsheet will let a raider rank a cloth item on their warrior. It will let someone paste 60 items into a 50-item list. It will let an officer type &quot;Thuderfury&quot; instead of &quot;Thunderfury&quot; and break the VLOOKUP chain. In a 25-person guild updating lists every week, those errors stack up.
            </p>

            <h3>No history</h3>
            <p>
              When a raider says &quot;I had that item ranked #3 last week,&quot; can you prove them wrong? Probably not. Google Sheets has version history, but good luck finding the exact cell change from four days ago across 25 tabs. You can see what the list says now. You can&apos;t easily see how it got there.
            </p>

            <h3>Attendance is a separate problem</h3>
            <p>
              Most loot spreadsheets leave attendance out. It lives in a different sheet, or a Discord bot, or the raid leader&apos;s head, so connecting it to loot priority means manual data entry every week. As we covered in <a href="/blog/why-attendance-tracking-matters-more-than-loot-rules">why attendance tracking matters more than loot rules</a>, your loot system is only as good as your attendance data. If the two live in different tools, one of them is always out of date.
            </p>
            <p>
              Across our data, <a href="/research/wow-classic-loot-systems-2026">84.8% of active guilds run attendance settings that differ from the defaults</a>, so a sheet you copy from another guild probably won&apos;t match your rules.
            </p>

            <h3>It doesn&apos;t scale</h3>
            <p>
              A 10-person spreadsheet is manageable. A 25-person spreadsheet with 50 items each, attendance records, point calculations, and historical loot data is a part-time job. The officer maintaining it spends more time fighting the tool than making loot decisions.
            </p>

            <h2>What Replaced the Spreadsheet</h2>
            <p>
              No single tool took over. Guilds moved to a mix of them, and each one handles its piece better than a grid of cells did.
            </p>

            <h3>In-game addons</h3>
            <p>
              Addons like Gargul handle the in-raid workflow: distributing loot, running soft reserves, tracking who got what during the run. They&apos;re good at that. They don&apos;t work out who should get priority, how attendance factors in, or what each raider wants.
            </p>

            <h3>Discord bots</h3>
            <p>
              Some guilds use Discord bots for loot wishlists and attendance tracking. They&apos;re fine for collecting the data, but then your attendance is in one bot, your loot lists are in another, and your scores are still in a spreadsheet connecting the two. You&apos;ve added tools and kept the spreadsheet.
            </p>

            <h3>Purpose-built loot management tools</h3>
            <p>
              Tools built for WoW guild loot already know item classifications, class restrictions, attendance windows, scoring formulas, and how a raid guild actually hands out loot. You don&apos;t have to teach them any of it.
            </p>

            <h2>What a Spreadsheet-Free Loot System Looks Like</h2>
            <p>
              Once you stop fighting the spreadsheet, a raid week goes like this:
            </p>

            <h3>Raiders manage their own lists</h3>
            <p>
              Nobody collects wishlists via DMs and pastes them into a sheet. Raiders log in and rank items themselves. The tool shows them what&apos;s available for their class, prevents invalid selections, and saves automatically. The officer reviews and approves.
            </p>

            <h3>Attendance is automatic</h3>
            <p>
              Attendance imports from your raid addon or gets marked in a few clicks. The tool calculates attendance percentages, handles excused absences, and factors the result into loot scores without anyone touching a formula.
            </p>

            <h3>Scores calculate themselves</h3>
            <p>
              Item ranking, attendance, seniority bonuses, trial penalties, and role modifiers are all computed from the rules your guild sets. When an item drops, you check the score board to see who&apos;s on top.
            </p>

            <h3>Loot decisions happen during the raid</h3>
            <p>
              With a <a href="/blog/loot-priority-lists-vs-loot-council">priority list system</a>, most loot is settled by the scores. The officer opens the item, sees the ranked candidates, and awards it. Edge cases get a quick council discussion. It takes about 30 seconds, where the spreadsheet lookup took 5 minutes.
            </p>

            <h3>History is built in</h3>
            <p>
              Every loot award, every list change, and every attendance record is logged with a timestamp and who did it. When a raider asks &quot;why didn&apos;t I get that item?&quot; you can open a score comparison that shows exactly how the numbers broke down.
            </p>

            <h2>The Migration Isn&apos;t as Hard as You Think</h2>
            <p>
              The biggest barrier to ditching the spreadsheet is the migration. &quot;We have six months of data in this sheet.&quot; Fair, but you won&apos;t use most of it. You need current rankings and recent attendance. Historical loot data is nice to have.
            </p>
            <p>
              A practical migration takes three weeks:
            </p>
            <ul>
              <li>
                <strong>Week 1:</strong> Set up the tool. Import your raid
                schedule and roster. Officers configure scoring rules to
                match (or improve on) your current system.
              </li>
              <li>
                <strong>Week 2:</strong> Raiders submit their loot lists
                in the new system. Run loot from the new tool while keeping
                the spreadsheet as a backup. Compare results.
              </li>
              <li>
                <strong>Week 3:</strong> If the numbers match and nobody
                is confused, retire the spreadsheet. If something&apos;s
                off, adjust the settings and run another parallel week.
              </li>
            </ul>
            <p>
              Most guilds find the migration lighter than expected once rosters and rules are set up. The spreadsheet can stay in the Discord pins.
            </p>

            <h2>Is It Worth Switching?</h2>
            <p>
              Spreadsheets were the best option for a long time, and they aren&apos;t anymore. One person holding all the knowledge, typos, attendance living somewhere else, and the weekly upkeep are all handled by tools built for this job. Most guilds still using one in 2026 are there because switching feels hard, and it isn&apos;t.
            </p>
            <p>
              <a href={APP_URL}>LootList+</a> handles loot lists, attendance tracking, score calculations, and loot history in one place. Raiders submit their own lists, attendance imports in a few clicks, and awarding an item takes seconds during the raid. If you want to switch, do it before your next tier starts.
            </p>
          </div>
        </div>
      </article>

      <BlogRelatedPosts currentSlug="how-to-run-loot-without-a-spreadsheet" />
      <LandingCTA />
      <LandingFooter />
    </main>
  )
}
