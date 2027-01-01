import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Reached from email links or by someone who can't log in — must stay public
// even though the matcher below otherwise covers all of /api/:path*.
// /api/cron/ is called by scheduled jobs without a session; those routes
// check CRON_SECRET themselves (lib/auth/cronSecret.ts).
export const PUBLIC_PATHS = ['/login', '/api/unsubscribe', '/api/auth/forgot-password', '/api/auth/reset-password', '/api/cron/']

export async function proxy(request: NextRequest) {
  if (PUBLIC_PATHS.some((path) => request.nextUrl.pathname.startsWith(path))) {
    return NextResponse.next()
  }

  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }
  return response
}

export const config = { matcher: ['/overview/:path*', '/planner/:path*', '/orders/:path*', '/customers/:path*', '/email-log/:path*', '/finance/:path*', '/api/:path*'] }
