# System Capabilities

## What ExecuteOS Can Do

### 🧠 THINK Mode (ChatGPT Parity)

**Pure Cognition:**
- Writing (scripts, emails, content, copy)
- Reasoning (analysis, comparison, explanation)
- Ideation (brainstorming, creative thinking)
- Scripts (sales, pitches, presentations)
- Explanations (how-to, concepts, tutorials)
- Philosophy (abstract thinking, ethics)
- Creative work (stories, narratives, hooks)

**Characteristics:**
- Streaming responses (< 300ms start)
- High creativity temperature
- Tone and audience adaptation
- Rhetorical structure
- No execution language
- No planning for real-world actions

---

### 🔍 EXPLORE Mode (Manus Parity)

**Exploratory Cognition:**
- Real-time web search
- Multi-source research
- Hypothesis generation
- Source comparison
- Uncertainty labeling
- Research synthesis

**Characteristics:**
- Citations required
- No execution
- Exploratory autonomy
- Slower, deeper reasoning acceptable
- Never claims certainty without evidence

---

### 📋 PREPARE Mode

**Planning:**
- Step breakdowns
- Strategies
- Workflows
- Drafts for future execution
- Risk assessment
- Timeline planning

**Characteristics:**
- May reference actions
- May NOT execute
- Must surface risks
- Must ask clarifying questions if unsafe
- Produces plans, not actions

---

### ⚡ EXECUTE Mode

**Real-World Action:**
- Native connectors (Gmail, Calendar, Slack, Notion, etc.)
- Browser operator (universal fallback)
- APIs (HubSpot, Salesforce, Jira, Asana, etc.)
- Posting, sending, scheduling
- Form submissions
- Data updates

**Characteristics:**
- Explicit consent required
- Approvals for irreversible actions
- Proof bundles mandatory
- Idempotency enforced
- STOP ALL always respected

---

### 🎯 Universal Capability Resolution

**No Dead Ends:**
- If native → execute
- If API missing → browser operator
- If blocked → assisted (step-by-step)
- If external → delegated (webhook/API spec)
- If cognitive → THINK mode

**Never says "cannot do"** - Always provides a completion path.

---

### 📄 Multimodal Intelligence (Kimi Parity)

**Long Document Analysis:**
- PDF parsing (100k+ tokens)
- CSV/spreadsheet reasoning
- Screenshot interpretation
- Browser snapshot analysis
- Multi-depth summaries

**Characteristics:**
- Passive analysis ≠ execution
- Citations for extracted facts
- Summaries at multiple depths

---

## What ExecuteOS Does Better

### vs ChatGPT
- ✅ Can actually execute (not just write)
- ✅ Proof bundles for all actions
- ✅ No hallucinated execution
- ✅ Outcome ownership

### vs Manus
- ✅ Better execution safety
- ✅ Proof bundles mandatory
- ✅ Approval gating
- ✅ No silent failures

### vs Kimi
- ✅ Can execute findings
- ✅ Proof bundles
- ✅ Browser operator fallback
- ✅ No dead ends

---

## What ExecuteOS Won't Do

- ❌ Execute without explicit intent
- ❌ Claim 100% accuracy
- ❌ Execute on ambiguity
- ❌ Skip approvals for risky actions
- ❌ Say "cannot do" without offering alternative
- ❌ Hallucinate execution
- ❌ Repeat same mistake twice

---

## Safety Guarantees

1. **No Wrong Actions**: Execution only with explicit intent
2. **No Hallucinated Execution**: Content ≠ execution
3. **No Dead Ends**: Always provides completion path
4. **No Silent Failures**: Always communicates status
5. **No Guessing**: Asks when unsure
6. **Execution Only with Explicit Intent**: Never auto-executes
7. **Proof Bundles**: All actions produce proof
8. **Approval Gating**: Risky actions require approval

---

**Status**: Universal Intelligence + Universal Execution unified
