import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, isPublicPath, verifySession } from '@/lib/auth/session'

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  if (isPublicPath(pathname)) return NextResponse.next()
  const token = req.cookies.get(SESSION_COOKIE)?.value
  if (await verifySession(token, process.env.SESSION_SECRET, new Date())) return NextResponse.next()
  const url = req.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  url.searchParams.set('next', pathname + search)
  return NextResponse.redirect(url, 307)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
}
