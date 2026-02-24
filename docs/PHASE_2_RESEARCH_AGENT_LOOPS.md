# PHASE 2 — RESEARCH AGENT LOOPS (MANUS/KIMI STYLE)

## Overview

Implemented a deep research runtime that iteratively refines research through clarify → search → synthesize → verify → revise loops. Maintains a claim graph with source triangulation, contradiction detection, and uncertainty labeling. Produces Research Briefs with citations and proof bundles.

## Architecture

### Research Runtime Loop

1. **Clarify** - Refine query based on knowledge gaps and contradictions
2. **Search** - Execute web search for current query
3. **Extract** - Extract claims from sources
4. **Synthesize** - Generate coherent summary from claims
5. **Verify** - Check source triangulation (minimum 2 sources per claim)
6. **Revise** - Determine if another iteration is needed

### Claim Graph

- **Nodes**: Claims with source IDs, supporting/contradicting claims
- **Edges**: Relationships (supports, contradicts, related) with strength scores
- **Sources**: Map of all sources with metadata
- **LLM-Based Detection**: Uses GPT-4o-mini for better contradiction detection

### Source Triangulation

- **Minimum Sources**: Requires at least 2 sources per claim (configurable)
- **Verification**: Tracks source count per claim
- **Unverified Claims**: Flagged as high uncertainty

### Contradiction Detection

- **LLM-Based**: Uses GPT-4o-mini to detect contradictions
- **Heuristic Fallback**: Falls back to keyword-based detection if LLM fails
- **Severity Levels**: Low, medium, high based on confidence and strength
- **Contradiction Edges**: Stored in claim graph

### Uncertainty Labeling

- **High Uncertainty**: Claims with < 2 sources
- **Medium Uncertainty**: Claims with contradictions
- **Low Uncertainty**: Claims with 2+ sources and no contradictions
- **Reasons**: Explains why uncertainty exists

## Features Implemented

### ✅ Research Runtime Loop
- Iterative refinement (up to 5 iterations by default)
- Query clarification based on gaps
- Multi-hop research
- Early termination when sufficient evidence found

### ✅ Claim Graph
- Node structure (claims with sources)
- Edge structure (relationships with strength)
- Source tracking
- LLM-based relationship detection

### ✅ Source Triangulation
- Minimum 2 sources per claim (configurable)
- Source count tracking
- Verification status per claim
- Unverified claim identification

### ✅ Contradiction Detection
- LLM-based detection (GPT-4o-mini)
- Heuristic fallback
- Severity classification
- Contradiction explanation

### ✅ Uncertainty Labeling
- Level classification (low, medium, high)
- Reason generation
- What we know / don't know tracking

### ✅ Research Brief Format
- Query and summary
- Key findings with confidence scores
- Citations for all sources
- Contradictions list
- Uncertainties list
- Proof bundle with claim graph

## Usage

```typescript
import { executeResearchRuntime } from '@/lib/executeos/research-runtime'

const brief = await executeResearchRuntime(
  'What are the latest AI trends in 2024?',
  userId,
  {
    maxIterations: 5,
    minSourcesPerClaim: 2,
    maxSourcesPerIteration: 10,
  }
)

// brief contains:
// - query: Original query
// - summary: Synthesized summary
// - keyFindings: Array of claims with confidence and citations
// - contradictions: Array of detected contradictions
// - uncertainties: Array of uncertainty labels
// - citations: All source URLs
// - proofBundle: Complete claim graph and metadata
```

## Testing

### Test Coverage

- ✅ Source triangulation (minimum 2 sources)
- ✅ Contradiction detection (direct and high-severity)
- ✅ Hallucination traps (insufficient sources)
- ✅ Uncertainty labeling (high/medium/low)
- ✅ Research brief format (citations, proof bundle)

### Test File

`tests/research-runtime.test.ts`

## Integration Points

1. **Web Search Capability** - Uses `webSearch` capability for search
2. **Claim Graph** - Uses enhanced claim graph with LLM detection
3. **Research Agent** - Can integrate with existing research agent
4. **Exploration Engine** - Can enhance exploration with research runtime

## Performance Considerations

- **Parallel Claim Processing**: Claims processed in parallel where possible
- **Early Termination**: Stops when sufficient evidence found
- **LLM Caching**: Could cache LLM responses for similar claims
- **Source Deduplication**: Avoids duplicate sources

## Future Enhancements

1. **Better LLM Contradiction Detection**: Use GPT-4o for more accurate detection
2. **Source Quality Scoring**: Enhanced source reliability scoring
3. **Cross-Document Reasoning**: Better synthesis across multiple documents
4. **Temporal Reasoning**: Track how claims change over time
5. **Fact Verification**: Integrate fact-checking APIs

## Files Created/Modified

**Created:**
- `lib/executeos/research-runtime.ts` - Main research runtime
- `tests/research-runtime.test.ts` - Test suite
- `docs/PHASE_2_RESEARCH_AGENT_LOOPS.md` - Documentation

**Modified:**
- `lib/executeos/research/claim-graph.ts` - Enhanced with async LLM detection
- `docs/CAPABILITY_AUDIT.md` - Updated with research capabilities

## Status

✅ **COMPLETE** - All requirements met, tested, and documented.
