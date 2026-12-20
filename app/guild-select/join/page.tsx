'use client'

import { useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { LoadingSpinner } from '@/components/ui/loading-spinner'

// A redirect: the next screen's shape isn't known here, so a spinner, not bones
function RedirectSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center p-8">
      <LoadingSpinner />
    </div>
  )
}

export default function JoinGuildPage() {
  return (
    <Suspense fallback={<RedirectSpinner />}>
      <JoinGuildRedirect />
    </Suspense>
  )
}

/**
 * This page redirects to the login page with the invite code preserved.
 * The login page handles both authenticated and unauthenticated invite flows via a modal.
 * Without a code there is nothing to come back to: the login page would send a
 * signed-in visitor straight here again.
 */
function JoinGuildRedirect() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const code = searchParams.get('code')
    router.replace(code ? `/?next=${encodeURIComponent(`/guild-select/join?code=${code}`)}` : '/')
  }, [])

  return <RedirectSpinner />
}
