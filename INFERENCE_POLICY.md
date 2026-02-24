# Inference Policy

## Overview

Determines what can be safely inferred vs. what must be asked. Minimizes clarifications while maintaining safety.

## Never-Infer List

**Fields that can NEVER be inferred** (anything that could trigger outreach/execution):
- `recipients`
- `email_addresses`
- `phone_numbers`
- `contact_list`
- `send_to`
- `target_audience` (if it would trigger outreach)
- `outreach_volume`
- `send_count`
- `message_recipients`
- `schedule_time` (if not explicitly stated)
- `approval_required`
- `execute_now`
- `automate`
- `connect_integration`

## Inferable Fields

### With Confidence Thresholds

1. **tone** (threshold: 0.6)
   - Inference method: context
   - Can infer from keywords: "professional", "casual", "friendly", "formal"
   - Default: professional for sales/client_acquisition domain

2. **format** (threshold: 0.7)
   - Inference method: pattern
   - Can infer from keywords: "email", "script", "plan", "checklist"

3. **length** (threshold: 0.6)
   - Inference method: default
   - Default: "medium"

4. **platform** (threshold: 0.7)
   - Inference method: context
   - Can infer from keywords: "linkedin", "twitter", "email"

5. **urgency** (threshold: 0.6)
   - Inference method: context
   - Can infer from keywords: "urgent", "asap", "immediately", "soon"
   - Default: "low"

## Minimal Clarifier

**Rules**:
- Ask 1 question max
- Chips preferred over open-ended questions
- Only ask for fields in never-infer list or below confidence threshold

**Example Clarifications**:
- Recipients: "Who should receive this?" → [I'll provide the list, Use my contact list, Just draft it for now]
- Target Audience: "Who is your target audience?" → [Business owners, Executives, I'll specify]
- Schedule Time: "When should this happen?" → [As soon as possible, I'll specify a time, Just plan it]

## Integration

**File**: `lib/executeos/inference-policy.ts`

**Key Function**: `determineInference()`

**Integration Points**:
- Router: Uses inference to reduce clarification needs
- Clarifier: Uses inference results to generate minimal questions
- Operators: Use inference to fill in pack parameters

## Safety Guarantees

- Never infers anything that could trigger execution
- Never infers recipients or contact information
- Always asks if confidence below threshold
- Always asks for never-infer fields

---

**Status**: ✅ Implemented
