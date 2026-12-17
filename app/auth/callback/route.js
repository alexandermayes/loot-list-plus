import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { isSafeNextPath, resolvePostAuthRedirect } from '@/lib/post-auth-redirect'

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = searchParams.get('next') ?? null

  if (code) {
    const cookieStore = await cookies()

    // Build the Supabase client with cookie handling that works with
    // NextResponse.redirect(). Using cookies() from next/headers alone
    // does not reliably forward set-cookie headers through a redirect
    // response. Instead, we track cookies ourselves and apply them to
    // the final redirect response.
    const cookiesToForward = []

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookiesToForward.push({ name, value, options })
              try {
                cookieStore.set(name, value, options)
              } catch {
                // Ignore — we'll apply via response below
              }
            })
          },
        },
      }
    )

    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error) {
      // Get the authenticated user
      const { data: { user } } = await supabase.auth.getUser()

      let redirectPath = resolvePostAuthRedirect({ next, hasMemberships: null })

      if (user) {
        // Check if user has any guild memberships via character system
        let hasMemberships = false
        let firstGuildId = null
        // A failed lookup is not "no guilds": leave the redirect as it was.
        let lookupFailed = false
        const { data: userCharacters, error: charactersError } = await supabase
          .from('characters')
          .select('id')
          .eq('user_id', user.id)

        if (charactersError) lookupFailed = true

        if (userCharacters && userCharacters.length > 0) {
          const characterIds = userCharacters.map(c => c.id)
          const { data: charMembership, error: membershipError } = await supabase
            .from('character_guild_memberships')
            .select('guild_id')
            .in('character_id', characterIds)
            .eq('is_active', true)
            .limit(1)
            .maybeSingle()

          if (membershipError) lookupFailed = true

          if (charMembership) {
            hasMemberships = true
            firstGuildId = charMembership.guild_id
          }
        }

        // If user has no guilds, redirect to guild selection (unless next
        // was the create-a-guild CTA, D-03)
        if (!hasMemberships) {
          if (!lookupFailed) {
            redirectPath = resolvePostAuthRedirect({ next, hasMemberships: false })
          }
        } else {
          // If user has guilds, ensure they have an active guild set
          const { data: existingActive, error: activeError } = await supabase
            .from('user_active_characters')
            .select('active_guild_id')
            .eq('user_id', user.id)
            .maybeSingle()

          if (!activeError && !existingActive?.active_guild_id && firstGuildId) {
            await supabase
              .from('user_active_characters')
              .upsert({
                user_id: user.id,
                active_guild_id: firstGuildId,
                updated_at: new Date().toISOString()
              })
          }
        }
      }

      // Apply auth cookies to the redirect response so the browser
      // receives the new session tokens alongside the 307.
      const response = NextResponse.redirect(`${origin}${redirectPath}`)
      for (const { name, value, options } of cookiesToForward) {
        response.cookies.set(name, value, options)
      }
      return response
    }
  }

  // Keep the destination, so a retry still ends at the invite or reserve link.
  const retryNext = isSafeNextPath(next) ? `&next=${encodeURIComponent(next)}` : ''
  return NextResponse.redirect(`${origin}/?error=auth_failed${retryNext}`)
}
