import type { HelpArticle } from '@/lib/help-content'

export const DOCS_URL = 'https://www.getlootlist.com/docs'

const MAX_DESCRIPTION = 155

/** First plain paragraph of an article, with the markdown marks removed. */
function firstParagraph(content: string): string {
  const line = content
    .split('\n')
    .map((raw) => raw.trim())
    .find((text) => text && !/^(#|-\s|\d+\.\s|```|`)/.test(text))
  return (line ?? '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`]/g, '')
}

/**
 * Search snippet for a docs article. The help center's own descriptions are
 * a few words long, too short for a search result, so this adds the article's
 * opening paragraph and cuts at a word.
 */
export function docsMetaDescription(article: HelpArticle): string {
  const full = `${article.description}. ${firstParagraph(article.content)}`.trim()
  if (full.length <= MAX_DESCRIPTION) return full
  const cut = full.slice(0, MAX_DESCRIPTION - 3)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,.:;]$/, '')}...`
}
