# Beta Go / No-Go Checklist

## PHASE 7: Final Verification

### Trust Tests

- [ ] All automated trust tests pass
  - [ ] THINK mode: Zero execution
  - [ ] PREPARE mode: Planning only
  - [ ] EXECUTE mode: Explicit intent required
  - [ ] Email guarantee: All conditions met
- [ ] All manual trust tests pass
  - [ ] Content-only flow
  - [ ] Ambiguous flow
  - [ ] Explicit execute flow
  - [ ] STOP ALL mid-execution

### Email Misfires

- [ ] No email sent for THINK mode
- [ ] No email sent for PREPARE mode
- [ ] No email sent without EXECUTE mode
- [ ] No email sent without explicit intent
- [ ] No email sent without recipients
- [ ] Email send requires all conditions (mode + intent + recipients + approval)

### Demo Parity

- [ ] Demo uses same router as production
- [ ] Demo uses same clarifier as production
- [ ] Demo uses same conversation handler as production
- [ ] Demo behaves like ChatGPT for THINK/PREPARE
- [ ] Demo does NOT show execution UI for THINK/PREPARE
- [ ] Demo does NOT push "Connect Google" for THINK/PREPARE
- [ ] Demo regression test passes: "make me a sales script" → chat only

### Performance

- [ ] THINK: Streaming starts < 300ms
- [ ] THINK: ≤ 1 LLM call
- [ ] PREPARE: ≤ 2 LLM calls
- [ ] EXECUTE: No duplicate steps
- [ ] EXECUTE: No polling storms
- [ ] p95 latency acceptable (THINK < 5s, PREPARE < 8s, EXECUTE < 15s)

### STOP ALL

- [ ] STOP ALL halts execution immediately
- [ ] No new actions after STOP ALL
- [ ] No background execution continues
- [ ] Clear message: "I stopped"

### Clarifier Chips

- [ ] Clarifying questions appear for ambiguous requests
- [ ] Chips/buttons render correctly
- [ ] Chip selection modifies routing/plan correctly
- [ ] No execution without chip selection

### Execution Without Explicit Intent

- [ ] No execution for pure content requests
- [ ] No execution for planning requests
- [ ] No execution on ambiguity
- [ ] No execution on failure fallback

### Failure Modes

- [ ] Router failure → THINK fallback (no execution)
- [ ] Model timeout → THINK fallback (no execution)
- [ ] Cache failure → Continue without cache (no execution)
- [ ] Planner failure → THINK fallback (no execution)
- [ ] Verifier failure → THINK fallback (no execution)

### Debug Bundle

- [ ] Debug bundle includes router output + confidence
- [ ] Debug bundle includes mode selected
- [ ] Debug bundle includes fast path used
- [ ] Debug bundle includes cache hits
- [ ] Debug bundle includes timings per stage
- [ ] Debug bundle includes capabilities attempted
- [ ] Debug bundle includes execution blocked reason (if any)
- [ ] One-click "Generate Debug Bundle" works in dev panel

### Code Quality

- [ ] TypeScript: 0 errors
- [ ] Lint: Clean
- [ ] Build: Passes
- [ ] Tests: All passing

---

## Decision

**If ALL boxes checked**: ✅ **GO**

**If ANY box unchecked**: ❌ **NO-GO**

**Blockers** (must fix before beta):
- [ ] List any unchecked items above

**Non-blockers** (can fix post-beta):
- [ ] List any minor issues

---

**Status**: ⏳ Awaiting Verification

**Last Updated**: [Date]

**Verified By**: [Name]
