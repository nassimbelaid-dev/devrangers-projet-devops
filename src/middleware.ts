import { NextResponse } from "next/server"

import type { NextRequest } from "next/server"

import {
  ensureLocalizedPathname,
  getLocaleFromPathname,
  getPreferredLocale,
} from "@/lib/i18n"

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (!getLocaleFromPathname(pathname)) {
    const locale = getPreferredLocale(request)
    const destination = ensureLocalizedPathname(pathname, locale)
    return NextResponse.redirect(
      new URL(destination + request.nextUrl.search, request.url)
    )
  }

  const headers = new Headers(request.headers)
  headers.set("x-comite-page", pathname + request.nextUrl.search)
  return NextResponse.next({ request: { headers } })
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|images|docs).*)",
  ],
}
