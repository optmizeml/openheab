# PHASE C — PROBLEM DISCOVERY ENGINE

## Overview

The Problem Discovery Engine asks "Is this actually the right problem?" before solving. It detects vague goals, missing constraints, and misaligned effort vs reward, then proposes alternative framings.

**Key Principle**: Must never block — only propose.

## Capabilities

### 1. Vague Goal Detection
Detects when goals lack specificity:
- Patterns: "make it better", "do something", "improve", "optimize"
- Flags: Generic action verbs without clear outcomes
- Suggests: Define clear, measurable outcomes

### 2. Missing Constraints Detection
Detects when important constraints are missing:
- Budget, time, deadlines
- Preferences, requirements, must-haves
- Limitations, cannot-dos
- Suggests: Specify constraints upfront

### 3. Effort vs Reward Misalignment
Detects when high effort is requested for low value:
- High effort keywords: complex, complicated, difficult, rebuild, refactor
- Low value keywords: just, simple, quick, test, demo
- Suggests: Start with minimal viable version

### 4. Alternative Framing Generation
Proposes better ways to frame the problem:
- More specific goals
- Constraint-aware approaches
- Simpler alternatives
- Better problem statements

## Detection Methods

### Heuristic Detection (Fast Path)
- Uses regex patterns and keyword matching
- Fast, no LLM call required
- High confidence (>0.8) uses heuristics directly

### LLM Detection (Deep Analysis)
- Uses LLM for deeper problem analysis
- Merges with heuristic results
- Used when heuristic confidence is lower

## Integration

The problem discovery engine is integrated into `conversation-handler.ts`:
- Runs before confidence control (for EXECUTE/PREPARE modes)
- Proposes alternatives as clarification questions
- Never blocks execution — only suggests improvements

## Example Scenarios

### Vague Goal
**User**: "Make it better"
**Detection**: Goal is vague
**Proposal**: "Before we proceed, I want to make sure we're solving the right problem. Goal is vague or lacks specificity. Could you be more specific about what you want to achieve?"

### Missing Constraints
**User**: "Build a CRM system"
**Detection**: Missing constraints (budget, time, preferences)
**Proposal**: "Before we proceed, I want to make sure we're solving the right problem. Missing constraints or requirements (budget, time, preferences). Consider adding constraints: budget, timeline, preferences, or requirements"

### Effort vs Reward Misalignment
**User**: "Rebuild the entire system just to test a new feature"
**Detection**: High effort for low value
**Proposal**: "Before we proceed, I want to make sure we're solving the right problem. High effort requested for low-value outcome. Consider if a simpler approach would achieve the same goal"

## Response Format

When problem discovery detects issues, it formats a clarification question with options:

1. **Yes, let's refine the goal** - Help define a clearer goal
2. **Proceed as is** - Continue with current goal
3. **Use suggested goal** - Apply one of the suggested alternatives

## Rules

1. **Never block**: Only propose alternatives, never prevent execution
2. **High confidence required**: Only propose if confidence > 0.6 and significant issues detected
3. **Gentle suggestions**: Frame proposals as helpful suggestions, not corrections
4. **Respect user choice**: Always allow "proceed as is" option

## Future Enhancements

- Learn from user feedback on problem discovery accuracy
- Track which alternative framings users accept
- Improve detection patterns based on successful proposals
- Cross-domain problem pattern recognition
