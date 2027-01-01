import { AppPageSkeleton } from '@/components/ui/skeletons'

// The fallback for a route without its own loading.tsx (the redirect-only
// pages). Neutral on purpose: it looks like no page in particular.
export default function Loading() {
  return <AppPageSkeleton />
}
