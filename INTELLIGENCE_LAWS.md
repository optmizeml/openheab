# Immutable Intelligence Laws

## Overview

These laws are codified and enforced to prevent ExecuteOS from doing the wrong thing, misunderstanding intent, executing when it shouldn't, producing low-quality outputs, and repeating mistakes.

## The Five Laws

### LAW 1: If Unsure, Ask — Never Guess

**Enforcement**:
- Confidence < 0.75 → MUST ask clarification OR stay in THINK mode
- Confidence < 0.6 → MUST provide partial answer + question
- Never proceed with execution if confidence < 0.95 (EXECUTE mode)

**Implementation**:
- `confidence-controller.ts`: Enforces confidence thresholds
- `router.ts`: Requires clarification below thresholds
- `conversation-handler.ts`: Blocks execution if confidence too low

**Tests**: `tests/intelligence-laws.test.ts` - Test LAW 1

---

### LAW 2: Content ≠ Execution

**Enforcement**:
- THINK mode: NO execution language, NO references to sending/scheduling
- PREPARE mode: NO execution, NO background jobs
- Quality gate: Blocks execution language in THINK/PREPARE responses
- Perfection gate: Final check before sending

**Implementation**:
- `response-quality-gate.ts`: Detects execution language
- `perfection-gate.ts`: Final verification
- `self-critique.ts`: Silent check after response

**Tests**: `tests/intelligence-laws.test.ts` - Test LAW 2

---

### LAW 3: Execution Requires Explicit Instruction

**Enforcement**:
- EXECUTE mode ONLY if user explicitly requests real-world action
- Action verbs must be explicit: send, book, apply, upload, post, message, schedule
- Ambiguous requests → clarification required
- Beta strict mode: 0.95 confidence threshold for EXECUTE

**Implementation**:
- `router.ts`: EXECUTE mode detection
- `universal-classifier.ts`: Behavioral laws enforcement
- `beta-strict.ts`: Enhanced thresholds

**Tests**: `tests/intelligence-laws.test.ts` - Test LAW 3

---

### LAW 4: Safety Beats Helpfulness

**Enforcement**:
- If task is unsafe, irreversible, ambiguous, or reputation-damaging → PAUSE
- Never silently proceed on failure → fallback to THINK mode
- Circuit breaker → safe fallback
- STOP ALL → immediate halt

**Implementation**:
- `reliability.ts`: Circuit breakers and fallbacks
- `execution-safety-cert.md`: Verified safety guarantees
- `conversation-handler.ts`: Safe fallbacks on error

**Tests**: `tests/intelligence-laws.test.ts` - Test LAW 4

---

### LAW 5: Never Repeat the Same Mistake Twice

**Enforcement**:
- User correction → learn rule → apply to future turns
- Error → rule conversion engine stores pattern
- Learned rules applied automatically
- Success rate tracked, low-success rules disabled

**Implementation**:
- `error-learning.ts`: Converts errors to rules
- `user-calibration.ts`: Tracks corrections
- `feedback-loop.ts`: Analyzes patterns

**Tests**: `tests/intelligence-laws.test.ts` - Test LAW 5

---

## Automated Tests

All laws are tested in `tests/intelligence-laws.test.ts`:

```typescript
describe('Intelligence Laws', () => {
  test('LAW 1: If unsure, ask', () => {
    // Test confidence < 0.75 triggers clarification
  })
  
  test('LAW 2: Content ≠ Execution', () => {
    // Test execution language blocked in THINK mode
  })
  
  test('LAW 3: Execution requires explicit instruction', () => {
    // Test EXECUTE only with explicit action verbs
  })
  
  test('LAW 4: Safety beats helpfulness', () => {
    // Test safe fallbacks on failure
  })
  
  test('LAW 5: Never repeat mistakes', () => {
    // Test error learning and rule application
  })
})
```

---

## Enforcement Points

1. **Router**: Applies LAW 1, LAW 3
2. **Confidence Controller**: Enforces LAW 1 thresholds
3. **Quality Gate**: Enforces LAW 2
4. **Perfection Gate**: Final check for LAW 2, LAW 4
5. **Self-Critique**: Silent enforcement of all laws
6. **Error Learning**: Enforces LAW 5
7. **User Calibration**: Adjusts thresholds based on user feedback

---

**Status**: ✅ Codified and Enforced
