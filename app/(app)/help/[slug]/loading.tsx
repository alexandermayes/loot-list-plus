import { HelpArticlePageSkeleton } from '@/components/ui/skeletons'
import { helpCategories } from '@/lib/help-content'

// The sidebar is as tall as the real one: one group per help category, one
// row per article. Same skeleton as the article page's own first render.
const sidebarGroups = helpCategories.map(category => category.articles.length)

export default function Loading() {
  return <HelpArticlePageSkeleton sidebarGroups={sidebarGroups} />
}
