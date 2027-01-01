// Ported from gridwatch (MIT, © 2026 Faesel Saeed).

export function contentSecurityPolicy(development: boolean): string {
  // Vite's dev server needs inline script, eval and a web socket for hot reload.
  const script = development ? "'self' 'unsafe-inline' 'unsafe-eval'" : "'self'"
  const connect = development ? "'self' ws:" : "'self'"
  return [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
    `connect-src ${connect}`,
    "img-src 'self' data:",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
}

const parse = (url: string): URL | null => (URL.canParse(url) ? new URL(url) : null)

/** The window may only ever show the app: the dev server's pages, or the built page itself. */
export function isAllowedNavigation(url: string, appUrl?: string): boolean {
  const target = parse(url)
  const app = appUrl ? parse(appUrl) : null
  if (!target || !app || target.protocol !== app.protocol) return false
  return app.protocol === 'file:' ? target.pathname === app.pathname : target.host === app.host
}

export const isAllowedExternal = (url: string): boolean => parse(url)?.protocol === 'https:'
