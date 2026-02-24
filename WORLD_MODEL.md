# World Model Engine

## Overview

The World Model Engine maintains a persistent belief graph about the user, their context, preferences, constraints, and the world around them. Every belief is tracked with confidence, source, timestamp, and decay rate.

## Core Concepts

### Beliefs

A belief is a piece of information we know (or think we know) about an entity:

```typescript
{
  entityType: 'preference',
  entityId: 'user-123',
  attribute: 'prefers',
  value: 'fast responses',
  confidence: 0.9,
  source: 'user_explicit',
  timestamp: '2024-01-01T00:00:00Z',
  decayRate: 0.001
}
```

### Entity Types

- **user**: Information about the user
- **business**: Business context, companies
- **person**: People the user interacts with
- **project**: Projects, tasks, goals
- **risk**: Risk factors, constraints
- **constraint**: Hard rules, boundaries
- **preference**: User preferences
- **fact**: General facts

### Confidence Levels

- **certain** (≥0.9): User explicitly stated, high certainty
- **high** (≥0.75): Strong evidence, reliable source
- **medium** (≥0.5): Moderate evidence, reasonable inference
- **low** (≥0.25): Weak evidence, uncertain
- **uncertain** (<0.25): Very low confidence, should not be relied upon

### Sources

- **user_explicit**: User directly stated this
- **user_implicit**: Inferred from user behavior/messages
- **inference**: System inference from patterns
- **external**: External source (API, web, etc.)
- **system**: System default or assumption

### Decay Rates

Beliefs decay over time based on their source:

- **user_explicit**: 0.001/day (very slow, user explicitly stated)
- **user_implicit**: 0.01/day (slow, inferred from behavior)
- **inference**: 0.05/day (medium, system inference)
- **external**: 0.1/day (fast, external sources may be outdated)
- **system**: 0.02/day (slow, system defaults)

## Features

### 1. Contradiction Detection

The system automatically detects contradictions:

- **Direct contradictions**: Same entity/attribute, conflicting values
- **Temporal contradictions**: Values that conflict over time
- **Logical contradictions**: Logically incompatible beliefs (e.g., "prefers X" and "dislikes X")

Contradictions are:
- Detected automatically
- Stored with severity (critical, warning, minor)
- Surfaces gently to user when critical
- Can be resolved by user

### 2. Confidence Decay

Beliefs decay over time using exponential decay:

```
decayed_confidence = original_confidence * exp(-decay_rate * days_since_update)
```

This ensures:
- Old beliefs become less reliable
- User-explicit beliefs decay slowly
- External sources decay quickly
- System can adapt to changing context

### 3. World State Context

Before each conversation turn, the system:
- Loads relevant beliefs
- Applies decay
- Detects contradictions
- Builds entity snapshots
- Provides context to routing and response generation

### 4. Confidence Disclosure

The system never assumes facts without marking confidence:

- "I know you prefer fast responses" (certain)
- "I'm confident you work in tech" (high)
- "I believe you're based in SF" (medium)
- "I think you might prefer..." (low)
- "I'm uncertain, but..." (uncertain)

## Usage

### Updating Beliefs

```typescript
import { updateBelief } from '@/lib/executeos/world-model'

// User explicitly states preference
await updateBelief(
  userId,
  'preference',
  userId,
  'prefers',
  'fast responses',
  'user_explicit',
  0.9
)

// Infer from conversation
await updateBelief(
  userId,
  'user',
  userId,
  'domain',
  'sales',
  'user_implicit',
  0.7,
  {
    sourceDetails: 'Inferred from conversation about CRM',
  }
)
```

### Getting World State

```typescript
import { getWorldState } from '@/lib/executeos/world-model'

const worldState = await getWorldState(userId)

// Access beliefs
const preferences = worldState.beliefs.filter(
  b => b.entityType === 'preference'
)

// Check contradictions
const criticalContradictions = worldState.contradictions.filter(
  c => c.severity === 'critical'
)
```

### Getting Context for Conversation

```typescript
import { getWorldModelContext } from '@/lib/executeos/world-model'

const context = await getWorldModelContext(
  userId,
  message,
  domain
)

// Use context in routing/response
if (context.activeBeliefs.length > 0) {
  // Adapt response based on known preferences
}
```

## Integration

The world model is integrated into:

1. **Conversation Handler**: Loads context before routing
2. **Belief Inference**: Extracts beliefs from conversations
3. **Router**: Uses world state to influence routing decisions
4. **Response Generation**: Adapts tone/content based on known preferences

## Database Schema

### world_beliefs

- `id`: Unique identifier
- `user_id`: User who owns this belief
- `entity_type`: Type of entity
- `entity_id`: Identifier for entity
- `attribute`: What we know about it
- `value`: The actual value (JSONB)
- `confidence`: 0-1 confidence score
- `source`: Where this came from
- `timestamp`: When this was created/updated
- `decay_rate`: How fast confidence decays
- `contradictions`: Array of contradiction IDs

### world_contradictions

- `id`: Unique identifier
- `user_id`: User who owns this
- `belief_ids`: Array of conflicting belief IDs
- `type`: direct, temporal, or logical
- `severity`: critical, warning, or minor
- `description`: Human-readable description
- `resolution`: resolved, pending, or ignored

## Best Practices

1. **Never assume facts**: Always mark confidence
2. **Prefer explicit over implicit**: User statements > inferences
3. **Respect contradictions**: Surface them, don't ignore
4. **Apply decay appropriately**: Different sources decay at different rates
5. **Update beliefs when verified**: Refresh confidence when confirmed

## Examples

### Example 1: User Preference

```typescript
// User says: "I always prefer fast responses"
await updateBelief(
  userId,
  'preference',
  userId,
  'always_prefers',
  'fast responses',
  'user_explicit',
  0.95
)
```

### Example 2: Detected Contradiction

```typescript
// System detects:
// - Belief 1: "prefers fast responses" (confidence 0.9)
// - Belief 2: "prefers slow responses" (confidence 0.8)

// Creates contradiction:
{
  type: 'direct',
  severity: 'critical',
  description: 'Conflicting preferences for response speed',
  resolution: 'pending'
}
```

### Example 3: Confidence Decay

```typescript
// Belief created 30 days ago with confidence 0.9, decay rate 0.05/day
// Current confidence: 0.9 * exp(-0.05 * 30) ≈ 0.2

// Belief is now "uncertain" and may be filtered from context
```

## Future Enhancements

- Temporal reasoning (beliefs that change over time)
- Multi-user world models (team/org context)
- Belief provenance chains (how we know what we know)
- Automatic belief verification
- Belief merging (combining multiple sources)
