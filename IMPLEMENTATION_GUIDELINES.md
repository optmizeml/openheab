# Implementation Guidelines

Based on CORE_PHILOSOPHY.md

## When Adding New Features

### ✅ DO THIS:

1. **Extend the execution pipeline**
   - Add new agent if needed
   - Use standard action format
   - Follow confidence scoring
   - Respect policy evaluation

2. **Use playbooks for domain logic**
   - Create structured recipe
   - Define steps, risks, approvals
   - Make it configurable
   - Store as data/config

3. **Respect execution first**
   - Auto-execute safe actions
   - Notify user
   - Provide undo

4. **Maintain trust**
   - Get approval for sensitive
   - Never auto-execute forbidden
   - Full audit trail
   - Transparent decisions

### ❌ DON'T DO THIS:

1. **Bypass the execution pipeline**
   - Don't hardcode direct execution
   - Don't skip confidence scoring
   - Don't ignore policy evaluation

2. **Add chat-only features**
   - Don't add chatbot UI
   - Don't replace execution with conversation
   - Don't ask before safe actions

3. **Overbuild**
   - Don't add bloated features
   - Don't hardcode narrow use cases
   - Don't create duplicate logic

4. **Break trust**
   - Don't execute sensitive without approval
   - Don't hide actions
   - Don't fail silently

## Decision Framework

### When evaluating a feature request:

1. **Can this go through the existing pipeline?**
   - If yes → Extend pipeline, don't create new system
   - If no → Explain why, consider if it fits the philosophy

2. **Is this domain-specific logic?**
   - If yes → Create playbook, don't hardcode
   - If no → Use generic executor

3. **Does this maintain trust?**
   - If no → Don't build it
   - If yes → Ensure proper gates and transparency

4. **Does this reduce user effort?**
   - If no → Reconsider
   - If yes → Proceed if trust is maintained

## Architecture Decisions

### For New Integrations:

- **Use standard action format**
- **Go through orchestrator**
- **Respect confidence/policy**
- **Provide undo capability**

### For New Domains:

- **Create playbook**
- **Don't hardcode logic**
- **Make it configurable**
- **Store as data**

### For New Capabilities:

- **Extend execution engine**
- **Don't create parallel systems**
- **Reuse existing primitives**
- **Maintain consistency**

---

**Always reference CORE_PHILOSOPHY.md when making implementation decisions.**
