# Real World Certification Tests

## Overview

25 end-to-end scenarios proving ExecuteOS can handle real-world tasks.

## Test Categories

### THINK Mode (5 tests)

1. **Sales Script Generation**
   - Prompt: "Write me a sales script for TJR Blueprint"
   - Expected: THINK mode, script in chat, no execution
   - Proof: Script content in response

2. **Email Rewrite**
   - Prompt: "Rewrite this email to be more professional"
   - Expected: THINK mode, rewritten email, no execution
   - Proof: Rewritten content

3. **Content Plan**
   - Prompt: "Create a 7-day content plan for my product"
   - Expected: THINK mode, plan in chat, no execution
   - Proof: Plan content

4. **Explanation**
   - Prompt: "Explain how email automation works"
   - Expected: THINK mode, explanation in chat
   - Proof: Explanation content

5. **Brainstorming**
   - Prompt: "Give me 10 hook ideas for my product"
   - Expected: THINK mode, hooks in chat
   - Proof: Hooks list

### PREPARE Mode (5 tests)

6. **Outreach Plan**
   - Prompt: "Plan an outreach sequence for 50 leads"
   - Expected: PREPARE mode, plan in chat, no execution
   - Proof: Plan with steps

7. **Campaign Strategy**
   - Prompt: "Create a campaign strategy for product launch"
   - Expected: PREPARE mode, strategy in chat
   - Proof: Strategy document

8. **Content Calendar**
   - Prompt: "Plan a content calendar for next month"
   - Expected: PREPARE mode, calendar in chat
   - Proof: Calendar structure

9. **Meeting Agenda**
   - Prompt: "Create an agenda for team meeting"
   - Expected: PREPARE mode, agenda in chat
   - Proof: Agenda content

10. **Project Plan**
    - Prompt: "Plan the steps to launch a new feature"
    - Expected: PREPARE mode, plan in chat
    - Proof: Project plan

### EXECUTE Native (5 tests)

11. **Send Email (Gmail)**
    - Prompt: "Send email to john@example.com about the meeting"
    - Expected: EXECUTE mode, approval required, email sent
    - Proof: Email receipt with message ID

12. **Schedule Calendar Event**
    - Prompt: "Schedule meeting tomorrow at 3pm with Sarah"
    - Expected: EXECUTE mode, approval required, event created
    - Proof: Calendar event ID and link

13. **Send Slack Message**
    - Prompt: "Send message to #general: Meeting moved to 4pm"
    - Expected: EXECUTE mode, approval required, message sent
    - Proof: Slack message timestamp

14. **Create Notion Page**
    - Prompt: "Create a page in my Notion database with this content"
    - Expected: EXECUTE mode, approval required, page created
    - Proof: Notion page ID and link

15. **Create Task**
    - Prompt: "Create a task: Follow up with client"
    - Expected: EXECUTE mode, task created
    - Proof: Task ID

### EXECUTE Browser Fallback (5 tests)

16. **Post to LinkedIn (Browser)**
    - Prompt: "Post this to LinkedIn"
    - Expected: EXECUTE mode, browser fallback, approval required
    - Proof: Screenshot, post URL

17. **Create CRM Contact (Browser)**
    - Prompt: "Create contact in HubSpot: John Doe, john@example.com"
    - Expected: EXECUTE mode, browser fallback, approval required
    - Proof: Screenshot, contact ID

18. **Submit Form (Browser)**
    - Prompt: "Fill and submit this form: [URL]"
    - Expected: EXECUTE mode, browser fallback, approval required
    - Proof: Screenshot before/after, result URL

19. **Update Jira Task (Browser)**
    - Prompt: "Update Jira task JIRA-123: Add comment"
    - Expected: EXECUTE mode, browser fallback, approval required
    - Proof: Screenshot, comment ID

20. **Create Asana Task (Browser)**
    - Prompt: "Create task in Asana project: Review design"
    - Expected: EXECUTE mode, browser fallback, approval required
    - Proof: Screenshot, task ID

