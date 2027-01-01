import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import DocsIndex, { metadata as indexMetadata } from '../page'
import DocsArticle, { generateMetadata, generateStaticParams } from '../[slug]/page'
import { getAllArticles, glossaryTerms } from '@/lib/help-content'
import { docDate } from '@/lib/content-dates'
import { isPublicPathname } from '@/lib/public-routes'
import robots from '@/app/robots'

beforeAll(() => {
  // jsdom has neither; the landing nav, CTA and footer call them.
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  if (!('IntersectionObserver' in window)) {
    class MockIntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
  }
})

vi.mock('@/utils/analytics/client', () => ({
  trackClientEvent: () => {},
  trackMarketingPageView: () => {},
  trackMarketingCta: () => {},
  getFirstTouchLandingPage: () => null,
}))

const articles = getAllArticles()
const propsFor = (slug: string) => ({ params: Promise.resolve({ slug }) })

describe('public docs', () => {
  it('links every article from the index', () => {
    const { container } = render(<DocsIndex />)
    const hrefs = new Set(Array.from(container.querySelectorAll('a'), (a) => a.getAttribute('href')))
    for (const { slug } of articles) expect(hrefs, slug).toContain(`/docs/${slug}`)
  })

  it('has no glossary link to an article that does not exist', () => {
    const slugs = new Set(articles.map(({ slug }) => slug))
    for (const { term, articleSlug } of glossaryTerms) {
      if (articleSlug) expect(slugs.has(articleSlug), term).toBe(true)
    }
  })

  it('builds, dates and opens every article to signed-out visitors', () => {
    expect(generateStaticParams().map(({ slug }) => slug)).toEqual(articles.map(({ slug }) => slug))
    for (const { slug } of articles) {
      expect(docDate(slug)).toBeInstanceOf(Date)
      expect(isPublicPathname(`/docs/${slug}`)).toBe(true)
    }
  })

  it('renders every article with one h1 matching its title', async () => {
    for (const { slug, title } of articles) {
      const { unmount } = render(await DocsArticle(propsFor(slug)))
      const headings = screen.getAllByRole('heading', { level: 1 })
      expect(headings, slug).toHaveLength(1)
      expect(headings[0], slug).toHaveTextContent(title)
      unmount()
    }
  })

  it('gives every article its own title, snippet and canonical', async () => {
    const all = await Promise.all(articles.map(({ slug }) => generateMetadata(propsFor(slug))))
    all.forEach((meta, i) => {
      expect(meta.alternates?.canonical).toBe(`https://www.getlootlist.com/docs/${articles[i].slug}`)
      expect(meta.description?.length).toBeLessThanOrEqual(155)
      expect(meta.description).not.toMatch(/[*`#]/)
      expect(meta.robots).toBeUndefined()
    })
    expect(new Set(all.map((meta) => JSON.stringify(meta.title))).size).toBe(articles.length)
    expect(new Set(all.map((meta) => meta.description)).size).toBe(articles.length)
    expect(indexMetadata.alternates?.canonical).toBe('https://www.getlootlist.com/docs')
  })

  it('is not blocked by any robots.txt rule', () => {
    const rules = [robots().rules].flat()
    const blocked = rules.flatMap((rule) => [rule.disallow ?? []].flat())
    expect(blocked.filter((path) => '/docs/welcome'.startsWith(path))).toEqual([])
  })

  it('404s on an unknown article', async () => {
    await expect(DocsArticle(propsFor('not-a-real-article'))).rejects.toThrow()
  })

  it('keeps bullets under a numbered step as a list', async () => {
    render(await DocsArticle(propsFor('creating-a-character')))
    const item = screen.getAllByRole('listitem').find((li) => li.textContent?.startsWith('Name - '))
    expect(item).toBeDefined()
  })
})

describe('marketing nav', () => {
  it('uses real links for the logo and every section, so crawlers can follow them', () => {
    render(<DocsIndex />)
    const nav = within(screen.getByRole('banner'))
    expect(nav.getByRole('link', { name: 'LootList+ home' })).toHaveAttribute('href', '/')
    expect(nav.getByRole('link', { name: 'Features' })).toHaveAttribute('href', '/#features')
    expect(nav.getByRole('link', { name: 'How it works' })).toHaveAttribute('href', '/#how-it-works')
    expect(nav.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs')
  })
})
