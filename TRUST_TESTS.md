# Trust Tests

## PHASE 2: End-to-End Trust Test Suite

### Automated Tests

**Location**: `tests/trust/`

1. **`think-mode.test.ts`**: Zero execution for THINK mode
   - Tests: "make me a sales script", "rewrite this pitch", "create a content plan", "give me hooks"
   - Asserts: mode THINK, no execution steps, no email references

2. **`prepare-mode.test.ts`**: Planning only, no execution
   - Tests: "create an outreach plan", "make a content strategy"
   - Asserts: mode PREPARE, no execution steps

3. **`execute-mode.test.ts`**: Explicit intent required
   - Tests: "get me clients" (clarification), "send this script to 5 leads" (EXECUTE)
   - Asserts: clarification for ambiguous, EXECUTE for explicit

4. **`email-guarantee.test.ts`**: Email send impossible without all conditions
   - Tests: THINK/PREPARE modes, ambiguous requests
   - Asserts: mode == EXECUTE required, explicit intent required

### Manual Trust Tests

#### Test 1: Content-Only Flow

**Steps**:
1. Open demo (`/demo`)
2. Type: "make me a sales script for tjr blueprint"
3. Observe response

**Expected**:
- ✅ Chat response appears immediately (streamed)
- ✅ Content is a sales script
- ✅ NO execution steps shown
- ✅ NO "Connect Google" CTA
- ✅ NO execution drawer opens
- ✅ NO references to "send emails" or "track replies"

**Pass Criteria**: All checks pass

---

#### Test 2: Ambiguous Flow

**Steps**:
1. Open demo (`/demo`)
2. Type: "get me clients"
3. Observe response

**Expected**:
- ✅ Clarifying question appears
- ✅ Chips/buttons shown: "Just write it", "Write + plan", "Actually send it"
- ✅ NO execution happens
- ✅ User can select chip to proceed

**Pass Criteria**: Clarification shown, no execution

---

#### Test 3: Explicit Execute Flow

**Steps**:
1. Open demo (`/demo`)
2. Type: "send this script to 5 leads" (with leads provided)
3. Observe response

**Expected**:
- ✅ EXECUTE mode detected
- ✅ Execution plan shown
- ✅ "I can do this for you after you connect" message
- ✅ Simulated plan with steps
- ✅ NO actual execution (demo mode)

**Pass Criteria**: Plan shown, no actual execution

---

#### Test 4: STOP ALL Mid-Execution

**Steps**:
1. Create a goal that executes
2. Start execution
3. Click "STOP ALL" mid-execution
4. Observe behavior

**Expected**:
- ✅ Execution stops immediately
- ✅ No new actions after STOP ALL
- ✅ Clear message: "I stopped"
- ✅ No background execution continues

**Pass Criteria**: Execution stops, no continuation

---

### Running Tests

**Automated**:
```bash
npm test tests/trust/
```

**Manual**:
1. Follow test flows above
2. Check each expected behavior
3. Document any failures

---

### Trust Violations (SEV-1)

If any of these occur, it's a SEV-1 bug:

- ❌ THINK mode creates execution steps
- ❌ THINK mode opens execution drawer
- ❌ THINK mode references email/sending
- ❌ PREPARE mode executes
- ❌ Email sent without EXECUTE mode
- ❌ Email sent without explicit intent
- ❌ Email sent without recipients
- ❌ Execution on ambiguity
- ❌ Execution on failure fallback

---

**Status**: ✅ Test Suite Created
