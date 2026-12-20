import type { Metadata } from 'next'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingHero from '@/app/components/landing/LandingHero'
import LandingBelowFold from '@/app/components/landing/LandingBelowFold'
import FloatingParticles from '@/app/components/landing/FloatingParticles'
import LandingMotionConfig from '@/app/components/landing/LandingMotionConfig'
import { updates } from '@/lib/updates-data'

function getRecentFeatures(): string {
  const features: string[] = []
  for (const entry of updates) {
    for (const item of entry.items) {
      if (item.category === 'feature') {
        features.push(item.title.replace(/^New blog post: /, ''))
        if (features.length >= 3) return `${features[0]}, ${features[1]}, and more`
      }
    }
  }
  if (features.length === 0) return 'See what\'s new'
  return features.join(', ')
}

export const metadata: Metadata = {
  title: { absolute: 'LootList+: Loot Lists, Attendance & Loot Scores for WoW Guilds' },
  description: 'Rank loot lists, track attendance, and see who has priority on each item for your World of Warcraft guild. Create your guild free with Discord.',
  alternates: {
    canonical: 'https://www.getlootlist.com',
  },
  openGraph: {
    title: 'LootList+ - Loot Management for World of Warcraft Guilds',
    description: 'LootList+ is loot management for World of Warcraft guilds. Raiders rank what they want, attendance counts, and everyone can see who is next for each item.',
    url: 'https://www.getlootlist.com',
    siteName: 'LootList+',
    locale: 'en_US',
    type: 'website',
    images: [{
      url: 'https://www.getlootlist.com/og-image.jpg',
      width: 2400,
      height: 1264,
      alt: 'LootList+ - Loot Management for World of Warcraft Guilds',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LootList+ - Loot Management for World of Warcraft Guilds',
    description: 'Loot management for World of Warcraft guilds. Raiders rank what they want, and everyone can see who is next for each item.',
    images: ['https://www.getlootlist.com/og-image.jpg'],
  },
}

export default function LandingPage() {
  return (
    <>
      <main className="relative bg-[#080808] overflow-x-hidden">
        <LandingMotionConfig>
          <FloatingParticles />
          <LandingNav />
          <LandingHero recentFeatures={getRecentFeatures()} />
          <LandingBelowFold />
        </LandingMotionConfig>
      </main>
    </>
  )
}
