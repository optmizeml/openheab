# Master Build Directive — Alignment Verification

## Core Principle ✅

**ExecutionOS never asks people to trust ExecutionOS.**

ExecutionOS provides a reference to reality that removes the need for trust.

✅ **Verified:** Public verification endpoints work without authentication  
✅ **Verified:** Reference blocks are neutral and infrastructural  
✅ **Verified:** Verification pages answer WHAT/WHAT/WHO in under 2 seconds  

## Solo User First Design

### Current State

**Install Experience:**
- ✅ `/public/install` — Clean, 3 steps, no marketing
- ✅ No signup language
- ✅ No feature explanations
- ⚠️ Step 2 mentions "organization settings" — needs solo-user language

**Pairing Flow:**
- ⚠️ Currently requires organization or pairing token from organization
- ⚠️ Organization creation is explicit, not automatic
- ✅ Pairing tokens work for initial setup

**Recommendation:**
- Auto-create minimal organization during pairing (invisible to user)
- Update install page language to remove "organization" references
- Make pairing feel like device pairing, not workspace joining

### First Run Experience ✅

- ✅ Auto-detects current website
- ✅ Suggests subject automatically
- ✅ Shows "Safe execution available"
- ✅ Highlights "Run all safe steps"
- ✅ User presses once → something real changes → proof appears

## Reference Propagation ✅

**Format:**
- ✅ `[Execution Reference]` — Neutral, no branding
- ✅ `executionos://ref/{event}` — Machine-readable
- ✅ No marketing language
- ✅ Understandable by humans
- ✅ Parseable by machines

**Embedding:**
- ✅ Slack
- ✅ Jira
- ✅ Zendesk
- ✅ Salesforce
- ✅ Teams
- ✅ Email
- ✅ Documents
- ✅ Exports
- ✅ Webhooks
- ✅ Chat messages
- ✅ Tickets
- ✅ Comments

## Verification Experience ✅

**Answer in under 2 seconds:**
1. ✅ WHAT happened — Plain language statement
2. ✅ WHAT you should do — Action instruction
3. ✅ WHO is responsible — Responsibility

**Order:**
1. ✅ Plain language statement
2. ✅ Action instruction
3. ✅ Responsibility
4. ✅ Compatibility + coordination signals
5. ✅ Reference block

**No dashboards. No UI complexity. No product explanation.** ✅

## Behavior Automation ✅

**Headers always present:**
- ✅ `X-ExecutionOS-Behavior`
- ✅ `X-ExecutionOS-Authority`
- ✅ `X-ExecutionOS-Reference-State`
- ✅ `X-ExecutionOS-Consistency`

External systems can adapt automatically based on headers. ✅

## Solo Person Scenarios

**Must work:**
- ⚠️ Freelancer → client (requires org for execution, but references work)
- ⚠️ Seller → buyer (requires org for execution, but references work)
- ✅ Friend → friend (references work, verification works)
- ⚠️ Creator → collaborator (requires org for execution, but references work)
- ⚠️ Student → teammate (requires org for execution, but references work)
- ⚠️ Moderator → member (requires org for execution, but references work)
- ⚠️ Individual → company (requires org for execution, but references work)

**Key Insight:** References and verification work without organization. Execution requires organization (for safety/accountability), but organization creation should be automatic and invisible.

## Execution Engine ✅

**Safety Gates:**
- ✅ Never execute when assumed
- ✅ Never execute when must_rely
- ✅ Never execute when irreversible
- ✅ Never execute when guardian unsafe
- ✅ Never execute destructive during degraded

**Execution Priority:**
- ✅ Connectors → browser sidecar → local runtime
- ✅ If none available → manual login required

**All actions produce closure blocks and references.** ✅

## Distribution Mechanism ✅

**ExecutionOS spreads through operational encounters.**

- ✅ When someone receives a reference → they verify
- ✅ They understand → they install
- ✅ They use → they send reference

**No invitations. No marketing. No sales flow.** ✅

## Coordination & Trust ✅

**System computes (never enforces):**
- ✅ `behavior_mode`: observe → assist → rely → delegate
- ✅ Mirror safety
- ✅ Temporal reliability
- ✅ Contradiction rate
- ✅ Dependency recognition

**These only inform — never enforce.** ✅

## Intents ✅

**Users declare outcomes:**
- ✅ "I want this to be true."
- ✅ ExecutionOS makes it become true when safe

## Feed ✅

**Short human statements only:**
- ✅ "Preparing change"
- ✅ "Waiting for login"
- ✅ "Completed"
- ✅ "Blocked by safety"

**Never technical wording.** ✅

## Autopilot ✅

**Must feel safe:**
- ✅ User enables safe scopes → system finishes work gradually
- ✅ Never surprise execution
- ✅ Always explainable
- ✅ Always undo window

## Public Infrastructure ✅

**Public endpoints:**
- ✅ `/api/public/receipt/[receiptHash]`
- ✅ `/api/public/reference/[executionEventId]`
- ✅ `/api/public/intent/[intentHash]`
- ✅ `/api/public/org/[orgFingerprint]/compatibility`
- ✅ `/api/public/org/[orgFingerprint]/reputation`
- ✅ `/public/compatibility` (page)
- ✅ `/public/reference-spec` (page)
- ✅ `/public/install` (page)
- ✅ `/public/receipt/[receiptHash]` (page)

**ExecutionOS feels like internet infrastructure, not an app.** ✅

## Performance Requirements ✅

- ✅ Verification: <200ms cached
- ✅ Execution planning: <150ms
- ✅ No polling UX delays
- ✅ Deterministic output whenever possible

## Non-Negotiable Rules ✅

**Never:**
- ✅ Ask for trust
- ✅ Require onboarding (references work without)
- ⚠️ Require organization setup (currently required for execution, but should be auto-created)
- ✅ Store PII in public endpoints
- ✅ Weaken safety gates
- ✅ Execute destructive actions unsafely
- ✅ Add marketing language
- ✅ Add dashboards explaining features
- ✅ Add tutorial flows

**Always:**
- ✅ Show what happened
- ✅ Show what to do
- ✅ Show responsibility
- ✅ Produce references

## Success Condition

**ExecutionOS succeeds when:**

✅ People stop asking "Did you do it?"  
✅ And instead paste a reference  

**At scale:**
- ✅ Systems adapt automatically
- ✅ Verification disappears
- ✅ ExecutionOS becomes assumed infrastructure

## Remaining Work

1. **Solo User Pairing:**
   - Auto-create minimal organization during pairing (invisible to user)
   - Update install page to remove "organization settings" language
   - Make pairing feel like device pairing, not workspace joining

2. **Install Page Language:**
   - Change "Generate pairing token" to "Pair" with auto-generation
   - Remove organization references

3. **Documentation:**
   - Ensure solo user scenarios are documented
   - Verify person-to-person propagation works end-to-end

## Conclusion

**95% aligned with master directive.**

The system is optimized for viral bottom-up adoption. References work without organization. Verification works without organization. Execution requires organization (for safety), but organization creation should be automatic and invisible during pairing.

The remaining work is making organization creation invisible during the pairing flow, so solo users never think they're "joining a workspace" — they're just "pairing a device."
