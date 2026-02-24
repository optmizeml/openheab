# Execution Ladder Rules

Harden and enforce this ladder for every request. Never dead-end; never pretend execution without proof.

---

## Ladder (highest rung first)

1. **Native connector** — Gmail, Calendar, Slack, etc. (if available and connected)
2. **Browser operator** — If task is web-accessible and no native connector
3. **Assisted** — Step-by-step with exact clicks; user performs, we guide
4. **Delegated** — API spec / webhook recipe; user or system calls external API
5. **Cognitive** — Write, analyze, plan (no side effects)

---

## Rules

- **Never dead-end:** Every request gets a response that moves the user forward (content, plan, instructions, or "connect X to do Y").
- **Never pretend it executed:** If we didn’t run a side effect, we don’t claim "I sent it" / "I created it." We say "Here’s what to do" or "Connect Gmail to have me send it."
- **Always pick the highest rung possible:** Prefer native over browser, browser over assisted, assisted over delegated, delegated over cognitive when the task is an action.
- **Always attach proof for rungs 1–2:** Native and browser executions must produce proof bundles (IDs, timestamps, links).

---

## Implementation

- **Resolver:** `lib/executeos/action-map/resolver.ts` — native → browser → assisted → delegated
- **Fallback ladder:** `lib/executeos/fallback-ladder.ts` — when connector missing
- **Governor:** Only execution through governor; proof required for side-effect capabilities

---

## Tests

- CI core: execution governor blocks THINK/PREPARE from executing; EXECUTE requires deterministic inputs and produces proof path
- Capability resolution: native preferred when connected; browser/assisted fallback when not
- Proof required: every side-effect capability has proof requirement
