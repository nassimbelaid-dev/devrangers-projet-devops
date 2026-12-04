export function signInPath(locale: string, next: string) {
  return `/${locale}/sign-in?next=${encodeURIComponent(next)}`
}

export function signInDestination(locale: string, next: string | null) {
  const home = `/${locale}/dashboards/analytics`
  if (
    !next?.startsWith(`/${locale}/`) ||
    /[\\\u0000-\u001f\u007f]/.test(next)
  ) {
    return home
  }
  const origin = "http://localhost"
  const url = new URL(next, origin)
  if (
    url.origin !== origin ||
    !url.pathname.startsWith(`/${locale}/`) ||
    /^\/[^/]+\/sign-in(?:\/|$)/i.test(url.pathname)
  ) {
    return home
  }
  return `${url.pathname}${url.search}${url.hash}`
}
