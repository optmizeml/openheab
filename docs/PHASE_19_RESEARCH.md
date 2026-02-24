# PHASE 19 — WEB RESEARCH AGENT (MANUS++ WITH TRUST)

## Overview

Multi-hop web research agent with claim graphs, contradiction detection, and source scoring for trustworthy research results.

## Features

### Multi-hop Research
- **Search -> Open -> Extract -> Refine -> Repeat**: Iterative research process
- **Claim Graph**: Each claim linked to sources with relationships
- **Contradiction Detection**: Automatically detects conflicting claims
- **Uncertainty Labeling**: Marks claims with uncertainty levels
- **Recency Scoring**: Prefers recent sources
- **Source Scoring**: Evaluates source reliability

### Integration
- **Truth Layer**: Integrates with truth layer for claim verification
- **Citations**: All claims include source URLs
- **Confidence Scoring**: Overall confidence based on claims, sources, and contradictions

## Files

- `lib/executeos/research/agent.ts` - Research agent logic
- `lib/executeos/research/claim-graph.ts` - Claim graph construction and analysis
- `supabase/migrations/046_research_sessions.sql` - Database schema

## Research Process

1. **Initial Search**: Search web for initial sources
2. **Extract Claims**: Extract factual claims from sources
3. **Build Claim Graph**: Link claims to sources and detect relationships
4. **Refine Query**: Generate refined queries based on findings
5. **Repeat**: Continue until sufficient information gathered
6. **Detect Contradictions**: Identify conflicting claims
7. **Score Sources**: Evaluate source reliability and recency
8. **Generate Summary**: Create summary with citations

## Database Schema

### `research_sessions`
- `id`: Session ID
- `user_id`: User who initiated research
- `query`: Research query
- `summary`: Generated summary
- `confidence`: Overall confidence (0-1)
- `claim_graph`: JSONB claim graph structure

### `research_sources`
- `id`: Source ID
- `session_id`: Reference to session
- `url`: Source URL
- `title`: Source title
- `snippet`: Source snippet
- `content`: Full content (if available)
- `published_date`: Publication date
- `author`: Author name
- `domain`: Source domain
- `recency_score`: Recency score (0-1)
- `source_score`: Reliability score (0-1)

### `research_claims`
- `id`: Claim ID
- `session_id`: Reference to session
- `source_id`: Reference to source
- `text`: Claim text
- `confidence`: Confidence level (0-1)
- `uncertainty`: Uncertainty description

### `research_contradictions`
- `id`: Contradiction ID
- `session_id`: Reference to session
- `claim1_id`: First claim
- `claim2_id`: Second claim
- `severity`: low, medium, high
- `explanation`: Explanation of contradiction

## Claim Graph Structure

```typescript
{
  nodes: [
    {
      id: "claim-1",
      claim: {...},
      sourceIds: ["source-1"],
      supportingClaims: ["claim-2"],
      contradictingClaims: []
    }
  ],
  edges: [
    {
      from: "claim-1",
      to: "claim-2",
      type: "supports",
      strength: 0.8
    }
  ],
  sources: Map<sourceId, source>
}
```

## Source Scoring

Sources are scored based on:
- **Domain Reputation**: .edu, .gov, .org domains score higher
- **Author Presence**: Sources with authors score higher
- **Content Quality**: Longer, structured content scores higher
- **Recency**: Recent sources score higher

## Contradiction Detection

Contradictions are detected by:
- **Keyword Analysis**: Detecting opposite keywords (yes/no, increases/decreases)
- **Relationship Detection**: Analyzing claim relationships
- **Severity Assessment**: Based on confidence levels and strength

## Dev Verification Checklist

- [ ] Run migration: `046_research_sessions.sql`
- [ ] Test research execution
- [ ] Verify multi-hop research works
- [ ] Verify claim graph construction
- [ ] Verify contradiction detection
- [ ] Verify source scoring
- [ ] Verify citations always present
- [ ] Verify recency preference
- [ ] Run tests: `npm test tests/research-agent.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/research-agent.test.ts
```

## Usage

```typescript
// Execute research
const result = await executeResearch(
  'What is the impact of AI on jobs?',
  userId,
  {
    maxHops: 3,
    maxSources: 10,
    minRecency: 30, // days
  }
)

// Access results
console.log(result.summary)
console.log(result.sources)
console.log(result.claims)
console.log(result.contradictions)
console.log(result.confidence)

// All claims have source URLs
result.claims.forEach(claim => {
  console.log(`${claim.text} - Source: ${claim.sourceUrl}`)
})
```
