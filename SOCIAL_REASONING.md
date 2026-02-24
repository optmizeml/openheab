# Social & Emotional Intelligence Layer

## Overview

The Social & Emotional Intelligence Layer (PHASE B) detects emotional states from user messages and adapts responses accordingly. This ensures the system responds appropriately to frustration, urgency, confusion, overwhelm, and other emotional signals.

## Emotional States Detected

1. **Frustration** (0-1): User is annoyed, frustrated, or experiencing repeated failures
2. **Urgency** (0-1): Request is time-sensitive or urgent
3. **Exploration Mode** (0-1): 0 = wants decision/action, 1 = wants exploration/learning
4. **Ego Threat** (0-1): User feels criticized, defensive, or ego-threatened
5. **Overwhelm** (0-1): User is overloaded or overwhelmed
6. **Confusion** (0-1): User is uncertain or confused
7. **Confidence** (0-1): User's confidence in their request

## Detection Methods

### Heuristic Detection (Fast Path)
- Uses regex patterns to detect emotional signals
- Fast, no LLM call required
- High confidence (>0.8) uses heuristics directly

### LLM Detection (Deep Analysis)
- Uses LLM for deeper emotional analysis
- Merges with heuristic results
- Used when heuristic confidence is lower

## Response Adaptations

Based on emotional state, the system adapts:

### Tone
- **Reassuring**: For frustration or ego threat
- **Supportive**: For overwhelm or confusion
- **Direct**: For urgency
- **Calm**: For exploration mode
- **Neutral**: Default

### Verbosity
- **Minimal**: For urgency
- **Concise**: For overwhelm, confusion, or frustration
- **Detailed**: For exploration mode
- **Normal**: Default

### Assertiveness
- **Very Low**: For ego threat
- **Low**: For frustration or exploration
- **High**: For urgency
- **Medium**: Default

### Clarification Aggressiveness
- **High**: For confusion or overwhelm
- **Low**: For urgency
- **None**: For ego threat
- **Medium**: Default

### Execution Push
- **None**: For exploration, confusion, or overwhelm
- **Low**: For frustration
- **High**: For urgency
- **Medium**: Default

### Speed
- **Fast**: For urgency
- **Slow**: For confusion or overwhelm
- **Normal**: Default

## Rules

1. **Do not "optimize" when the user needs reassurance**: If frustrated or ego-threatened, be reassuring, not efficient
2. **Do not push execution when user is thinking**: If in exploration mode, don't push for execution
3. **Slow down when confusion is detected**: Add pauses, clarify, don't rush

## Integration

The social intelligence layer is integrated into `conversation-handler.ts`:
- Detects emotional state after content generation
- Applies adaptations to response content
- Adjusts router output based on emotional state (e.g., downgrades EXECUTE to PREPARE if exploring)

## Example Adaptations

### Frustration Detected
- Tone: Reassuring ("I understand...")
- Verbosity: Concise (don't add to frustration)
- Assertiveness: Low (don't add pressure)
- Execution Push: Low (don't push when frustrated)

### Urgency Detected
- Tone: Direct
- Verbosity: Minimal (get to the point)
- Assertiveness: High (be decisive)
- Execution Push: High (urgent = execute)
- Speed: Fast

### Exploration Mode Detected
- Tone: Calm
- Verbosity: Detailed (more context)
- Assertiveness: Low (let them explore)
- Execution Push: None (they're exploring, not deciding)

### Confusion/Overwhelm Detected
- Tone: Supportive ("Let me help you...")
- Verbosity: Concise (don't overwhelm further)
- Clarification Aggressiveness: High (need to clarify)
- Execution Push: None (they need clarity first)
- Speed: Slow (give them time to process)

## Future Enhancements

- Conversation history integration for better context
- Learning from user feedback on emotional detection accuracy
- More nuanced emotional states (e.g., excitement, disappointment)
- Cross-turn emotional state tracking
