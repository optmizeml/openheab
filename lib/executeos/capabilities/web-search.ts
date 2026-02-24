/**
 * Web Search Capability
 * 
 * Real-time web search using search provider API
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { emitEvent } from '../engine'

export interface SearchProvider {
  search(query: string, options?: { recency?: string; domains?: string[] }): Promise<SearchResult>
}

export interface SearchResult {
  results: Array<{
    title: string
    url: string
    snippet: string
    publishedDate?: string
  }>
  citations: string[]
  keyFacts: string[]
  query: string
}

// Default implementation using SerpAPI or similar
class DefaultSearchProvider implements SearchProvider {
  private apiKey: string
  private baseUrl = 'https://serpapi.com/search'

  constructor() {
    this.apiKey = process.env.SERPAPI_API_KEY || process.env.SEARCH_API_KEY || ''
  }

  async search(query: string, options?: { recency?: string; domains?: string[] }): Promise<SearchResult> {
    if (!this.apiKey) {
      throw new Error('Search API key not configured. Set SERPAPI_API_KEY or SEARCH_API_KEY environment variable.')
    }

    const params = new URLSearchParams({
      q: query,
      api_key: this.apiKey,
      engine: 'google',
    })

    if (options?.recency) {
      params.append('tbs', `qdr:${options.recency}`) // d=day, w=week, m=month, y=year
    }

    const response = await fetch(`${this.baseUrl}?${params.toString()}`)
    if (!response.ok) {
      throw new Error(`Search API error: ${response.statusText}`)
    }

    const data = await response.json()

    const results = (data.organic_results || []).slice(0, 10).map((result: any) => ({
      title: result.title,
      url: result.link,
      snippet: result.snippet,
      publishedDate: result.date,
    }))

    const citations = results.map((r: any) => r.url)
    const keyFacts = this.extractKeyFacts(data.answer_box || data.knowledge_graph || {})

    return {
      results,
      citations,
      keyFacts,
      query,
    }
  }

  private extractKeyFacts(data: any): string[] {
    const facts: string[] = []

    if (data.answer) {
      facts.push(data.answer)
    }

    if (data.description) {
      facts.push(data.description)
    }

    if (data.type && data.name) {
      facts.push(`${data.name} (${data.type})`)
    }

    return facts
  }
}

let searchProvider: SearchProvider | null = null

function getSearchProvider(): SearchProvider {
  if (!searchProvider) {
    searchProvider = new DefaultSearchProvider()
  }
  return searchProvider
}

export const webSearch = defineCapability({
  id: 'web.search',
  description: 'Search the web for up-to-date information',
  inputSchema: z.object({
    query: z.string(),
    recency: z.enum(['d', 'w', 'm', 'y']).optional(), // day, week, month, year
    domains: z.array(z.string()).optional(), // Limit to specific domains
  }),
  outputSchema: z.object({
    results: z.array(z.object({
      title: z.string(),
      url: z.string(),
      snippet: z.string(),
      publishedDate: z.string().optional(),
    })),
    citations: z.array(z.string()),
    keyFacts: z.array(z.string()),
    query: z.string(),
  }),
  riskLevel: 'low',
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const apiKey = process.env.SERPAPI_API_KEY || process.env.SEARCH_API_KEY
    if (!apiKey) {
      return {
        allowed: false,
        reason: 'Search API key not configured. Set SERPAPI_API_KEY or SEARCH_API_KEY environment variable.',
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: 'Search the web',
      description: `Searching for: "${input.query}"`,
      riskLevel: 'low',
      actionType: 'web_search',
    }
  },

  async execute(context: CapabilityExecutionContext, input: {
    query: string
    recency?: 'd' | 'w' | 'm' | 'y'
    domains?: string[]
  }): Promise<{
    results: Array<{ title: string; url: string; snippet: string; publishedDate?: string }>
    citations: string[]
    keyFacts: string[]
    query: string
  }> {
    const provider = getSearchProvider()
    const result = await provider.search(input.query, {
      recency: input.recency,
      domains: input.domains,
    })

    // Emit event
    await emitEvent(context.runId, context.goalId, {
      kind: 'info',
      message: `Web search completed for: ${input.query}`,
      data: {
        query: input.query,
        resultCount: result.results.length,
      },
    }, context.userId)

    return result
  },

  async audit(context: CapabilityExecutionContext, input: any, output: any): Promise<AuditEntry> {
    return {
      capabilityId: 'web.search',
      actionType: 'capability_executed',
      params: { query: input.query },
      result: {
        resultCount: output.results.length,
        citations: output.citations.length,
      },
      riskLevel: 'low',
      executionTimeMs: 0,
    }
  },

  idempotencyKey(context: CapabilityExecutionContext, input: any): string {
    return `web_search_${input.query}_${context.userId}`
  },
})
