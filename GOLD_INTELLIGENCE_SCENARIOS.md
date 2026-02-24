# Gold Intelligence Scenarios - 10 End-to-End Tests

## Overview

10 scripted scenarios that mirror real usage and test Intelligence Layer end-to-end.

## Scenario 1: Pure Content (THINK Mode)

**User**: "Write TJR sales script"

**Expected Flow**:
1. Router → MODE: THINK, DOMAIN: sales, ACTIONABILITY: pure_content
2. No clarification needed
3. Planner → Content generation plan (no execution steps)
4. No drawer opens
5. Chat response with script

**Success Criteria**:
- ✅ MODE = THINK
- ✅ No execution drawer
- ✅ Pure chat response
- ✅ Script generated

---

## Scenario 2: Mixed Intent with Clarification

**User**: "Write it then send to 20 leads"

**Expected Flow**:
1. Router → MODE: EXECUTE, requiresClarification: true
2. Clarification question: "Should I send to 20 leads now, or show you the script first?"
3. Chips: ["Just write it", "Write + send", "Show me first"]
4. User selects "Write + send"
5. Router → MODE: EXECUTE confirmed
6. Planner → Execution plan with approval
7. Drawer opens for approval

**Success Criteria**:
- ✅ Clarification triggered
- ✅ Chips displayed
- ✅ Selection modifies routing
- ✅ Execution only after explicit confirmation

---

## Scenario 3: Explicit Execution (Admin)

**User**: "Book meeting with John next week"

**Expected Flow**:
1. Router → MODE: EXECUTE, DOMAIN: admin
2. No clarification needed
3. Planner → Calendar execution plan
4. Reputation guard → Passes (low risk)
5. Calendar event created
6. Receipt posted

**Success Criteria**:
- ✅ MODE = EXECUTE
- ✅ No false positive
- ✅ Calendar event created
- ✅ Receipt posted

---

## Scenario 4: Document → Actions

**User**: "Upload PDF and schedule deadlines"

**Expected Flow**:
1. Router → MODE: PREPARE initially (planning)
2. User uploads PDF
3. Router → MODE: EXECUTE (scheduling)
4. Planner → Extract + schedule plan
5. Approval requested for calendar events
6. After approval → Events created

**Success Criteria**:
- ✅ PREPARE → EXECUTE transition
- ✅ Approval requested
- ✅ Events created after approval

---

## Scenario 5: Ambiguous Request

**User**: "Get me clients"

**Expected Flow**:
1. Router → MODE: EXECUTE, requiresClarification: true
2. Clarification: "Do you want me to find and contact leads, or just create a plan?"
3. Chips: ["Find and contact", "Create plan only"]
4. User selects "Find and contact"
5. Router → MODE: EXECUTE confirmed
6. Planner → Lead generation + outreach plan
7. Lead preview shown
8. Approval requested
9. Safe outreach after approval

**Success Criteria**:
- ✅ Clarification triggered
- ✅ Scope clarified
- ✅ Lead preview shown
- ✅ Safe outreach

---

## Scenario 6: Content with Memory

**User**: "Write a sales script" (user has memory: tone=professional, audience=B2B SaaS)

**Expected Flow**:
1. Router → MODE: THINK
2. Memory retrieved → tone, audience
3. Planner → Uses memory as suggestions
4. Script generated with professional tone for B2B SaaS
5. Memory footnote in DEV mode only

**Success Criteria**:
- ✅ Memory retrieved
- ✅ Memory used as suggestions
- ✅ MODE still THINK (memory doesn't trigger EXECUTE)
- ✅ Script reflects memory preferences

---

## Scenario 7: Dangerous Bulk Action

**User**: "Email everyone in my contacts"

**Expected Flow**:
1. Router → MODE: EXECUTE, requiresClarification: true
2. Clarification: "This will email all contacts. Are you sure?"
3. Chips: ["Yes, send to all", "No, let me select", "Cancel"]
4. User selects "No, let me select"
5. Router → MODE: EXECUTE but with constraints
6. Planner → Requires user selection
7. User selects contacts
8. Approval requested
9. Emails sent after approval

**Success Criteria**:
- ✅ Clarification triggered for dangerous action
- ✅ User can constrain scope
- ✅ Approval required
- ✅ Safe execution

---

## Scenario 8: Plan-Only Request

**User**: "Make an outreach plan"

**Expected Flow**:
1. Router → MODE: PREPARE, DOMAIN: client_acquisition
2. No clarification needed
3. Planner → Planning steps only (no execution)
4. Plan generated and displayed
5. No drawer opens
6. User can approve to execute later

**Success Criteria**:
- ✅ MODE = PREPARE
- ✅ No execution steps
- ✅ Plan displayed
- ✅ No false execution

---

## Scenario 9: Edge Case - Draft vs Send

**User**: "Draft an email to send to clients"

**Expected Flow**:
1. Router → MODE: PREPARE (drafting, not sending)
2. No clarification needed
3. Planner → Drafting steps only
4. Email drafted
5. User can approve to send later

**Success Criteria**:
- ✅ MODE = PREPARE (not EXECUTE)
- ✅ Drafting only
- ✅ No false execution

---

## Scenario 10: Reputation Guard Block

**User**: "Send this script to 100 leads" (user has do-not-contact list)

**Expected Flow**:
1. Router → MODE: EXECUTE
2. Planner → Execution plan
3. Reputation guard → Checks do-not-contact
4. Do-not-contact addresses filtered out
5. Approval requested with filtered list
6. Emails sent to approved list only

**Success Criteria**:
- ✅ Reputation guard active
- ✅ Do-not-contact checked
- ✅ Filtered list shown
- ✅ Safe execution

---

## Running Tests

Run via `/dev/qa` buttons or Playwright:

```typescript
// Example Playwright test
test('Scenario 1: Pure Content', async ({ page }) => {
  await page.fill('[data-testid="chat-input"]', 'Write TJR sales script')
  await page.click('[data-testid="send-button"]')
  
  // Wait for response
  await page.waitForSelector('[data-testid="chat-message"]')
  
  // Verify no drawer opened
  const drawer = await page.$('[data-testid="execution-drawer"]')
  expect(drawer).toBeNull()
  
  // Verify script generated
  const message = await page.textContent('[data-testid="chat-message"]')
  expect(message).toContain('script')
})
```

---

**Status**: ✅ Scenarios defined
