import type { Metadata } from 'next'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingCTA from '@/app/components/landing/LandingCTA'
import LandingFooter from '@/app/components/landing/LandingFooter'
import BlogRelatedPosts from '@/app/components/landing/BlogRelatedPosts'
import BlogTracker from '@/app/components/landing/BlogTracker'

export const metadata: Metadata = {
  title:
    'DKP Is Dead: What Classic Guilds Use in 2026',
  description:
    "Most Classic guilds have moved off DKP. Where it breaks down, how loot council, EPGP, soft reserve and priority lists compare, and how to switch.",
  keywords: [
    'wow dkp',
    'dkp alternative',
    'wow classic loot system 2026',
    'wow classic loot council',
    'epgp vs dkp',
    'wow loot priority list',
    'wow guild loot system',
    'wow classic guild management',
    'loot list wow',
    'best wow loot system',
  ],
  alternates: {
    canonical:
      'https://www.getlootlist.com/blog/dkp-is-dead-what-classic-guilds-use-in-2026',
  },
  openGraph: {
    title: 'DKP Is Dead: What Classic Guilds Use in 2026',
    description:
      "Most Classic guilds have moved off DKP. Where it breaks down, and how loot council, EPGP, soft reserve and priority lists compare.",
    type: 'article',
    publishedTime: '2026-04-02T00:00:00Z',
    authors: ['LootList+'],
    url: 'https://www.getlootlist.com/blog/dkp-is-dead-what-classic-guilds-use-in-2026',
  },
}

