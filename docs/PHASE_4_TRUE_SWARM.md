# PHASE 4 — TRUE SWARM (PARALLEL AGENTS)

## Overview

Phase 4 implements **true parallel execution** of multi-agent swarms, where agents run simultaneously rather than sequentially. This dramatically improves performance and enables more sophisticated argumentative dynamics where agents can challenge each other's positions in real-time.

**Key Principle**: Agents execute in parallel, conflicts are resolved via evidence, and the Skeptic can veto execution.

## Architecture

### Parallel Execution Phases

1. **Phase 1: Planning & Research** (Parallel)
   - Planner and Researcher execute simultaneously
   - Both agents can see initial context but not each other's results yet
   - Results merged after parallel execution completes

2. **Phase 2: Challenge Phase** (Parallel)
   - Skeptic and Reputation Guard execute simultaneously
   - Both agents see Phase 1 results
   - Veto check performed after parallel execution

3. **Phase 3: Conflict Resolution** (Parallel)
   - Multiple conflicts resolved in parallel using `Promise.all`
   - Each conflict resolved independently via evidence evaluation

4. **Phase 4: Execution** (Sequential)
   - Executor runs only if not vetoed
   - Respects Skeptic veto

5. **Phase 5: Quality Assessment** (Sequential)
   - Quality Judge scores final output
   - Final score recorded

## Agents

### Planner Agent
- **Role**: Generates execution plans
- **Position**: Supports execution
- **Behavior**: Creates detailed plans with evidence for why they will succeed
- **Awareness**: Addresses opposing arguments from other agents
- **Execution**: Runs in Phase 1 (parallel with Researcher)

### Researcher Agent
- **Role**: Conducts research and gathers information
- **Position**: Neutral (provides evidence)
- **Behavior**: Presents facts, not opinions
- **Output**: Research summary with sources, citations, and evidence
- **Execution**: Runs in Phase 1 (parallel with Planner)

### Executor Agent
- **Role**: Executes plans and actions
- **Position**: Supports execution
- **Behavior**: Executes plans, but checks for Skeptic veto first
- **Veto Check**: Will not execute if Skeptic has vetoed with high confidence
- **Execution**: Runs in Phase 4 (after veto check)

### Skeptic Agent
- **Role**: Challenges plans and can veto execution
- **Position**: Opposes (when issues found)
- **Behavior**: Critically evaluates plans, identifies potential failures
- **Veto Power**: Can veto execution if critical issues found (confidence > 0.8)
- **Evidence**: Provides evidence for concerns
- **Execution**: Runs in Phase 2 (parallel with Reputation Guard)

### Quality Judge Agent
- **Role**: Scores final output quality
- **Position**: Neutral (provides scoring)
- **Behavior**: Objectively scores completeness, correctness, quality, evidence strength
- **Output**: Overall score (0.0 - 1.0) with reasoning
- **Execution**: Runs in Phase 5 (after execution)

### Reputation Guard Agent
- **Role**: Ensures reputation safety
- **Position**: Opposes risky actions
- **Behavior**: Identifies reputation risks, opposes actions that could embarrass user
- **Assessment**: Evaluates embarrassment risk, relationship damage, social norms
- **Execution**: Runs in Phase 2 (parallel with Skeptic)

## Argumentative Dynamics

### Agent Arguments
Each agent provides:
- **Position**: support, oppose, or neutral
- **Evidence**: List of evidence supporting position
- **Reasoning**: Explanation of position
- **Confidence**: 0.0 - 1.0

### Conflict Detection
Conflicts are detected when:
- Agents have opposing positions (support vs oppose)
- Multiple agents disagree on execution approach

### Conflict Resolution
Conflicts resolved via evidence:
1. Collect all positions and evidence
2. Evaluate evidence strength (can run in parallel for multiple conflicts)
3. Determine winner based on evidence
4. Record resolution with reasoning

## Veto Mechanism

