/**
 * Central HTTP fetcher for use in components and server code.
 * Use this instead of global fetch so tests can mock it via vi.mock('@/lib/http/fetcher').
 */

export type Fetcher = typeof fetch

export async function fetcher(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  return fetch(input, init)
}
