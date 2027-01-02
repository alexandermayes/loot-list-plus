import type { Metadata } from 'next'
import Link from 'next/link'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingFooter from '@/app/components/landing/LandingFooter'
import { PaintedArt } from '@/components/ui/painted-art'

const APP_URL = 'https://www.lootlistplus.com'

export const metadata: Metadata = {
  title: { absolute: 'LootList+ Pricing: Free Core Plan and $4.99 Premium' },
  description:
    'Run ranked loot lists, attendance, and item priority free. Premium adds raid teams, reserve runs, and Discord bot lookups for $4.99/month.',
  alternates: {
    canonical: 'https://www.getlootlist.com/pricing',
  },
}

const FREE_FEATURES = [
  'Ranked loot lists for every raider',
  'A Loot Score for every raider on every item',
  'Attendance tracking and score weighting',
  'Bad-luck protection and configurable modifiers',
  'Loot history, submissions, and Master Sheet',
  'Discord announcements and raid-tool workflows',
  'WoW Forever and WoW Classic, from Classic Era through Mists of Pandaria',
]

const PREMIUM_FEATURES = [
  'Multiple raid teams',
  'Separate schedules, attendance, and loot views per team',
  'Officer activity feed for loot awards, roster changes, and settings',
  'Reserve runs for pugs and one-off raids',
  'Discord bot lookups with /score and /priority',
  'An API for your loot history, for your own website or spreadsheet',
  'One subscription for the entire guild',
]

const FAQ = [
  {
    q: 'Is LootList+ actually free?',
    a: 'Yes. The core system for loot lists, attendance, priority scores, and raid distribution is available without a subscription. Premium adds multi-team support, the officer activity feed, reserve runs, Discord bot lookups, and the loot history API.',
  },
  {
    q: 'Does every officer or raider pay?',
    a: 'No. Premium is one subscription for the entire guild.',
  },
  {
    q: 'Can we start free and upgrade later?',
    a: 'Yes. Set up the guild on the free plan, then upgrade from the sidebar or Guild Settings when you need Premium features.',
  },
  {
    q: 'How much is the annual plan?',
    a: 'Premium is $39 per year for the whole guild, compared with $4.99 month to month.',
  },
]

const cardGradient = 'linear-gradient(190deg, rgb(12, 11, 14) 15%, rgb(23, 21, 27) 83%)'
const premiumGradient = 'linear-gradient(200deg, rgb(46, 42, 53) 15%, rgb(80, 73, 95) 83%)'

export default function PricingPage() {
  return (
    <main className="relative bg-[#080808] overflow-x-hidden min-h-screen">
      <LandingNav />

      <div className="max-w-4xl mx-auto px-6 md:px-12 pt-16 md:pt-24 pb-20">
        <header className="text-center mb-12 md:mb-16">
          <h1 className="font-poppins font-bold text-32 md:text-48 leading-[1.05] text-balance text-white mb-4">
            One price covers the whole{' '}
            <span className="whitespace-nowrap">
              <span className="font-wow text-shimmer-gold text-[1.1em] leading-none">guild</span>.
            </span>
          </h1>
          <p className="font-poppins text-16 text-[#bababa] leading-relaxed max-w-2xl mx-auto">
            The core loot system is free. Upgrade when you need multiple raid teams, reserve runs, or the officer activity feed.
          </p>
          <p className="font-poppins text-16 text-[#bababa] leading-relaxed max-w-2xl mx-auto mt-3">
            Across our data, <a href="/research/wow-classic-loot-systems-2026" className="text-white underline hover:text-[#9940ec] transition-colors">the median loot list runs 18 items long</a>.
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {/* Free */}
          <div
            className="flex flex-col gap-5 rounded-[20px] md:rounded-[28px] p-8 md:p-10"
            style={{ backgroundImage: cardGradient }}
          >
            <p className="font-poppins font-semibold text-14 uppercase tracking-wide text-[#bababa]">Free</p>
            <div className="flex items-baseline gap-2">
              <span className="font-poppins font-bold text-56 leading-none text-white">$0</span>
            </div>
            <p className="font-poppins font-medium text-14 text-[#bababa]">
              For guilds running one raid team.
            </p>
            <ul className="flex flex-col gap-2">
              {FREE_FEATURES.map((item) => (
                <li key={item} className="flex items-start gap-2 font-poppins font-medium text-14 text-white">
                  <span className="text-[#9940ec] shrink-0">✦</span> {item}
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-2">
              <a
                href={APP_URL}
                className="inline-flex items-center justify-center px-5 py-3 rounded-[60px] bg-white font-poppins font-semibold text-16 text-black no-underline hover:bg-white/90 transition-colors"
              >
                Create your guild free
              </a>
            </div>
          </div>

          {/* Premium */}
          <div
            className="relative flex flex-col gap-5 rounded-[20px] md:rounded-[28px] p-8 md:p-10 border border-[#ff8000]/40"
            style={{ backgroundImage: premiumGradient }}
          >
            <PaintedArt name="forge" sizes="200px" className="pointer-events-none absolute -top-[108px] right-6 hidden h-[150px] w-auto lg:block" />
            <p className="font-poppins font-semibold text-14 uppercase tracking-wide text-[#ff8000]">Premium</p>
            <div className="flex items-baseline gap-2">
              <span className="font-poppins font-bold text-40 leading-none text-white">$4.99</span>
              <span className="font-poppins font-medium text-16 text-[#bababa]">/month or $39/year</span>
            </div>
            <p className="font-poppins font-medium text-14 text-[#bababa]">
              For guilds running multiple teams, or officers who want to see every change.
            </p>
            <p className="font-poppins font-semibold text-13 text-white">Everything in Free, plus</p>
            <ul className="flex flex-col gap-2">
              {PREMIUM_FEATURES.map((item) => (
                <li key={item} className="flex items-start gap-2 font-poppins font-medium text-14 text-white">
                  <span className="text-[#ff8000] shrink-0">✦</span> {item}
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-2">
              <Link
                href="/premium"
                className="inline-flex items-center justify-center px-5 py-3 rounded-[60px] bg-[#121218] border border-[#383838] font-poppins font-semibold text-16 text-white no-underline hover:bg-[#1a1a22] transition-colors"
              >
                Start free trial
              </Link>
            </div>
          </div>
        </div>

        {/* FAQ */}
        <section className="mt-16 md:mt-20">
          <h2 className="font-poppins font-bold text-24 md:text-28 text-white mb-8">Pricing FAQ</h2>
          <div className="space-y-8">
            {FAQ.map(({ q, a }) => (
              <div key={q}>
                <h3 className="font-poppins font-semibold text-16 text-white mb-2">{q}</h3>
                <p className="font-poppins text-15 text-[#bababa] leading-relaxed prose-measure">{a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <LandingFooter />
    </main>
  )
}
