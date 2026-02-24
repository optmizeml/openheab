/**
 * Single source of truth for app base URL. No guessing; resolution order only.
 * Use for smoke scripts, cron callbacks, and any place that needs BASE_URL.
 */

/**
 * Resolution order:
 * a) process.env.APP_URL
 * b) process.env.NEXT_PUBLIC_APP_URL
 * c) process.env.VERCEL_URL (prepend https://)
 * d) default "http://localhost:3000"
 * Result is always without trailing slash.
 */
export function getBaseUrl(): string {
  const raw =
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null) ??
    'http://localhost:3000'
  return raw.replace(/\/+$/, '')
}
