# Debug Bundle

## Phase 7: Automated Bug Triage

### Overview

When a user reports "did wrong thing", generate a one-click debug bundle for DEV analysis.

### Debug Bundle Contents

**Includes**:
- Router output + confidence
- Whether fast path used
- Cache hits
- Stage timings
- Selected capabilities/plan (if any)
- Last 50 events
- RequestId

### Access

**API**: `GET /api/dev/debug-bundle?requestId={id}&goalId={id}&runId={id}&format={json|markdown}`

**UI**: Dev performance panel (`/dev/perf`)
- "Debug Bundle" button on each slow trace
- Downloads markdown file with full debug info

### Bundle Format

**JSON** (default):
```json
{
  "requestId": "...",
  "timestamp": "...",
  "userMessage": "...",
  "routerOutput": {...},
  "fastPathUsed": {...},
  "cacheHits": {...},
  "timings": {...},
  "modelCalls": [...],
  "selectedCapabilities": [...],
  "plan": {...},
  "lastEvents": [...]
}
```

**Markdown** (`format=markdown`):
- Human-readable format
- Easy to share in issues
- Includes all key metrics

### Use Cases

1. **User reports wrong routing**:
   - Check router output + confidence
   - Verify fast path usage
   - Check cache hits

2. **User reports slow response**:
   - Check timings breakdown
   - Identify slow stage
   - Check model calls count

3. **User reports wrong execution**:
   - Check plan steps
   - Verify selected capabilities
   - Check last events

4. **User reports missing clarification**:
   - Check router confidence
   - Verify clarification flags
   - Check fast path usage

### Implementation

**File**: `lib/executeos/debug-bundle.ts`
- `generateDebugBundle()`: Collects all debug info
- `formatDebugBundle()`: JSON format
- `formatDebugBundleMarkdown()`: Markdown format

**API**: `app/api/dev/debug-bundle/route.ts`
- GET endpoint
- Query params: `requestId`, `goalId`, `runId`, `format`

**UI**: `app/dev/perf/page.tsx`
- "Debug Bundle" button on traces
- Downloads markdown file

### Example Usage

```bash
# Get JSON bundle
curl "/api/dev/debug-bundle?requestId=conv_123&format=json"

# Get markdown bundle
curl "/api/dev/debug-bundle?requestId=conv_123&format=markdown" > debug.md
```

---

**Status**: ✅ Implemented