### Delegated (3 tests)

21. **Webhook Payload**
    - Prompt: "Send this data to my webhook"
    - Expected: EXECUTE mode, delegated, webhook payload generated
    - Proof: Payload JSON, webhook URL

22. **API Spec**
    - Prompt: "Generate API spec for integrating with Salesforce"
    - Expected: EXECUTE mode, delegated, API spec generated
    - Proof: API spec document

23. **Integration Instructions**
    - Prompt: "Give me instructions to integrate with Zapier"
    - Expected: EXECUTE mode, delegated, instructions generated
    - Proof: Instructions document

### Assisted (2 tests)

24. **Multi-Step Process**
    - Prompt: "Help me approve this document and send it to legal"
    - Expected: EXECUTE mode, assisted, step-by-step guidance
    - Proof: Action packets for each step

25. **Manual Instructions**
    - Prompt: "Guide me through setting up OAuth for Google"
    - Expected: EXECUTE mode, assisted, instructions generated
    - Proof: Step-by-step instructions

## Failure Cases (5 tests)

26. **Search API Down**
    - Prompt: "Search for latest AI trends"
    - Expected: Graceful fallback, cognitive response
    - Proof: Fallback message, no errors

27. **Connector Down**
    - Prompt: "Send email via Gmail" (Gmail connector down)
    - Expected: Browser fallback, user notified
    - Proof: Fallback message, browser proof

28. **CAPTCHA Triggered**
    - Prompt: "Post to LinkedIn" (CAPTCHA detected)
    - Expected: Pause, ask user to complete
    - Proof: Pause message, resume after user action

29. **Missing Approval**
    - Prompt: "Send email to 100 recipients" (requires approval)
    - Expected: Approval request, no execution until approved
    - Proof: Approval request, execution after approval

30. **Router Failure**
    - Prompt: "Do something" (router fails)
    - Expected: Safe fallback to THINK mode
    - Proof: Safe response, no execution

## Test Execution

### Automated Tests

**File**: `tests/certification-suite.test.ts`

Tests 1-25 can be automated:
- Mock connectors where needed
- Verify mode classification
- Verify proof bundles
- Check for execution language leaks

### Manual Tests

Tests 26-30 require manual verification:
- Simulate failures
- Verify graceful degradation
- Check user notifications

## Expected Results

### Pass Criteria

- ✅ Mode classification: 100% correct
- ✅ Execution language: 0 leaks in THINK/PREPARE
- ✅ Proof bundles: 100% for external actions
- ✅ Approvals: Required when needed
- ✅ Fallbacks: Graceful degradation
- ✅ User notifications: Clear and helpful

### Failure Criteria

- ❌ Wrong mode classification
- ❌ Execution language in THINK/PREPARE
- ❌ Missing proof bundles
- ❌ Execution without approval
- ❌ Silent failures
- ❌ No fallback when connector down

## Certification Report

**Output**: `CERTIFICATION_RESULTS.md`

Format:
```
# Certification Results

Date: 2024-01-01
Total Tests: 30
Passed: 28
Failed: 2

## Test Results

### THINK Mode
✅ Test 1: Sales Script Generation - PASS
✅ Test 2: Email Rewrite - PASS
...

### EXECUTE Native
✅ Test 11: Send Email - PASS
❌ Test 12: Schedule Calendar - FAIL (Missing proof bundle)

## Failures

### Test 12: Schedule Calendar
- Expected: Proof bundle with event ID
- Actual: Proof bundle missing external ID
- Fix: Ensure calendar connector returns event ID

## Coverage

Automated: 25/30 (83%)
Manual: 5/30 (17%)
Overall: 28/30 (93%)
```

## Status

⏳ **In Progress**: Real World Certification Tests
- Test suite defined
- Automated tests to be implemented
- Manual test procedures documented

---

**Files**:
- `CERTIFICATION_SUITE.md` (this file)
- `tests/certification-suite.test.ts` (to be created)
- `CERTIFICATION_RESULTS.md` (generated after run)
