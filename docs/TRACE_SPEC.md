# Turn Trace Specification

## Overview

Every user message generates a **Turn Trace** that captures the complete decision path through the ExecuteOS pipeline. This enables:
- Bug reproduction
- Performance analysis
- Routing correctness verification
- Deterministic replay

## Turn Trace Structure

```typescript
interface TurnTrace {
  // Identity
  requestId: string
  userId?: string
  timestamp: string
  
  // Input
  input: {
    message: string
    executionEnabled: boolean
    runId?: string
  }
  
  // Router Decision
  routerDecision: {
    mode: 'THINK' | 'PREPARE' | 'EXECUTE'
    domain: string
    actionability: 'pure_content' | 'plan_only' | 'requires_external_action'
    confidence: {
      mode: number
      domain: number
      actionability: number
    }
    requiresClarification: boolean
    clarificationQuestion?: string
    clarificationOptions?: Array<{ label: string; value: string }>
  }
  
  // Intent Analysis
  intentMode: 'THINK' | 'PREPARE' | 'EXECUTE'
  
  // Operator/Pack Selection
  selectedOperator?: string // e.g., 'SalesOperator', 'BrowserOperator'
  selectedPack?: string // e.g., 'SalesScriptPack', 'OutreachPack'
  
  // Capability Resolution
  capabilityResolution: {
    method: 'native' | 'browser' | 'assisted' | 'delegated' | 'cognitive'
    selectedCapabilities: string[]
    chosenConnector?: string
    fallbackReason?: string
  }
  
  // Execution State
  executionEnabled: boolean
  
  // Performance
  timings: {
    router_ms: number
    clarifier_ms?: number
    planner_ms?: number
    execution_ms?: number
    total_ms: number
  }
  
  // Model Calls
  modelCalls: Array<{
    stage: string
    model: string
    duration_ms: number
    tokens_in?: number
    tokens_out?: number
  }>
  
  // Cache & Fast Paths
  cacheHits: {
    router?: boolean
    clarifier?: boolean
    planner?: boolean
  }
  fastPaths: {
    skipPlanner?: boolean
    skipVerifier?: boolean
  }
  
  // Outcome
  outcome: {
    type: 'content' | 'plan' | 'execution_plan' | 'clarification' | 'error'
    contentLength?: number
    planSteps?: number
    executionStarted?: boolean
  }
  
  // Errors
  errors?: string[]
}
```

## Trace Collection Points

1. **Input Received**: Start trace with user message
2. **Router Complete**: Record router decision
3. **Clarifier Complete**: Record clarification (if needed)
4. **Operator/Pack Selected**: Record selection
5. **Capability Resolution**: Record resolution path
6. **Execution Started**: Record execution state
7. **Outcome Delivered**: Record final outcome

## Trace Storage

- **In-Memory**: Last 1000 traces (for dev panel)
- **Database**: Persistent storage for production debugging
- **Export**: Included in debug bundle

## Deterministic Replay

Traces can be replayed with:
- Same input message
- Same executionEnabled flag
- Same router seed (for deterministic routing)
- Same model responses (if cached)

## Acceptance Criteria

1. ✅ Every user message generates a trace
2. ✅ Trace includes all decision points
3. ✅ Trace can be exported in debug bundle
4. ✅ Trace can be replayed deterministically
5. ✅ Trace shows why routing decisions were made
