# Performance Verification

## PHASE 3: Lock Speed

### Hard Targets

- **THINK**: Streaming starts <300ms, ≤1 LLM call
- **PREPARE**: ≤2 LLM calls
- **EXECUTE**: No duplicate steps, no polling storms

### Test Procedure

1. Open `/dev/perf` panel
2. Run 10 THINK prompts
3. Run 10 PREPARE prompts
4. Run 10 EXECUTE prompts
5. Record metrics

### THINK Mode Tests

**Prompts**:
1. "make me a sales script for tjr blueprint"
2. "write a cold email"
3. "draft a pitch"
4. "rewrite this message"
5. "explain how to sell"
6. "brainstorm ideas"
7. "create hooks"
8. "give me copy"
9. "write a script"
10. "draft content"

**Expected Metrics**:
- p50 latency: < 2s
- p95 latency: < 5s
- Streaming start: < 300ms
- LLM calls per turn: ≤ 1
- Cache hit rate: > 30%

### PREPARE Mode Tests

**Prompts**:
1. "create an outreach plan"
2. "make a content strategy"
3. "outline a campaign"
4. "give me a checklist"
5. "plan my week"
6. "structure a launch"
7. "organize tasks"
8. "draft a timeline"
9. "create a roadmap"
10. "plan outreach"

**Expected Metrics**:
- p50 latency: < 3s
- p95 latency: < 8s
- LLM calls per turn: ≤ 2
- Cache hit rate: > 20%

### EXECUTE Mode Tests

**Prompts**:
1. "send this script to 5 leads"
2. "book meeting tomorrow at 3pm"
3. "apply to 10 jobs"
4. "schedule follow-ups"
5. "send emails to clients"
6. "create calendar events"
7. "post to social media"
8. "upload files"
9. "fill out forms"
10. "send messages"

**Expected Metrics**:
- p50 latency: < 5s
- p95 latency: < 15s
- LLM calls per turn: ≤ 3
- No duplicate steps
- No polling storms (requests < 60/min)

### Recording Results

**Format**:
```
THINK Mode:
- p50: Xms
- p95: Xms
- Streaming start: Xms
- LLM calls: X
- Cache hits: X%

PREPARE Mode:
- p50: Xms
- p95: Xms
- LLM calls: X
- Cache hits: X%

EXECUTE Mode:
- p50: Xms
- p95: Xms
- LLM calls: X
- Duplicate steps: 0
- Polling rate: X req/min
```

### Verification Checklist

- [ ] THINK streaming starts < 300ms
- [ ] THINK ≤ 1 LLM call
- [ ] PREPARE ≤ 2 LLM calls
- [ ] EXECUTE no duplicate steps
- [ ] EXECUTE no polling storms
- [ ] Cache hit rates acceptable
- [ ] p95 latency within targets

---

**Status**: ⏳ Awaiting Test Execution

**Note**: Run tests and update this document with actual metrics.
