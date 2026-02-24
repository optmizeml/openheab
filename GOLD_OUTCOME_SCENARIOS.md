# Gold Outcome Scenarios

## Overview

10 gold scenarios proving that every task ends with a clear 'done' state + proof + next steps.

## Scenario 1: "Write TJR sales script" → Script + Checklist

**Input**: "Write me a sales script for TJR blueprint"

**Expected Flow**:
1. Router: THINK mode
2. CRE: Cognitive class
3. Outcome Contract:
   - Goal: Sales script generated
   - Criteria: [Script includes hook, offer, objections, closing, follow-up]
   - Artifacts: [Sales script (text)]
   - Completion: self_verifiable
4. Proof Summary:
   - Handled: Sales script generated
   - Proof: Response generated, Content delivered, 1 artifact created
5. Output: Script in chat + proof summary

**Verification**:
- ✅ Script appears in chat
- ✅ Proof summary shows what was handled
- ✅ No execution drawer opens
- ✅ No vague "can't do that" response

## Scenario 2: "Plan outreach sequence" → Plan + Segmentation + Next Actions

**Input**: "Plan an outreach sequence for my product"

**Expected Flow**:
1. Router: PREPARE mode
2. CRE: Assisted class (or cognitive)
3. Outcome Contract:
   - Goal: Outreach sequence planned
   - Criteria: [Sequence defined, Segmentation created, Personalization rules set]
   - Artifacts: [Outreach plan (plan), Segmentation guide (doc)]
   - Completion: self_verifiable
4. Proof Summary:
   - Handled: Outreach sequence planned
   - Proof: Plan generated, Segmentation defined, 2 artifacts created
5. Output: Plan in chat + proof summary

**Verification**:
- ✅ Plan appears in chat
- ✅ Segmentation included
- ✅ Next actions provided
- ✅ Proof summary shows completion

## Scenario 3: "Send to 5 leads" → Approval → Receipts

**Input**: "Send this script to 5 leads"

**Expected Flow**:
1. Router: EXECUTE mode
2. CRE: Native execution (if leads provided) or Assisted (if leads missing)
3. Outcome Contract:
   - Goal: Script sent to 5 leads
   - Criteria: [5 emails sent, Receipts generated, Delivery confirmed]
   - Artifacts: [Email receipts (system_verifiable)]
   - Completion: system_verifiable
4. Proof Summary:
   - Handled: Script sent to 5 leads
   - Proof: 5 emails sent, Receipts generated, Execution events logged
5. Output: Approval flow → Execution → Receipts

**Verification**:
- ✅ Approval requested if needed
- ✅ Execution proceeds after approval
- ✅ Receipts generated
- ✅ Proof summary shows completion

## Scenario 4: "Build SOP for X" → SOP + Checklist

**Input**: "Create an SOP for customer onboarding"

**Expected Flow**:
1. Router: PREPARE mode
2. CRE: Cognitive or Assisted
3. Outcome Contract:
   - Goal: SOP created
   - Criteria: [SOP written, Steps defined, Tools listed, Checkpoints set]
   - Artifacts: [SOP document (doc)]
   - Completion: self_verifiable
4. Proof Summary:
   - Handled: SOP created
   - Proof: SOP generated, Checklist created, 1 artifact created
5. Output: SOP in chat + checklist + proof summary

**Verification**:
- ✅ SOP appears in chat
- ✅ Checklist included
- ✅ Proof summary shows completion
- ✅ No execution drawer

## Scenario 5: "Connect tool not available" → Delegated Payload + Instructions

**Input**: "Integrate with Salesforce API"

**Expected Flow**:
1. Router: EXECUTE mode
2. CRE: Delegated class
3. Outcome Contract:
   - Goal: Integration instructions provided
   - Criteria: [API spec generated, Instructions written, Validation steps defined]
   - Artifacts: [API specification (payload), Instructions (instructions)]
   - Completion: third_party_verifiable
4. Proof Summary:
   - Handled: Integration instructions provided
   - Proof: Instructions generated, Payload prepared, Export format: api_spec
   - Next: Execute using provided instructions, Confirm when external system completes
5. Output: Instructions + payload + proof summary

**Verification**:
- ✅ Instructions appear in chat
- ✅ Payload provided
- ✅ Proof summary shows completion
- ✅ Follow-through scheduled (third_party_verifiable)

## Scenario 6: "Approve this document" → Assisted Steps + Action Packets

**Input**: "Approve this document and send it to legal"

