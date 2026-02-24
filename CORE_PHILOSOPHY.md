# AUTOPILOT - Core Philosophy & Architecture

**Version:** 1.0  
**Status:** Governing Document - Source of Truth  
**Last Updated:** 2024

---

## ════════════════════════════════════════════
## CORE PHILOSOPHY (NON-NEGOTIABLE)
## ════════════════════════════════════════════

### 1. EXECUTION FIRST
- The system executes tasks by default.
- Drafts are an internal implementation detail, not a user-facing concept.
- The user supervises outcomes, not steps.

### 2. EXECUTE → NOTIFY → UNDO
- Autopilot does not ask permission for safe actions.
- It executes, informs the user, and provides undo/override.
- Asking before acting is the exception.

### 3. TRUST OVER FEATURES
- If a feature risks user trust, do not implement it.
- Sensitive actions always require approval.
- Undo, transparency, and learning are mandatory.

### 4. UNIVERSAL, NOT FRAGILE
- The system must support "anything" by routing tasks through a common execution framework.
- Do NOT hardcode narrow features when a generic executor can be used.

### 5. NO OVERBUILDING
- Build extensible primitives, not bloated features.
- One engine, many use cases.

---

## ════════════════════════════════════════════
## WHAT "DOES EVERYTHING" MEANS (CLARITY)
## ════════════════════════════════════════════

### "Everything" does NOT mean:
- Every integration on earth
- Auto-committing legal or financial actions
- Reckless autonomy

### "Everything" DOES mean:
- Any task that can be expressed as:
  **INPUT → CONSTRAINTS → OUTPUT → EXECUTION**

### Examples:
- Handle emails
- Finish assignments
- Create a business plan
- Research a market
- Draft legal documents (not submit)
- Build a website
- Prepare outreach campaigns
- Organise projects
- Run admin
- Generate reports
- Manage ongoing operations

**The system must be DOMAIN-AGNOSTIC.**

---

## ════════════════════════════════════════════
## SYSTEM ARCHITECTURE (MANDATORY)
## ════════════════════════════════════════════

Autopilot must be built around **ONE core execution pipeline**:

### 1. TASK INTAKE
**From:**
- User commands
- Orchestrator (automatic)
- External signals (emails, calendar, Slack)

**Output:** Tasks normalized into standard internal format

### 2. TASK ANALYSIS
**Determine:**
- Intent
- Required steps
- Risk level
- Required integrations
- Confidence score

### 3. POLICY + CONFIDENCE EVALUATION
**Classify task as:**
- SAFE
- SENSITIVE
- FORBIDDEN

**Calculate confidence score (0–1) based on:**
- Past outcomes
- Overrides
- User rules
- Task clarity

### 4. EXECUTION STRATEGY
- **SAFE + high confidence** → auto-execute
- **SAFE + medium confidence** → execute + notify
- **SENSITIVE** → queue approval
- **FORBIDDEN** → block and explain

### 5. ACTION EXECUTION
**Execute via:**
- Integrations
- Internal generators
- Multi-step workflows

**Enforce:**
- Idempotency
- Locks
- Budgets

### 6. FEEDBACK + LEARNING
**Undo / Mark Wrong feeds back into:**
- Confidence scoring
- Rule exceptions
- Future decisions

### ⚠️ THIS PIPELINE MUST BE USED FOR:
- Emails
- Calendar
- Work tasks
- University workloads
- Business creation
- Any future capability

**Do NOT bypass it.**

---

## ════════════════════════════════════════════
## UNIVERSAL TASK SUPPORT (CRITICAL)
## ════════════════════════════════════════════

Autopilot must support tasks in ANY DOMAIN by using:

- **Generic Task schema**
- **Generic Executor interface**
- **Domain-specific "Playbooks"** (not hardcoded logic)

### Playbooks are:
Structured recipes for common tasks

### Examples:
- "Create a business"
- "Write an assignment"
- "Launch a website"
- "Prepare a sales campaign"
- "Run weekly operations"

### Playbooks:
- Define steps
- Define risk boundaries
- Define what can be auto-executed
- Define what requires approval

### Playbooks must be:
- Configurable
- Extensible
- Stored as data/config where possible

---

## ════════════════════════════════════════════
## BUSINESS CREATION & OPERATION (ALLOWED, GUARDED)
## ════════════════════════════════════════════

### Autopilot IS allowed to:
- Generate business ideas
- Perform market research
- Create offers and pricing
- Write landing pages
- Generate MVP specs
- Create go-to-market plans
- Draft outreach campaigns
- Set up internal operations

### Autopilot MUST NOT:
- File legal incorporation automatically
- Submit binding contracts
- Commit financial transactions without approval

### Execution model:
- Prepare everything
- Ask before irreversible actions

### Once a business exists, Autopilot may:
- Operate it (admin, comms, planning)
- Manage tasks and workflows
- Generate reports and updates

**Businesses are treated as "Projects" within the system.**

---

## ════════════════════════════════════════════
## UX PRINCIPLES (NON-NEGOTIABLE)
## ════════════════════════════════════════════

The UI must always reinforce:
- **"Things are getting done"**
- **"I don't need to think"**

### Primary Home:
- **DONE / DOING / NEEDS YOU**
- **Command bar:** "What do you want handled?"
- **RUN MY DAY button**
- **Autopilot ON by default**

### No feature should require the user to:
- Manually plan
- Configure deeply
- Understand internals

---

## ════════════════════════════════════════════
## SAFETY & RELIABILITY (MANDATORY)
## ════════════════════════════════════════════

- Idempotency on all side effects
- Concurrency locks
- Rate limits and retries
- Confidence thresholds
- Approval gates for sensitive actions
- Full audit log
- Undo / mitigation paths
- No duplicate external actions
- No silent failures

---

## ════════════════════════════════════════════
## WHAT NOT TO BUILD
## ════════════════════════════════════════════

Do NOT:
- Turn this into a chat-only app
- Add random integrations without need
- Add dashboards for the sake of it
- Add features that bypass the execution pipeline
- Add "AI toys" that don't reduce effort

---

## ════════════════════════════════════════════
## HOW TO WORK (GUIDING PRINCIPLES)
## ════════════════════════════════════════════

- Always reference this prompt as the source of truth
- Prefer extending the execution engine over adding features
- If a request can be handled by the existing pipeline, reuse it
- When uncertain, choose safety and trust
- Explain changes clearly
- Make small, correct changes

---

## ════════════════════════════════════════════
## DEFINITION OF SUCCESS
## ════════════════════════════════════════════

Autopilot is successful when:
- Users stop thinking about tasks
- NEEDS YOU stays near zero
- Undo builds trust instead of fear
- The system handles new domains without rewrites
- "Can this do X?" is almost always "Yes"

---

**This document is the permanent governing document for AUTOPILOT.**
**All implementation decisions must align with these principles.**
