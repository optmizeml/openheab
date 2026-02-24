# Clarifying Question Engine

## Overview

The Clarifying Question Engine generates high-quality clarifying questions when:
- Intent is ambiguous
- Missing critical inputs
- Action is high-risk
- User says "do everything" without constraints

## Rules

1. **Max 1-2 questions** - Never overwhelm the user
2. **Minimum needed to proceed safely** - Only ask what's essential
3. **Multiple choice where possible** - Provide 2-6 answer options (chips)
4. **Clear explanations** - Each option explains what it changes in the plan
5. **Fallback plan** - What to do if user ignores the question

## Question Generation

Questions are generated when:
- Router confidence < 0.85 for any dimension
- Missing critical inputs detected (domain-specific)
- High-risk actions detected (bulk sending, destructive actions, unbounded scope)
- Ambiguous phrases detected ("do everything", "handle it", "figure it out")

## UI Integration

Clarification questions are displayed in chat with:
- Question text
- 2-6 clickable chips (buttons)
- Explanation of what each answer changes
- Fallback plan (shown if user ignores)

## Example

**User**: "Get me clients"

**Clarification**:
- Question: "Do you want me to find and contact leads, or just create a plan?"
- Options:
  - "Find and contact leads" → I will search for leads and send outreach
  - "Create a plan only" → I will draft a campaign plan without executing
- Fallback: Generate content only (THINK mode)

---

**Status**: ✅ Implemented