const APP_URL = 'https://www.lootlistplus.com'

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: 'DKP Is Dead: What Classic Guilds Use in 2026',
  description:
    "Most Classic guilds have moved off DKP. Where it breaks down, how loot council, EPGP, soft reserve and priority lists compare, and how to switch.",
  datePublished: '2026-04-02T00:00:00Z',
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
      'https://www.getlootlist.com/blog/dkp-is-dead-what-classic-guilds-use-in-2026',
  },
  wordCount: 1800,
  articleSection: 'Guild Management',
  keywords: [
    'wow dkp',
    'dkp alternative',
    'wow classic loot system',
    'wow loot priority list',
    'wow guild loot system',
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
      name: 'DKP Is Dead: What Classic Guilds Use in 2026',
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
        <BlogTracker slug="dkp-is-dead-what-classic-guilds-use-in-2026" title="DKP Is Dead: What Classic Guilds Use in 2026" />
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
              DKP Is Dead: What Classic Guilds Use in 2026
            </h1>
            <p className="text-lg text-foreground-secondary leading-relaxed">
              DKP had a good run. It carried guilds through Molten Core, Black Temple, and every expansion in between. Classic guilds in 2026 have largely moved on.
            </p>
            <div className="flex items-center gap-4 mt-6 text-sm text-foreground-muted">
              <span>By <a href="/about" className="text-foreground-secondary hover:text-foreground underline underline-offset-2 transition-colors">Zev</a>, creator of LootList+</span>
              <span>&middot;</span>
              <time dateTime="2026-04-02">April 2, 2026</time>
              <span>&middot;</span>
              <span>8 min read</span>
            </div>
          </header>

          {/* Content */}
          <div className="prose prose-invert prose-lg max-w-none [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-foreground [&_h2]:mt-12 [&_h2]:mb-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-foreground [&_h3]:mt-8 [&_h3]:mb-3 [&_p]:text-foreground-secondary [&_p]:leading-relaxed [&_p]:mb-4 [&_li]:text-foreground-secondary [&_li]:leading-relaxed [&_ul]:mb-4 [&_ol]:mb-4 [&_strong]:text-foreground [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-accent/80">
            <p>
              If you&apos;re starting a Classic guild today and your first instinct is to set up DKP, look at the alternatives first. The problems it was designed to solve have better solutions now, and the problems it creates are still there.
            </p>

            <h2>What DKP Got Right</h2>
            <p>
              DKP gave guilds a way to reward consistent raiders over casual ones. You showed up, earned points, and spent them on loot. It was simple, everyone could see the numbers, and it beat anything that came before it.
            </p>
            <p>
              The idea behind it was right. A raider who shows up every Tuesday and Thursday for two months has earned something that a raider who appears for farm night shouldn&apos;t be able to roll over.
            </p>
            <p>
              DKP turned that into math, and math feels fair for a while.
            </p>

            <h2>Where DKP Falls Apart</h2>
            <p>
              The longer a guild runs DKP, the more its flaws show. By 2026, Classic guilds have seen these four often enough to know they come with the system.
            </p>

            <h3>Hoarding</h3>
            <p>
              The rational DKP strategy is to spend as little as possible. Raiders sit on their points for weeks or months waiting for their one bis item, letting upgrades rot or go to offspecs. That hurts your raid&apos;s progression, and the system pays them to do it.
            </p>

            <h3>Inflation</h3>
            <p>
              Points accumulate faster than they drain. Veterans build up pools of DKP that new recruits can never catch up to. Some guilds run periodic resets or decay, which create their own set of complaints and leave the cause in place.
            </p>

            <h3>The knowledge gap</h3>
            <p>
              Newer raiders don&apos;t always know what to spend on. They burn DKP on marginal upgrades while a veteran waits and snipes the trophy item. Punishing inexperience is a rough look when you&apos;re trying to build your roster.
            </p>

            <h3>Management overhead</h3>
            <p>
              Someone has to track every raid, every loot event, and every point adjustment. DKP bots and addons help, but they break, they lose data, and they still need an officer to babysit them. That officer could be leading the raid.
            </p>

            <h2>What Replaced DKP</h2>
            <p>
              No single system replaced DKP everywhere. Guilds have several options, and each one trades some transparency for flexibility or the other way around. These are the main ones Classic guilds are running in 2026.
            </p>

            <h3>Loot Council</h3>
            <p>
              This is the most popular system in competitive guilds. A panel of officers decides who gets each item based on performance, attendance, and upgrade value. It&apos;s flexible and generally produces good loot distribution.
            </p>
            <p>
              It&apos;s also only as good as your officers. Bias creeps in, even unintentionally, and raiders who can&apos;t see the reasoning get suspicious. &quot;Why did the GM&apos;s friend get the weapon over me?&quot; is a question that kills guilds, whether or not the answer is legitimate.
            </p>

            <h3>EPGP</h3>
            <p>
              Effort Points / Gear Points is a refinement of DKP that counts what you&apos;ve received as well as what you&apos;ve earned. Your priority is your EP divided by your GP, so spending on loot actually costs you priority. That fixes hoarding.
            </p>
            <p>
              EPGP is better than DKP in most ways, but it still has the management burden, and inflation still happens (just slower). The ratio math also confuses some raiders, which makes a point system harder to trust.
            </p>

            <h3>Soft Reserve</h3>
            <p>
              Each raider picks 1-2 items they want per raid. If the item drops, only reservers can roll on it. It takes very little work to run, so it&apos;s popular for pugs and casual guilds.
            </p>
            <p>
              For serious progression, soft reserve falls short. It doesn&apos;t reward attendance, doesn&apos;t consider upgrade value, and gives someone who shows up once a month the same chance as someone who&apos;s been there every week.
            </p>

            <h3>Priority lists (ranked loot lists)</h3>
            <p>
              This is the approach gaining the most traction. Each raider submits a ranked list of the items they want before the raid. When an item drops, it goes to the raider who ranked it highest on their list, weighted by attendance and other factors.
            </p>
            <p>
              That covers most of DKP&apos;s problems at once. Nobody hoards, because you declare your priorities in advance. Nothing inflates, because there are no points to accumulate. Newer raiders have to think about what they actually need before the first pull. And everyone can see the priority order, so there are fewer &quot;why did they get it&quot; arguments.
            </p>

            <h2>Why Priority Lists Are Winning</h2>
            <p>
              Rosters are smaller in 2026, expectations are higher, and raiders have less patience for systems that feel opaque or gameable.
            </p>
            <p>
              Across active guilds,{' '}
              <a href="/research/wow-classic-loot-systems-2026">
                29.5% of awarded items go to a top-priority-bracket rank
              </a>
              , exactly the kind of pick priority lists are built to protect.
            </p>
            <p>
              What changes when a guild runs them:
            </p>
            <ul>
              <li>
                <strong>Raiders think about gear before raid night.</strong> You get fewer impulse rolls and fewer &quot;wait, that&apos;s actually bis for me&quot; moments, and loot goes out faster during the raid.
              </li>
              <li>
                <strong>Attendance matters without points.</strong> When your attendance multiplies your list ranking, showing up consistently improves your position directly, with nothing to hoard.
              </li>
              <li>
                <strong>The math is visible.</strong> Everyone can see where they stand before the item drops, which heads off most loot drama.
              </li>
              <li>
                <strong>Officers spend less time on loot.</strong> There are no points to track per raid and no council debate per item once it&apos;s set up.
              </li>
            </ul>

            <h2>What the Best Guilds Get Right</h2>
            <p>
              The guilds that don&apos;t have loot problems tend to share a few traits, whichever system they run:
            </p>
            <ol>
              <li>
                <strong>Rules are public before they matter.</strong> Every raider knows how loot works before they join, so nobody learns the rules by losing a roll.
              </li>
              <li>
                <strong>Raiders can check the data.</strong> That means attendance records, loot history, and priority scores. If a raider can&apos;t check the numbers themselves, the system doesn&apos;t feel fair, no matter how fair it actually is.
              </li>
              <li>
                <strong>Attendance counts for a lot.</strong> Every good loot system weights it heavily, even though the method differs.
              </li>
              <li>
                <strong>The system is automated.</strong> Manual tracking breaks down. The officer who was running the spreadsheet quits the game, and suddenly the guild has no loot data from the last three weeks.
              </li>
            </ol>

            <h2>Making the Switch</h2>
            <p>
              If your guild is still running DKP and you&apos;re seeing the hoarding and inflation problems, you don&apos;t need to blow everything up overnight. Here&apos;s the order I&apos;d do it in:
            </p>
            <ol>
              <li>
                <strong>Say it out loud.</strong> If your officers are already talking about DKP issues, bring the conversation to the guild. Raiders respect that more than pretending the system is fine.
              </li>
              <li>
                <strong>Trial the new system for one raid tier.</strong> A clean
                reset at the start of a new tier is the natural time to change
                loot systems. Everyone starts fresh, which removes the
                &quot;but I had 500 DKP saved&quot; objections.
              </li>
              <li>
                <strong>Use a tool built for it.</strong> If you move to a new system and run it from a spreadsheet, you&apos;ve rebuilt the same overhead. <a href={APP_URL}>LootList+</a> handles priority lists, attendance tracking, and score calculation in one place, so it&apos;s less work than what you had before.
              </li>
              <li>
                <strong>Give it a full tier before judging.</strong> Any loot system feels weird for the first few weeks. After 6-8 weeks, ask whether your raiders feel the system is fair and whether your officers are burning out maintaining it.
              </li>
            </ol>

            <h2>What I&apos;d Pick Today</h2>
            <p>
              DKP was a smart solution to a 2004 problem, and its main idea still holds: reward the people who show up.
            </p>
            <p>
              If you&apos;re building or rebuilding a loot system today, write down what you want from it first. Can raiders see why an item went where it did? Does showing up get you gear? How many officer hours does it cost? Then pick the system that gets you there with the least friction.
            </p>
            <p>
              For most Classic guilds in 2026, that&apos;s a priority list system backed by automated attendance tracking, because it solves the problems that DKP couldn&apos;t.
            </p>
            <p>
              <a href={APP_URL}>LootList+</a> gives your guild priority lists, attendance tracking, and scores every raider can check. If you&apos;re moving off DKP, set it up before your next raid tier.
            </p>
          </div>
        </div>
      </article>

      <BlogRelatedPosts currentSlug="dkp-is-dead-what-classic-guilds-use-in-2026" />
      <LandingCTA />
      <LandingFooter />
    </main>
  )
}
