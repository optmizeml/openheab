# Clarifier Quality Report

## Goal

Make clarifying questions feel human, not robotic.

## Changes Made

### Chip Label Improvements

**Before**:
- "Generate content"
- "Create and execute"
- "Create a plan"
- "Requires Gmail integration"

**After**:
- "Just write it"
- "Write + send"
- "Plan first"
- "Connect Gmail"

### Question Improvements

**Before**:
- "Do you want me to write/create content, or actually execute actions?"
- Multiple questions sometimes

**After**:
- Single question whenever possible
- Conversational tone
- Clear, actionable chips

## Examples

### Example 1: Ambiguous Intent

**User**: "Get me clients"

**Before**:
- Question: "Do you want me to write/create content, or actually execute actions?"
- Chips: ["Generate content", "Create a plan", "Execute actions"]

**After**:
- Question: "Do you want me to find and contact leads, or just create a plan?"
- Chips: 
  - "Find and contact" → I'll search for leads and send outreach
  - "Create plan only" → I'll draft a campaign plan without executing

### Example 2: Mixed Intent

**User**: "Write a script and send it to 50 people"

**Before**:
- Question: "Do you want me to write/create content, or actually execute actions?"
- Chips: Generic options

**After**:
- Question: "Should I send to 50 people now, or show you the script first?"
- Chips:
  - "Just write it" → I'll create the script for you to review
  - "Write + send" → I'll create and send to 50 people (needs approval)
  - "Show me first" → I'll draft it, you approve, then send

## Chip Design Rules

1. **Crisp labels**: 2-4 words max
2. **Actionable**: User knows what happens when clicked
3. **Conversational**: Natural language, not system language
4. **One-sentence explanation**: What happens after selection

## Testing

Add tests for:
- Chip rendering in UI
- Chip selection modifies routing correctly
- Chip selection modifies plan correctly

---

**Status**: ✅ Improved
