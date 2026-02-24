# Trust Acceleration Loop

ExecutionOS progressively reduces user attention as reliability increases. The system never asks for trust — it earns it by demanding less attention over time.

**No settings or toggles.** All changes are behavioral only.

## Attention Levels

Four levels computed deterministically from:
- Compatibility behavior mode
- Conflict rate (30d)
- Temporal stability (temporal_accuracy)
- Reference confirmations (settlement records)

### Levels

- **observe** (default): Show full explanation, show next step prominently
- **assist**: Show explanation collapsed, highlight only if action required
- **rely**: Show only changes or problems, successful events minimal
- **delegate**: Hide normal events entirely, only interruptions surface

## Components

- **Attention Level** (`lib/attention/attention-level.ts`): Computes level from metrics
- **Attention Policy** (`lib/attention/attention-policy.ts`): Defines UI behavior per level
- **Interruptions** (`lib/attention/interruptions.ts`): Conditions that must surface (user action, conflict, safety pause, external disagreement)

## Integration

- **Feed** (`app/api/org/[id]/execution/feed/route.ts`): Filters events by attention level
- **Verify Page** (`app/verify/event/[executionEventId]/page.tsx`): Adapts explanation detail (detailed → summarized → short → confirmation only)

## Success Condition

A long-term user stops actively checking ExecutionOS outputs but feels increased confidence instead of loss of control. The system fades into background infrastructure.
