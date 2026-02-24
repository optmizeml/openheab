/**
 * Fetch Mock Helper
 * 
 * Provides consistent fetch mocks for tests
 */

import { vi } from 'vitest'

export interface FetchMockResponse {
  url: string | RegExp
  method?: string
  response: Response | (() => Response) | any
  status?: number
  headers?: Record<string, string>
}

export function setupFetchMock(responses: FetchMockResponse[]) {
  const globalFetch = globalThis.fetch

  globalThis.fetch = vi.fn().mockImplementation(async (url: string | URL, init?: RequestInit) => {
    const urlString = typeof url === 'string' ? url : url.toString()
    const method = init?.method || 'GET'

    for (const mock of responses) {
      const urlMatches = typeof mock.url === 'string'
        ? urlString.includes(mock.url)
        : mock.url.test(urlString)
      
      const methodMatches = !mock.method || mock.method === method

      if (urlMatches && methodMatches) {
        if (typeof mock.response === 'function') {
          return mock.response()
        }
        
        if (mock.response instanceof Response) {
          return mock.response
        }

        return new Response(JSON.stringify(mock.response), {
          status: mock.status || 200,
          headers: {
            'Content-Type': 'application/json',
            ...mock.headers,
          },
        })
      }
    }

    // Default: return 404
    return new Response(JSON.stringify({ error: 'Not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    })
  })

  return {
    restore: () => {
      globalThis.fetch = globalFetch
    },
  }
}
