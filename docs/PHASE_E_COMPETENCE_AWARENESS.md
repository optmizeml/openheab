# PHASE E — COMPETENCE AWARENESS LAYER

## Overview

The Competence Awareness Layer ensures the system knows what it is good at and what it is weak at. It tracks per-domain confidence and success rates, escalates when confidence is below threshold, and uses honest language about capabilities.

**Key Principle**: System must be honest about its competence level.

## Competence Levels

1. **Expert**: Combined score ≥ 0.9 (high success rate + high confidence)
2. **Proficient**: Combined score ≥ 0.75
3. **Capable**: Combined score ≥ 0.6
4. **Learning**: Combined score ≥ 0.4
5. **Novice**: Combined score < 0.4

## Features

### Per-Domain Confidence Tracking
- Tracks success rate per domain
- Tracks average confidence per domain
- Calculates competence level based on combined metrics
- Records attempt count and success count

### Escalation When Confidence < Threshold
- Default threshold: 0.7 (0.85 for critical domains)
- Critical domains: safety, security, financial, legal, medical
- Escalation triggers clarification request
- System asks for more details when below threshold

### Honest Language
- "I can do this, but I'm less confident than usual."
- "I'm still learning in this area, so I'm less confident."
- "I'm not very experienced with this, so I'm less confident."
- Messages adapt based on competence level

## Domain Tracking

### Tracked Metrics
- **Attempt Count**: Total number of attempts in domain
- **Success Count**: Number of successful attempts
- **Success Rate**: success_count / attempt_count
- **Average Confidence**: Average confidence across all attempts
- **Competence Level**: Calculated from success rate and confidence
- **Last Attempt**: Timestamp of last attempt
- **Last Success**: Timestamp of last successful attempt

### Competence Calculation
```typescript
combinedScore = (successRate * 0.6) + (averageConfidence * 0.4)
```

## Integration Points

1. **Before Routing**: Assesses competence for domain
2. **After Content Generation**: Adds honest message if below threshold
3. **After Execution**: Records attempt and outcome
4. **Escalation**: Triggers clarification if below threshold

## Example Scenarios

### Expert Level
**Domain**: "sales"
**Success Rate**: 0.95
**Average Confidence**: 0.92
**Message**: "I'm confident I can handle this well."

### Learning Level
**Domain**: "legal"
**Success Rate**: 0.45
**Average Confidence**: 0.50
**Message**: "I'm still learning in this area, so I'm less confident. Would you like me to proceed or would you prefer to guide me?"

### Below Threshold
**Domain**: "medical"
**Current Confidence**: 0.65
**Threshold**: 0.85
**Result**: Escalation triggered, clarification requested

## Honest Messages by Level

### Expert (Below Threshold)
"I can do this, but I'm less confident than usual. Let me proceed carefully."

### Proficient (Below Threshold)
"I can do this, but I'm not as confident as I usually am in this area."

### Capable (Below Threshold)
"I can try this, but I'm less confident than usual. I may need your help."

### Learning (Below Threshold)
"I'm still learning in this area, so I'm less confident. Would you like me to proceed or would you prefer to guide me?"

### Novice (Below Threshold)
"I'm not very experienced with this, so I'm less confident. I'd recommend getting help or doing more research first."

## Thresholds

### Default Thresholds
- **Standard Domains**: 0.7
- **Critical Domains**: 0.85 (safety, security, financial, legal, medical)

### Escalation Behavior
- Below threshold → Clarification requested
- Competence level affects message tone
- System is more cautious with lower competence levels

## Future Enhancements

- Outcome tracking integration (update success/failure after execution)
- Competence decay over time
- Cross-domain competence transfer
- Competence recommendations ("You might want to try X domain instead")
- Competence visualization in UI
