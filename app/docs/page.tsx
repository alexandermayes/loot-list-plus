import type { Metadata } from 'next'
import Link from 'next/link'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingCTA from '@/app/components/landing/LandingCTA'
import LandingFooter from '@/app/components/landing/LandingFooter'
import { glossaryTerms, helpCategories } from '@/lib/help-content'
import { DOCS_URL } from '@/lib/docs-meta'

const TITLE = 'LootList+ Docs: Loot Lists, Loot Score and Guild Setup'
const DESCRIPTION =
  'How LootList+ works for raiders and officers: ranking a loot list, how the Loot Score adds up, attendance, guild setup, the Master Sheet and Gargul.'

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: DOCS_URL },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: DOCS_URL,
    type: 'website',
  },
}

const breadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.getlootlist.com' },
    { '@type': 'ListItem', position: 2, name: 'Docs' },
  ],
}

export default function DocsIndex() {
  return (
    <main className="bg-background overflow-x-hidden" style={{ background: 'linear-gradient(180deg, #0f0e12 0%, #080808 40%)' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <LandingNav />

      <div className="relative pt-32 pb-20 px-6 md:px-12 lg:px-20">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-3">LootList+ Docs</h1>
          <p className="text-lg text-foreground-secondary mb-12">
            How to rank a loot list, read a Loot Score, track attendance and set up a guild.
          </p>

          {helpCategories.map((category) => (
            <section key={category.id} aria-labelledby={category.id} className="mb-12">
              <h2 id={category.id} className="text-2xl font-bold text-foreground mb-1">
                {category.title}
              </h2>
              <p className="text-foreground-secondary mb-4">{category.description}</p>
              <ul className="grid gap-x-8 sm:grid-cols-2">
                {category.articles.map((article) => (
                  <li key={article.slug} className="border-t border-border">
                    <Link href={`/docs/${article.slug}`} className="block py-4 group">
                      <span className="block font-semibold text-foreground group-hover:text-accent transition-colors">
                        {article.title}
                      </span>
                      <span className="block text-sm text-foreground-secondary mt-1">
                        {article.description}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <section aria-labelledby="glossary">
            <h2 id="glossary" className="text-2xl font-bold text-foreground mb-1">
              Glossary
            </h2>
            <p className="text-foreground-secondary mb-4">What the terms in LootList+ mean</p>
            <dl>
              {glossaryTerms.map((entry) => (
                <div key={entry.term} className="border-t border-border py-4">
                  <dt className="font-semibold text-foreground">
                    {entry.articleSlug ? (
                      <Link
                        href={`/docs/${entry.articleSlug}`}
                        className="underline underline-offset-4 decoration-border hover:text-accent transition-colors"
                      >
                        {entry.term}
                      </Link>
                    ) : (
                      entry.term
                    )}
                  </dt>
                  <dd className="text-sm text-foreground-secondary mt-1">{entry.definition}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>

      <LandingCTA />
      <LandingFooter />
    </main>
  )
}
