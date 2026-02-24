# Cache Strategy

## Phase 3: Caching & Deduping

### Cache Keys

All cache keys use SHA-256 hash of normalized message + context for stability.

#### 1. Router Cache
- **Key**: `router:{hash(normalized_message + user_context_version)}`
- **TTL**: 10 minutes
- **Purpose**: Avoid re-classifying same intent
- **Context**: User context version (v1 for users, 'demo' for demo)

#### 2. Clarifier Cache
- **Key**: `clarifier:{hash(message + router_output)}`
- **TTL**: 10 minutes
- **Purpose**: Reuse clarification questions for similar ambiguous requests
- **Context**: Router output (mode, domain, actionability)

#### 3. Planner Cache (PREPARE only)
- **Key**: `planner:{hash(message + mode + domain + memory_digest)}`
- **TTL**: 30 minutes
- **Purpose**: Reuse plans for similar planning requests
- **Context**: Mode, domain, memory digest

#### 4. Conversation Turn Dedupe
- **Key**: `conv_dedup:{hash(message + userId)}`
- **TTL**: 30 seconds
- **Purpose**: Prevent duplicate processing if user sends same message quickly
- **Context**: User ID

### Storage

**Primary**: Supabase `cache_entries` table
- `key` (TEXT, UNIQUE)
- `value` (JSONB)
- `expires_at` (TIMESTAMPTZ)
- `created_at` (TIMESTAMPTZ)

**Fallback**: In-memory Map (for demo/development)

### Cache Hit Rate Metrics

Tracked in performance instrumentation:
- `cacheHits.router`: Router cache hit
- `cacheHits.clarifier`: Clarifier cache hit
- `cacheHits.memory`: Memory cache hit (future)
- `cacheHits.planner`: Planner cache hit

### Cache Invalidation

**Automatic**:
- TTL-based expiration
- Cleanup function: `cleanup_expired_cache()`

**Manual**:
- `clearCache(prefix?)`: Clear specific prefix or all cache

### Normalization

Messages are normalized before hashing:
- Lowercase
- Trim whitespace
- Remove extra spaces (`\s+` → single space)

This ensures "Make me a script" and "make me a script" hit the same cache.

### Expected Cache Hit Rates

**Router**: 30-50% (users often ask similar questions)
**Planner**: 20-40% (planning requests are often similar)
**Conversation Dedupe**: 1-5% (rare but prevents duplicate processing)

### Performance Impact

**Cache Hit**:
- Router: ~0ms (vs ~200-500ms LLM call)
- Planner: ~0ms (vs ~500-1500ms LLM call)
- Total savings: 700-2000ms per cached request

**Cache Miss**:
- Overhead: ~1-2ms (hash + DB lookup)
- Negligible compared to LLM call savings

---

**Status**: ✅ Implemented
