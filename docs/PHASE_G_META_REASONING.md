# PHASE G — META-REASONING & SELF-REFLECTION

## Overview

The Meta-Reasoning & Self-Reflection layer performs a final verification before returning any response. It silently checks understanding, mode correctness, over-execution, and instant value. If any check fails, it automatically regenerates the response.

**Key Principle**: Before final output, silently verify everything. If not → revise automatically.

## Verification Checks

### 1. Understanding of Real Intent
- Checks if response addresses what user actually asked for
- Uses keyword overlap and LLM-based understanding check
- Detects missing key aspects or misunderstandings
- **Failure**: Response doesn't match user intent

### 2. Correct Mode
- Verifies response matches the selected mode
- THINK mode: No execution language
- PREPARE mode: No actual execution steps
- EXECUTE mode: Contains execution steps
- **Failure**: Mode violation detected

### 3. No Over-Execution
- Checks if response is more complex than needed
- Compares response complexity to request complexity
- Detects unnecessary steps in plans
- **Failure**: Over-execution detected (doing more than asked)

### 4. Instant Value
- Verifies response provides immediate value
- Checks for empty or generic responses
- Ensures response starts with value, not just acknowledgment
- **Failure**: Response lacks instant value

## Silent Regeneration

When checks fail:
1. Generate regeneration prompt with specific fixes
2. Regenerate response silently
3. Re-check regenerated response
4. Log if still failing (don't regenerate again)

## Integration Points

1. **THINK Mode**: Checks content before returning
2. **EXECUTE Mode**: Checks execution plan before returning
3. **After Self-Check**: Runs after self-check loop

## Example Scenarios

### Understanding Failure
**User**: "Write a sales email for our new product"
**Response**: "I can help you write a sales email..."
**Check**: Failed - response is acknowledgment, not actual email
**Action**: Regenerate with actual email content

### Mode Violation
**Mode**: THINK
**Response**: "I will send the email now"
**Check**: Failed - THINK mode contains execution language
**Action**: Regenerate without execution language

### Over-Execution
**User**: "What's the weather?"
**Response**: 500-word detailed analysis with charts
**Check**: Failed - response is too complex for simple question
**Action**: Simplify to concise answer

### No Instant Value
**User**: "How do I reset my password?"
**Response**: "I understand. Let me help you with that."
**Check**: Failed - response is generic acknowledgment
**Action**: Regenerate with actual steps

## Regeneration Process

1. **Identify Issues**: Collect all failed checks
2. **Generate Prompt**: Create specific regeneration prompt
3. **Regenerate**: Call LLM with correction instructions
4. **Re-check**: Verify regenerated response passes checks
5. **Log**: If still failing, log but don't regenerate again

## Checks Details

### Understanding Check
- Keyword overlap between user message and response
- LLM-based intent understanding verification
- Threshold: >50% keyword match + LLM confirmation

### Mode Correctness Check
- Pattern matching for execution language in THINK mode
- Step analysis for execution steps in PREPARE mode
- Mode-specific rule enforcement

### Over-Execution Check
- Complexity ratio: response complexity / request complexity
- Step count analysis for plans
- Threshold: complexity ratio < 3.0

### Instant Value Check
- Minimum length check (20+ characters)
- Generic pattern detection
- Value-first structure check

## Future Enhancements

- Learn from regeneration patterns
- Adaptive thresholds based on user feedback
- Cross-turn understanding verification
- Context-aware complexity estimation
- Multi-turn conversation understanding
