# PHASE A — WORLD MODEL ENGINE

## Overview

Implemented a persistent world model that maintains belief graphs about users, businesses, people, projects, risks, and constraints. Every belief is tracked with confidence, source, timestamp, and decay rate.

## Features

### Belief Management
- **Entity Types**: user, business, person, project, risk, constraint, preference, fact
- **Confidence Tracking**: 0-1 score with levels (certain, high, medium, low, uncertain)
- **Source Tracking**: user_explicit, user_implicit, inference, external, system
- **Decay Rates**: Exponential decay based on source (user_explicit decays slowly, external decays quickly)
- **Timestamp Tracking**: When belief was created/updated/verified

### Contradiction Detection
- **Direct Contradictions**: Same entity/attribute, conflicting values
- **Temporal Contradictions**: Values that conflict over time
- **Logical Contradictions**: Logically incompatible beliefs
- **Severity Levels**: critical, warning, minor
- **Resolution Tracking**: resolved, pending, ignored

### World State Context
- **Entity Snapshots**: Aggregated view of all beliefs about an entity
- **Active Beliefs**: High-confidence, recent, relevant beliefs
- **Contradiction Surfacing**: Critical contradictions surfaced to user
- **Context Integration**: World state influences routing, tone, execution

### Confidence Disclosure
- **Never Assume Facts**: All beliefs marked with confidence
- **Natural Language**: "I know", "I'm confident", "I believe", "I think", "I'm uncertain"
- **Source Attribution**: Always disclose where information came from

## Files

- `lib/executeos/world-model.ts` - Core world model engine
- `lib/executeos/world-model-inference.ts` - Belief inference from conversations
- `supabase/migrations/053_world_model.sql` - Database schema
- `tests/world-model.test.ts` - Comprehensive tests
- `WORLD_MODEL.md` - Complete documentation

## Database Schema

### world_beliefs
- Stores all beliefs with confidence, source, decay rate
- Indexed by user, entity, attribute, timestamp, confidence
- RLS policies for user isolation

### world_contradictions
- Stores detected contradictions
- Tracks resolution status
- Indexed by user and resolution status

## Usage

```typescript
// Update belief
await updateBelief(
  userId,
  'preference',
  userId,
  'prefers',
  'fast responses',
  'user_explicit',
  0.9
)

// Get world state
const worldState = await getWorldState(userId)

// Get context for conversation
const context = await getWorldModelContext(userId, message, domain)
```

## Integration

- **Conversation Handler**: Loads world context before routing
- **Belief Inference**: Extracts beliefs from conversations automatically
- **Router**: Can use world state to influence routing decisions
- **Response Generation**: Adapts based on known preferences

## Decay Rates

- **user_explicit**: 0.001/day (very slow)
- **user_implicit**: 0.01/day (slow)
- **inference**: 0.05/day (medium)
- **external**: 0.1/day (fast)
- **system**: 0.02/day (slow)

## Testing

```bash
npm test tests/world-model.test.ts
```

## Next Steps

- Integrate world model into router for better routing decisions
- Use world state to adapt tone and verbosity
- Surface contradictions to user when appropriate
- Add temporal reasoning for beliefs that change over time
