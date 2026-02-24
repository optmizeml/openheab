# Memory Policy - Safe Memory Retrieval

## Overview

Memory must improve outputs without causing wrong actions. Memory retrieval follows strict safety rules.

## Safety Rules

Memory must NEVER:
1. **Assume execution permission** - Memory cannot change MODE from THINK/PREPARE to EXECUTE
2. **Override user's latest request** - User's explicit intent always takes precedence
3. **Inject private data into share pages** - Memory is filtered to only include safe, non-private data

## Domain-Specific Memory Retrieval

### Sales/Client Acquisition Domain
- **tone**: Communication tone (professional, casual, etc.)
- **audience**: Target audience
- **offerDetails**: Offer/service details
- **brandVoice**: Brand voice guidelines
- **icp**: Ideal customer profile
- **doNotContact**: List of do-not-contact addresses

### Admin Domain
- **calendarPreferences**: Time windows, timezone
- **workingHours**: Start/end times, timezone

### Recruiting Domain
- **tone**: Application tone
- **audience**: Target roles

### Content Domain
- **tone**: Content tone
- **brandVoice**: Brand voice
- **audience**: Target audience

## Memory Application

Memory is applied as **suggestions**, never as overrides:

```typescript
// Memory suggests tone if not specified
if (memory.tone && !intentText.includes('tone')) {
  suggestions.push(`Use ${memory.tone} tone (from past preferences)`)
}
```

## Validation

Memory is validated before use:
- ✅ Doesn't override user's explicit request
- ✅ Doesn't assume execution permission
- ✅ Doesn't contain private data

## Display

Memory usage is displayed in DEV mode only:
- Small footnote: "Memory used: tone: professional; audience: B2B SaaS"
- Never shown to end users
- Helps with debugging

## Integration

Memory is retrieved in `generateCustomGoalPlan()`:
1. Retrieve safe memory for domain
2. Validate memory safety
3. Apply memory as suggestions (not overrides)
4. Include suggestions in planner prompt

---

**Status**: ✅ Implemented
