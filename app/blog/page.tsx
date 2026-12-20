import type { Metadata } from 'next'
import Link from 'next/link'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingCTA from '@/app/components/landing/LandingCTA'
import LandingFooter from '@/app/components/landing/LandingFooter'
import { Card } from '@/components/ui/card'

export const metadata: Metadata = {
  title: 'Blog: WoW Loot and Guild Guides',
  description:
    'Guides and tips for WoW guild management, loot systems, and raid organization.',
  alternates: {
    canonical: 'https://www.getlootlist.com/blog',
  },
  openGraph: {
    title: 'Blog | LootList+',
    description:
      'Guides and tips for WoW guild management, loot systems, and raid organization.',
    url: 'https://www.getlootlist.com/blog',
    type: 'website',
  },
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
    },
  ],
}

const posts = [
  {
    slug: 'guild-recruitment-guide-find-raiders-who-stay',
    title: 'Guild Recruitment Guide: How to Find Raiders Who Actually Stay',
    description:
      'Most guild recruitment fills seats with raiders who quit in 4 weeks. How to write a post that filters, run a trial, and build a roster that survives the tier.',
    date: 'May 21, 2026',
    readTime: '10 min read',
    tag: 'Guide',
  },
  {
    slug: 'how-to-handle-loot-drama-without-losing-raiders',
    title: 'How to Handle Loot Drama Without Losing Raiders',
    description:
      'Loot drama kills more guilds than bad mechanics. What causes it, how to answer the five most common disputes, and how to calm one down after it starts.',
    date: 'May 7, 2026',
    readTime: '9 min read',
    tag: 'Guide',
  },
  {
    slug: 'how-to-run-loot-without-a-spreadsheet',
    title: 'How to Run Loot in World of Warcraft Without a Spreadsheet',
    description:
      'Spreadsheets were the default for Classic loot tracking, but they break at scale. Why they break, what guilds use now, and a three-week plan to switch.',
    date: 'May 7, 2026',
    readTime: '8 min read',
    tag: 'Guide',
  },
  {
    slug: 'loot-priority-lists-vs-loot-council',
    title: 'Loot Priority Lists vs Loot Council: An Honest Comparison',
    description:
      'The two most popular loot systems in WoW. What each one does better, how each one fails, and when to use both.',
    date: 'April 28, 2026',
    readTime: '9 min read',
    tag: 'Guide',
  },
  {
    slug: 'the-officer-burnout-problem-and-how-to-fix-it',
    title: 'The Officer Burnout Problem (and How to Fix It)',
    description:
      'When a guild officer burns out, the guild often goes with them. Why it happens, the warning signs, and how to split the work so your officers last.',
    date: 'April 19, 2026',
    readTime: '8 min read',
    tag: 'Guide',
  },
  {
    slug: 'how-to-onboard-new-raiders-without-killing-morale',
    title: 'How to Onboard New Raiders Without Killing Morale',
    description:
      'New raiders quit in the first two weeks more than at any other point. A week-one plan for welcoming them, seating them, and running a trial they understand.',
    date: 'April 10, 2026',
    readTime: '8 min read',
    tag: 'Guide',
  },
  {
    slug: 'dkp-is-dead-what-classic-guilds-use-in-2026',
    title: 'DKP Is Dead: What Classic Guilds Use in 2026',
    description:
      'Most Classic guilds have moved off DKP. Where it breaks down, how loot council, EPGP, soft reserve and priority lists compare, and how to switch.',
    date: 'April 2, 2026',
    readTime: '8 min read',
    tag: 'Guide',
  },
  {
    slug: 'why-attendance-tracking-matters-more-than-loot-rules',
    title: 'Why Attendance Tracking Matters More Than Loot Rules',
    description:
      'Your loot system is only as good as your attendance data. Why tracking it matters more than which loot system you run, and how to do it every raid.',
    date: 'March 26, 2026',
    readTime: '7 min read',
    tag: 'Guide',
  },
  {
    slug: 'how-to-set-up-a-fair-loot-system-for-your-wow-guild',
    title: 'How to Set Up a Fair Loot System for Your WoW Guild',
    description:
      'Where DKP, EPGP, Loot Council, and Suicide Kings break down, and how to build a loot system your raiders trust.',
    date: 'March 23, 2026',
    readTime: '8 min read',
    tag: 'Guide',
  },
]

export default function BlogIndex() {
  return (
    <main className="bg-background overflow-x-hidden" style={{ background: 'linear-gradient(180deg, #0f0e12 0%, #080808 40%)' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <LandingNav />

      <section className="relative pt-32 pb-20 px-6 md:px-12 lg:px-20">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-3">
            Blog
          </h1>
          <p className="text-lg text-foreground-secondary mb-12">
            Guides and tips for WoW guild management, loot systems, and raid
            organization.
          </p>

          <div className="space-y-6">
            {posts.map((post) => (
              <Link
                key={post.slug}
                href={`/blog/${post.slug}`}
                className="block group"
              >
                <Card className="p-6 hover:border-accent/40 transition-colors">
                  <p className="text-sm font-medium text-accent mb-2">
                    {post.tag}
                  </p>
                  <h2 className="text-xl font-semibold text-foreground group-hover:text-accent transition-colors mb-2">
                    {post.title}
                  </h2>
                  <p className="text-foreground-secondary text-15 leading-relaxed mb-4">
                    {post.description}
                  </p>
                  <div className="flex items-center gap-4 text-sm text-foreground-muted">
                    <time>{post.date}</time>
                    <span>·</span>
                    <span>{post.readTime}</span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <LandingCTA />
      <LandingFooter />
    </main>
  )
}
