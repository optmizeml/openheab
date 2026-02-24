# Real Web Search Capability

## Overview

Integrated real-time web search using search provider API (SerpAPI or similar).

## Configuration

### Environment Variables

```bash
# Option 1: SerpAPI
SERPAPI_API_KEY=your_serpapi_key

# Option 2: Generic search API
SEARCH_API_KEY=your_search_api_key
```

## Capability

**File**: `lib/executeos/capabilities/web-search.ts`

**ID**: `web.search`

### Input Schema

```typescript
{
  query: string // Search query
  recency?: 'd' | 'w' | 'm' | 'y' // day, week, month, year
  domains?: string[] // Limit to specific domains
}
```

### Output Schema

```typescript
{
  results: Array<{
    title: string
    url: string
    snippet: string
    publishedDate?: string
  }>
  citations: string[] // URLs for citations
  keyFacts: string[] // Extracted key facts
  query: string
}
```

## Usage

### In Router/Planner

Router/planner uses search when:
- Task requires up-to-date information
- Prospecting/lead discovery
- Competitor research
- Fact-checking

### Example

```typescript
import { webSearch } from '@/lib/executeos/capabilities/web-search'

const result = await webSearch.execute(context, {
  query: 'latest AI trends 2024',
  recency: 'm', // Last month
})

// result.results: Array of search results
// result.citations: Array of URLs
// result.keyFacts: Extracted facts
```

## Integration

### In Conversation Handler

```typescript
// When task requires current information
if (requiresCurrentInfo(routerOutput)) {
  const searchResult = await webSearch.execute(context, {
    query: extractSearchQuery(message),
    recency: 'w', // Last week
  })
  
  // Use search results in response
  const enhancedContext = {
    ...context,
    searchResults: searchResult,
  }
}
```

### In Planner

```typescript
// When planning requires research
if (planRequiresResearch(task)) {
  const searchResult = await webSearch.execute(context, {
    query: generateResearchQuery(task),
  })
  
  // Include search results in plan
  plan.research = searchResult
}
```

## Search Provider Implementation

### Default Provider: SerpAPI

- **Base URL**: `https://serpapi.com/search`
- **Engine**: Google
- **Features**:
  - Organic results
  - Answer boxes
  - Knowledge graphs
  - Citations

### Custom Provider

Implement `SearchProvider` interface:

```typescript
interface SearchProvider {
  search(query: string, options?: { recency?: string; domains?: string[] }): Promise<SearchResult>
}
```

## Key Facts Extraction

Automatically extracts:
- Answer box content
- Knowledge graph descriptions
- Featured snippets

## Citations

All results include:
- Source URLs
- Published dates (if available)
- Snippets

## Status

✅ **Complete**: Real Web Search Capability
- SerpAPI integration
- Recency filtering
- Domain filtering
- Key facts extraction
- Citations

---

**File**: `lib/executeos/capabilities/web-search.ts`