### Skeptic Veto
- Skeptic can veto execution if:
  - Critical issues found
  - Confidence > 0.8
  - Position is "oppose"

### Veto Effect
- Execution is blocked immediately
- Orchestration status set to "vetoed"
- Executor Agent respects veto (won't execute)
- User receives explanation of veto reason

## Performance Improvements

### Parallel Execution Benefits

**Before (Sequential)**:
```
Planner: 500ms
Researcher: 600ms
Skeptic: 400ms
Reputation Guard: 500ms
Total: ~2000ms
```

**After (Parallel)**:
```
Phase 1 (Planner + Researcher): ~600ms (max of both)
Phase 2 (Skeptic + Reputation Guard): ~500ms (max of both)
Total: ~1100ms (45% faster)
```

### Conflict Resolution Parallelization

Multiple conflicts can be resolved simultaneously:
```typescript
const conflictResolutions = await Promise.all(
  orchestration.conflicts.map(conflict => resolveConflict(conflict, context))
)
```

## Integration

### Conversation Handler Integration

The swarm is integrated into `conversation-handler.ts` for EXECUTE mode:

```typescript
// PHASE 4: TRUE SWARM - Multi-agent validation (parallel execution)
if (executionEnabled && userId) {
  const swarmContext: SwarmContext = {
    task: message,
    userId,
    runId,
    routerOutput,
    plan: planWithCompetenceNote,
  }
  
  swarmOrchestration = await orchestrateSwarm(swarmContext, [
    'planner',
    'researcher',
    'skeptic',
    'reputation_guard',
    'quality_judge',
  ])
  
  // Check for veto
  if (swarmOrchestration.status === 'vetoed') {
    // Return explanation to user
  }
}
```

### Database Storage

Swarm orchestrations are stored in the database:
- `swarm_orchestrations`: Main orchestration records
- `swarm_agent_results`: Individual agent results
- `swarm_conflicts`: Detected conflicts
- `swarm_conflict_positions`: Detailed conflict positions

## Example Scenarios

### Scenario 1: Skeptic Vetoes (Parallel Execution)
**Task**: "Send email to all customers"

**Phase 1 (Parallel)**:
- Planner: Supports execution, creates plan
- Researcher: Gathers information about customer list

**Phase 2 (Parallel)**:
- Skeptic: Opposes - "No customer list, could send to wrong people" (confidence: 0.9)
- Reputation Guard: Neutral - "Low reputation risk if list is correct"

**Result**: VETOED - Execution blocked immediately after Phase 2

### Scenario 2: Conflict Resolution (Parallel)
**Task**: "Post on social media"

**Phase 1 (Parallel)**:
- Planner: Supports - "Good engagement opportunity"
- Researcher: Provides evidence on engagement rates

**Phase 2 (Parallel)**:
- Skeptic: Neutral - "No critical issues"
- Reputation Guard: Opposes - "Content could be misinterpreted"

**Phase 3 (Parallel)**:
- Conflict detected between Planner (support) and Reputation Guard (oppose)
- Conflict resolved: Reputation Guard wins - "Reputation risk outweighs engagement benefit"

**Result**: Execution proceeds with caution, plan adjusted

### Scenario 3: Quality Scoring
**Task**: "Create report"

**All Phases**:
- Planner: Supports, creates plan
- Researcher: Provides context
- Skeptic: No veto
- Reputation Guard: No concerns
- Executor: Executes successfully
- Quality Judge: Scores 0.85 overall

**Result**: Completed with high quality score

## Code Examples

### Basic Swarm Orchestration

```typescript
import { orchestrateSwarm, type SwarmContext } from './multi-agent-swarm'

const context: SwarmContext = {
  task: 'Send email to customers',
  userId: 'user-123',
  runId: 'run-456',
  routerOutput: {
    mode: 'EXECUTE',
    domain: 'communication',
    // ... other router output fields
  },
}

const orchestration = await orchestrateSwarm(context, [
  'planner',
  'researcher',
  'skeptic',
  'reputation_guard',
  'quality_judge',
])

if (orchestration.status === 'vetoed') {
  console.log('Execution vetoed by Skeptic')
} else {
  console.log(`Quality score: ${orchestration.finalScore}`)
}
```

### Custom Agent Selection

```typescript
// Only run specific agents
const orchestration = await orchestrateSwarm(context, [
  'planner',
  'skeptic',
  'quality_judge',
])
```

### Accessing Agent Results

```typescript
import { getAgentResult, wasVetoed } from './multi-agent-swarm'

const plannerResult = getAgentResult(orchestration, 'planner')
const skepticResult = getAgentResult(orchestration, 'skeptic')

if (wasVetoed(orchestration)) {
  console.log('Veto reason:', skepticResult?.argument?.reasoning)
}
```

## Testing

Comprehensive tests cover:
- ✅ Parallel execution of Phase 1 agents
- ✅ Parallel execution of Phase 2 agents
- ✅ Parallel conflict resolution
- ✅ Veto mechanism
- ✅ Conflict detection and resolution
- ✅ Quality scoring
- ✅ Error handling
- ✅ Performance improvements

Run tests:
```bash
npm test tests/swarm-execution.test.ts
```

## Database Schema

### swarm_orchestrations
- `id`: Text (primary key)
- `user_id`: UUID (foreign key to auth.users)
- `run_id`: UUID (optional, links to execution run)
- `task`: Text
- `agents`: Text[] (array of agent types)
- `status`: Text ('running', 'completed', 'failed', 'vetoed')
- `final_score`: Numeric (0.0 - 1.0)
- `created_at`: Timestamptz
- `completed_at`: Timestamptz
- `metadata`: JSONB

### swarm_agent_results
- `id`: UUID (primary key)
- `orchestration_id`: Text (foreign key)
- `agent_type`: Text
- `success`: Boolean
- `result`: JSONB
- `error`: Text
- `reasoning`: Text
- `position`: Text ('support', 'oppose', 'neutral')
- `confidence`: Numeric (0.0 - 1.0)
- `evidence`: Text[]
- `timestamp`: Timestamptz
- `metadata`: JSONB

### swarm_conflicts
- `id`: Text (primary key)
- `orchestration_id`: Text (foreign key)
- `agents`: Text[] (array of agent types)
- `issue`: Text
- `resolved`: Boolean
- `resolution`: JSONB
- `created_at`: Timestamptz
- `resolved_at`: Timestamptz

### swarm_conflict_positions
- `id`: UUID (primary key)
- `conflict_id`: Text (foreign key)
- `agent_type`: Text
- `position`: Text ('support', 'oppose', 'neutral')
- `evidence`: Text[]
- `reasoning`: Text
- `created_at`: Timestamptz

## Future Enhancements

- **Adaptive Agent Selection**: Select agents based on task complexity
- **Multi-Round Argumentation**: Allow agents to respond to each other's arguments
- **Consensus Building**: Mechanisms for agents to reach consensus
- **Agent Specialization**: Domain-specific agent variants
- **Learning from Conflicts**: Improve conflict resolution based on historical outcomes
- **Dynamic Agent Weighting**: Adjust agent influence based on past performance

## Performance Targets

- **Phase 1 Parallel Execution**: < 1000ms (for 2 agents)
- **Phase 2 Parallel Execution**: < 800ms (for 2 agents)
- **Conflict Resolution**: < 500ms per conflict (parallel)
- **Total Swarm Time**: < 3000ms (for full 5-agent swarm)

## Status

✅ **COMPLETE** - All requirements met:
- ✅ True parallel execution implemented
- ✅ Integrated into conversation handler
- ✅ Database storage implemented
- ✅ Comprehensive tests written
- ✅ Documentation complete

---

*Last Updated: Phase 4 Implementation*
*Version: 1.0*
