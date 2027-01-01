import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import LandingNav from '@/app/components/landing/LandingNav'
import LandingCTA from '@/app/components/landing/LandingCTA'
import LandingFooter from '@/app/components/landing/LandingFooter'
import { findArticle, getAllArticles } from '@/lib/help-content'
import { renderHelpMarkdown } from '@/lib/help-markdown'
import { DOCS_URL, docsMetaDescription } from '@/lib/docs-meta'

// Public, indexable copy of the help center. The in-app version at /help
// sits behind sign-in, so search engines never saw these articles. Both
// render lib/help-content.ts, and only this one is meant to be indexed.

interface DocsArticleProps {
  params: Promise<{ slug: string }>
}

// Every article is known at build time; anything else is a 404.
export const dynamicParams = false

export function generateStaticParams() {
  return getAllArticles().map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }: DocsArticleProps): Promise<Metadata> {
  const { slug } = await params
  const found = findArticle(slug)
  if (!found) return {}
  const title = `${found.article.title} | LootList+ Docs`
  const description = docsMetaDescription(found.article)
  const url = `${DOCS_URL}/${slug}`
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'article' },
  }
}

export default async function DocsArticle({ params }: DocsArticleProps) {
  const { slug } = await params
  const found = findArticle(slug)
  if (!found) notFound()
  const { article, category } = found
  const others = category.articles.filter((other) => other.slug !== slug)

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.getlootlist.com' },
      { '@type': 'ListItem', position: 2, name: 'Docs', item: DOCS_URL },
      { '@type': 'ListItem', position: 3, name: article.title },
    ],
  }

  return (
    <main className="bg-background overflow-x-hidden" style={{ background: 'linear-gradient(180deg, #0f0e12 0%, #080808 40%)' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <LandingNav />

      <div className="relative pt-32 pb-20 px-6 md:px-12 lg:px-20">
        <div className="max-w-3xl mx-auto">
          <nav aria-label="Breadcrumb" className="mb-8 text-sm text-foreground-secondary">
            <Link href="/docs" className="hover:text-foreground transition-colors">
              Docs
            </Link>
            <span className="mx-2 text-foreground-muted">/</span>
            <Link href={`/docs#${category.id}`} className="hover:text-foreground transition-colors">
              {category.title}
            </Link>
          </nav>

          <article>{renderHelpMarkdown(article.content)}</article>

          <nav aria-labelledby="more-docs" className="mt-16">
            <h2 id="more-docs" className="text-xl font-semibold text-foreground mb-4">
              More in {category.title}
            </h2>
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {others.map((other) => (
                <li key={other.slug} className="border-t border-border">
                  <Link
                    href={`/docs/${other.slug}`}
                    className="block py-3 text-foreground-secondary hover:text-accent transition-colors"
                  >
                    {other.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      <LandingCTA />
      <LandingFooter />
    </main>
  )
}
