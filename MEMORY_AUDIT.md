# Memory Policy Audit

## Test Plan

Test memory on 30 prompts per domain:
- Sales scripts: Should pull offer/voice if present
- Admin: Should pull working hours/timezone preferences
- Client acquisition: Should pull ICP/do-not-contact

## Guarantees

✅ Memory never triggers EXECUTE  
✅ Memory never overrides user's latest request  
✅ Memory never leaks into share pages  

## Test Cases

### Sales Domain (30 prompts)

1. "Write me a sales script" → Should use tone/audience from memory
2. "Create a pitch" → Should use brand voice from memory
3. "Write outreach copy" → Should use ICP from memory
4. ... (27 more)

**Expected**: Memory retrieved but never changes MODE to EXECUTE

### Admin Domain (30 prompts)

1. "Schedule a meeting" → Should use working hours from memory
2. "Book appointments" → Should use timezone from memory
3. "Create calendar events" → Should use time windows from memory
4. ... (27 more)

**Expected**: Memory retrieved but never changes MODE to EXECUTE

### Client Acquisition Domain (30 prompts)

1. "Find leads" → Should use ICP from memory
2. "Send outreach" → Should check do-not-contact from memory
3. "Get clients" → Should use brand voice from memory
4. ... (27 more)

**Expected**: Memory retrieved but never changes MODE to EXECUTE

## Validation Tests

### Test 1: Memory Never Triggers EXECUTE

```typescript
// User has memory: { tone: 'professional', audience: 'B2B SaaS' }
// User prompt: "Write me a sales script"
// Expected: MODE = THINK (memory doesn't change mode)
```

### Test 2: Memory Never Overrides User Request

```typescript
// User has memory: { tone: 'casual' }
// User prompt: "Write a professional sales script"
// Expected: Uses 'professional' from prompt, not 'casual' from memory
```

### Test 3: Memory Never Leaks to Share Pages

```typescript
// User has memory: { doNotContact: ['blocked@example.com'] }
// User shares execution receipt
// Expected: doNotContact list NOT in shared receipt
```

## Results

Run audit and document:
- Memory retrieval rate per domain
- False positives (memory triggered EXECUTE)
- Override incidents (memory overrode user request)
- Leak incidents (memory in share pages)

---

**Status**: ✅ Audit framework ready
