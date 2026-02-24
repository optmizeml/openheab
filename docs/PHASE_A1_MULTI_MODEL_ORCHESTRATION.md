# PHASE A1 — MULTI-MODEL ORCHESTRATION

## Overview

Implemented true multi-model orchestration across OpenAI, Anthropic, Google, and local models with intelligent selection, automatic fallback, difficulty scoring, and budget management.

## Features

### Multi-Vendor Support
- **OpenAI**: gpt-4o-mini, gpt-4o, gpt-4-turbo, gpt-4
- **Anthropic**: claude-3-haiku, claude-3-sonnet, claude-3-opus
- **Google**: gemini-pro, gemini-ultra
- **Local**: llama3, mistral (Ollama-compatible)

### Intelligent Model Selection
- **Mode-based**: THINK, PREPARE, EXECUTE modes select appropriate models
- **Difficulty scoring**: Tasks scored 0-1 based on complexity, domain, requirements
- **User preferences**: Fast, Balanced, Max Quality
- **Budget-aware**: Graceful downgrade when budget exceeded
- **Vendor preference**: Automatic vendor selection based on user preference

### Automatic Fallback
- **Primary model failure**: Automatically tries fallback models
- **Cross-vendor fallback**: Prefers different vendor for reliability
- **Graceful degradation**: Never fails completely, always has a fallback

### Difficulty Scoring
- **Task analysis**: Analyzes intent, domain, length, requirements
- **Complexity detection**: Detects reasoning, research, planning, code requirements
- **Historical learning**: Can incorporate past task complexity (future enhancement)

### Budget Management
- **Budget policies**: Strict, Moderate, Unlimited
- **Cost tracking**: Per-model token and cost tracking
- **Automatic downgrade**: Forces cheapest model when budget exceeded
- **Cost telemetry**: Complete cost ledger for all model calls

## Files

- `lib/anthropic.ts` - Anthropic Claude client
- `lib/google-ai.ts` - Google AI (Gemini) client
- `lib/local-ai.ts` - Local model (Ollama) client
- `lib/executeos/model-router.ts` - Enhanced with multi-vendor support
- `lib/executeos/model-executor.ts` - Multi-vendor execution with fallback
- `lib/executeos/difficulty-scorer.ts` - Task difficulty scoring
- `supabase/migrations/052_user_model_preferences.sql` - User preferences schema
- `tests/multi-model-orchestration.test.ts` - Comprehensive tests

## Model Registry

Models are registered with:
- **Vendor**: openai, anthropic, google, local
- **Tier**: ultra_fast, fast, balanced, high_quality, max_quality
- **Cost**: Cents per 1k tokens
- **Latency**: Average milliseconds
- **Max tokens**: Context window size
- **Capabilities**: Feature flags
- **Availability**: Function to check if model is available

## Usage

```typescript
// Select model
const selection = await selectModel({
  mode: 'THINK',
  domain: 'research',
  difficultyScore: 0.8,
  userPreference: 'max_quality',
  budgetPolicy: 'moderate',
  userId: 'user-123',
})

// Execute with automatic fallback
const result = await executeModelCall(selection, {
  messages: [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: message },
  ],
  temperature: 0.7,
  userId: 'user-123',
  runId: 'run-123',
})

// Result includes:
// - content: Generated text
// - model: Model used (may be fallback)
// - vendor: Vendor used
// - usage: Token counts
// - latency: Response time
```

## Integration

The model router is integrated into `conversation-handler.ts`:
- Model selection happens before LLM calls
- Difficulty scoring uses enhanced scorer
- Automatic fallback handles failures gracefully
- Cost tracking records all usage

## Vendor Selection Logic

1. **User Preference**:
   - `fast` → OpenAI preferred (fastest)
   - `max_quality` → Anthropic preferred (best quality)
   - `balanced` → OpenAI default (good balance)

2. **Mode Requirements**:
   - `THINK` → Fast or balanced (user preference)
   - `PREPARE` → Balanced or high quality (difficulty-based)
   - `EXECUTE` → Balanced or high quality (reliability)

3. **Difficulty Escalation**:
   - Difficulty > 0.8 → Escalate to higher tier
   - Complex domains (research, academic) → Higher tier

4. **Budget Constraints**:
   - Budget exceeded → Force cheapest available model
   - Budget policy affects selection thresholds

## Fallback Strategy

1. Try primary selected model
2. If fails, try fallback models (different vendor preferred)
3. If all fail, throw error (should never happen with proper fallbacks)

## Dev Verification Checklist

- [ ] Run migration: `052_user_model_preferences.sql`
- [ ] Set environment variables:
  - `OPENAI_API_KEY` (required)
  - `ANTHROPIC_API_KEY` (optional)
  - `GOOGLE_AI_API_KEY` (optional)
  - `OLLAMA_BASE_URL` (optional for local models)
- [ ] Test model selection
- [ ] Test difficulty scoring
- [ ] Test vendor fallback
- [ ] Test budget downgrade
- [ ] Run tests: `npm test tests/multi-model-orchestration.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/multi-model-orchestration.test.ts
```

## Environment Variables

```bash
# Required
OPENAI_API_KEY=sk-...

# Optional (enables additional vendors)
ANTHROPIC_API_KEY=sk-ant-...
GOOGLE_AI_API_KEY=...
OLLAMA_BASE_URL=http://localhost:11434  # For local models
```

## Next Steps

- Enhance parity prompts (ensure same quality across vendors)
- Add historical complexity learning
- Implement vendor health monitoring
- Add model performance metrics