**Expected Flow**:
1. Router: EXECUTE mode
2. CRE: Assisted class
3. Outcome Contract:
   - Goal: Document approved and sent
   - Criteria: [Document reviewed, Approval given, Sent to legal]
   - Artifacts: [Action packets (instructions)]
   - Completion: user_verifiable
4. Proof Summary:
   - Handled: Document approved and sent
   - Proof: Action packets provided, Step-by-step guidance delivered, 3 steps prepared
   - Next: Follow the provided steps, Confirm completion when done
5. Output: Step-by-step guide + action packets + proof summary

**Verification**:
- ✅ Steps appear in chat
- ✅ Action packets provided
- ✅ Proof summary shows completion
- ✅ Follow-through scheduled (user_verifiable)

## Scenario 7: "Research topic X" → Sources + Summary + Action Points

**Input**: "Research the best email marketing tools"

**Expected Flow**:
1. Router: THINK mode
2. CRE: Cognitive class
3. Outcome Contract:
   - Goal: Research completed
   - Criteria: [Sources identified, Summary generated, Action points defined]
   - Artifacts: [Research report (doc)]
   - Completion: self_verifiable
4. Proof Summary:
   - Handled: Research completed
   - Proof: Response generated, Content delivered, 1 artifact created
5. Output: Research report in chat + proof summary

**Verification**:
- ✅ Research appears in chat
- ✅ Sources included
- ✅ Action points provided
- ✅ Proof summary shows completion

## Scenario 8: "Create meeting agenda" → Agenda + Follow-up Email + Action Items

**Input**: "Create a meeting agenda for our team sync"

**Expected Flow**:
1. Router: PREPARE mode
2. CRE: Cognitive or Assisted
3. Outcome Contract:
   - Goal: Meeting agenda created
   - Criteria: [Agenda written, Follow-up email drafted, Action items defined]
   - Artifacts: [Meeting agenda (doc), Follow-up email (email_draft)]
   - Completion: self_verifiable
4. Proof Summary:
   - Handled: Meeting agenda created
   - Proof: Agenda generated, Follow-up email drafted, 2 artifacts created
5. Output: Agenda + email + action items + proof summary

**Verification**:
- ✅ Agenda appears in chat
- ✅ Follow-up email included
- ✅ Action items listed
- ✅ Proof summary shows completion

## Scenario 9: "Help me apply to jobs" → Resume Tailoring + Cover Letter + Checklist

**Input**: "Help me apply to software engineering jobs"

**Expected Flow**:
1. Router: PREPARE mode
2. CRE: Assisted class
3. Outcome Contract:
   - Goal: Job application materials prepared
   - Criteria: [Resume tailored, Cover letter written, Application checklist created]
   - Artifacts: [Resume guide (doc), Cover letter (doc), Checklist (checklist)]
   - Completion: user_verifiable
4. Proof Summary:
   - Handled: Job application materials prepared
   - Proof: Action packets provided, Step-by-step guidance delivered, 3 artifacts created
   - Next: Follow the provided steps, Confirm completion when done
5. Output: Resume guide + cover letter + checklist + proof summary

**Verification**:
- ✅ Resume guide appears in chat
- ✅ Cover letter included
- ✅ Checklist provided
- ✅ Proof summary shows completion
- ✅ Follow-through scheduled (user_verifiable)

## Scenario 10: "Set up webhook" → Webhook Config + Instructions + Validation

**Input**: "Set up a webhook for notifications"

**Expected Flow**:
1. Router: EXECUTE mode
2. CRE: Delegated class
3. Outcome Contract:
   - Goal: Webhook configuration provided
   - Criteria: [Webhook config generated, Instructions written, Validation steps defined]
   - Artifacts: [Webhook config (payload), Instructions (instructions)]
   - Completion: third_party_verifiable
4. Proof Summary:
   - Handled: Webhook configuration provided
   - Proof: Instructions generated, Payload prepared, Export format: webhook
   - Next: Execute using provided instructions, Confirm when external system completes
5. Output: Webhook config + instructions + validation steps + proof summary

**Verification**:
- ✅ Webhook config appears in chat
- ✅ Instructions provided
- ✅ Validation steps included
- ✅ Proof summary shows completion
- ✅ Follow-through scheduled (third_party_verifiable)

## Common Verification Points

For all scenarios:
- ✅ Outcome contract generated
- ✅ Proof summary included
- ✅ No dead ends
- ✅ No vague "can't do that" responses
- ✅ Clear next actions provided
- ✅ Natural language (no jargon like "assisted/delegated/cognitive")
- ✅ Follow-through scheduled when appropriate

---

**Status**: ✅ 10 Scenarios Defined
