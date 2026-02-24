# Defaults & Safety Lock
**Phase 3: Safe Defaults for New Users**

---

## Defaults for First-Time Users

### Definition
A user is considered "first-time" if:
- Account created < 7 days ago, OR
- No successful outcomes yet (0 completed goals)

### Strict Defaults Applied

#### Email Limits
- **First-time**: 5 emails/day
- **Established**: Plan-based (FREE: 10, PRO: 50, ELITE: 200)

#### SMS Limits
- **First-time**: 3 SMS/day
- **Established**: 20 SMS/day

#### Browser Action Limits
- **First-time**: 2 browser actions/day
- **Established**: 10 browser actions/day

#### Risk Tolerance
- **First-time**: `low` (requires approval for medium-risk actions)
- **Established**: `medium` (auto-execute low-risk, approve medium-risk)

#### Bounce Rate Threshold
- **First-time**: 5% (stops if bounce rate > 5%)
- **Established**: 10% (stops if bounce rate > 10%)

#### Reply Rate Threshold
- **First-time**: Same as established (2% after 20+ emails)
- **Established**: 2% after 20+ emails

---

## Default Relaxation Rules

### When Defaults Relax

Defaults relax only after **successful outcomes**:

1. **Account Age**: After 7 days (if no successful outcomes, stays strict)
2. **Successful Outcomes**: After 1+ completed goals with status `completed`
3. **No Negative Events**: No high bounce rates, no blocked emails, no do-not-contact violations

### How Defaults Relax

**Gradual Relaxation**:
- After 1 successful goal: Email limit increases to 10/day
- After 3 successful goals: Email limit increases to plan-based limit
- After 5 successful goals: Risk tolerance increases to `medium`
- After 10 successful goals: Full established user privileges

**Implementation**: `lib/executeos/execution-safety.ts`
- `isFirstTimeUser()` checks account age AND successful outcomes
- Defaults are applied based on this check

---

## Mandatory Preview for Outreach

### First-Time Users
- ✅ **Always** show lead preview before first outreach
- ✅ **Always** require approval for first 5 emails
- ✅ **Always** show email preview before sending

### Established Users
- ⚠️ Lead preview optional (but recommended)
- ⚠️ Approval required only for high-risk actions
- ⚠️ Email preview shown but can be auto-approved

**Implementation**: `lib/executeos/execution-safety.ts`
- `checkEmailSafety()` enforces preview for first-time users
- `requiresApproval()` requires approval for first-time medium-risk actions

---

## Mandatory Approval for Irreversible Actions

### Always Require Approval (All Users)
- ✅ Email sends (`email.send`)
- ✅ Form submissions (`web.submit_form`)
- ✅ File uploads (`web.upload_file`)
- ✅ Calendar event cancellations (`calendar.cancel_event`)
- ✅ Deal creation (`hubspot.create_deal`)

### First-Time Users Also Require Approval For
- ✅ Medium-risk actions (normally auto-executed)
- ✅ Calendar event creation (first 3 events)
- ✅ Document creation (first 5 documents)

**Implementation**: `lib/executeos/execution-safety.ts`
- `requiresApproval()` checks user status and action type
- `lib/executeos/capability-registry.ts` enforces approval for high-risk actions

---

## Conservative Pacing

### Email Warm-Up
- **First-time**: Very conservative (5 emails/day max)
- **Established**: Plan-based limits with warm-up pacing

### Rate Limiting
- **First-time**: 1 email per 10 minutes
- **Established**: Plan-based rate limiting

**Implementation**: `lib/executeos/email-safeguards.ts`
- `shouldSendEmail()` checks account age and warm-up status
- Enforces conservative pacing for new accounts

---

## Negative Intelligence Override Protection

### Rule: Negative Intelligence Can Never Be Overridden Silently

**Implementation**: `lib/executeos/execution-policy.ts`
- `checkNegativeIntelligence()` is called BEFORE any execution
- If negative intelligence blocks an action, it returns:
  ```typescript
  {
    mode: 'ask_user',
    reason: negativeCheck.reason || 'Action forbidden by negative intelligence',
    canProceed: false,
    userActionRequired: negativeCheck.reason || 'This action is not allowed',
  }
  ```

**Protection**:
- ✅ Negative intelligence check happens in `determineExecutionMode()`
- ✅ If blocked, execution mode is `ask_user` (requires explicit approval)
- ✅ User must explicitly approve even if negative intelligence blocks
- ✅ No silent override possible

**Example**:
- User: "Send email to competitor@example.com"
- Negative intelligence: "This appears to be a competitor. Are you sure?"
- System: "I paused because this might not be appropriate. Review and approve if you're sure."

---

## Safety Lock Summary

### First-Time User Protection
- ✅ Lower volume limits
- ✅ Stricter risk tolerance
- ✅ Mandatory previews
- ✅ Mandatory approvals for medium-risk
- ✅ Conservative pacing
- ✅ Lower bounce thresholds

### Default Relaxation
- ✅ Only after successful outcomes
- ✅ Gradual (not all at once)
- ✅ Based on account age AND success rate

### Negative Intelligence
- ✅ Never overridden silently
- ✅ Always requires explicit user approval
- ✅ Checked before every execution

---

## Implementation Files

- `lib/executeos/execution-safety.ts` - Safety checks and defaults
- `lib/executeos/execution-policy.ts` - Negative intelligence enforcement
- `lib/executeos/email-safeguards.ts` - Email warm-up and pacing
- `lib/executeos/capability-registry.ts` - Approval gating

---

## Testing

**QA Scenarios**:
- Scenario A: First-time user → Strict limits applied
- Scenario C: Approval required → First-time user requires approval for medium-risk
- Scenario E: Cap reached → First-time user hits lower limit

---

## Conclusion

**Status**: ✅ **SAFE DEFAULTS LOCKED IN**

All first-time users get:
- ✅ Strict limits
- ✅ Mandatory previews
- ✅ Mandatory approvals
- ✅ Conservative pacing
- ✅ Negative intelligence protection

Defaults relax only after successful outcomes.

**Ready for real users.**
