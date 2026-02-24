# Open-World Planning

## What is open-world planning?

Open-world planning means the planner can handle **any** user task without dead ends. The user may ask for things like booking a flight, ordering groceries, posting on LinkedIn, filling a form, or researching a topic. The system always produces a plan and resolves each step via the Capability Resolution Engine (CRE)—never responding with "can't" or "impossible."

## How the dynamic capability list works

- The list of "Available capabilities" in the planner prompt is **not** hardcoded. It is built at runtime from the **capability registry** (`lib/executeos/capability-registry.ts`).
- Any capability registered with `defineCapability()` is automatically included. New integrations (email, calendar, drive, Notion, web, etc.) appear in the planner as soon as they are registered.
- The list is **cached per process** for 60 seconds to avoid repeated registry calls and keep planning fast.
- If the registry is unavailable, a minimal placeholder list is returned and the planner still receives the open-world instruction so it can produce a plan.

## How to add capabilities so they appear automatically

1. Implement a capability using `defineCapability()` from `lib/executeos/capability-registry.ts` (id, description, input/output schemas, execute/preview/canExecute, riskLevel, etc.).
2. Ensure the module that calls `defineCapability()` is loaded (e.g. imported from the execution path or capability-resolution).
3. The capability's `id` and `description` will appear in the planner's capability list on the next cache refresh (or immediately if the cache was cold).

No changes to the planner prompt or streaming-planner are required.

## How unknown steps are resolved (CRE ladder)

Steps that do not match a registered capability (or use the explicit `OPEN_WORLD` type) are resolved by the **Capability Resolution Engine** (CRE) in this order:

1. **Native** – A connected connector can execute the task (e.g. Gmail for "send email").
2. **Browser** – The browser operator can perform the task (e.g. fill a form on any website).
3. **Assisted** – The system prepares the action and the user approves or completes it (e.g. one-click execute).
4. **Delegated** – External systems or webhooks; instructions are provided.
5. **Cognitive** – Content or explanation only (e.g. research, advice).

CRE **never** returns a dead end. Every task gets one of these resolution paths. The planner is instructed to create steps with clear descriptions so CRE can route them correctly.

## OPEN_WORLD step type

- A step can have `action.type === 'OPEN_WORLD'` with an `actionDescription` (or the step's `description`/`title`) describing the task.
- The engine resolves such steps via CRE: if the resolution is **native** and has a capability id, it runs that capability; otherwise it completes the step as simulated/assisted and records the resolution method and instructions.
- Steps with no `action.type` but with a `description` or `title` are treated as OPEN_WORLD so that planner output with only a description still gets a resolution path.

## What is still not allowed (security and safety)

- **Execution still requires explicit intent and approvals.** TRUST/permission gates are not weakened. The router and Execution Governor still enforce:
  - Mode (THINK / PREPARE / EXECUTE) and that real execution only happens when the user has requested it.
  - Approvals for sensitive or irreversible actions.
  - Integration and rate limits.
- Open-world planning only affects **what the planner is allowed to plan** and **how unknown steps are resolved**. It does not bypass intent checks, approval flows, or execution gating.

## References

- Dynamic list and cache: `lib/executeos/planner-capabilities.ts`
- Planner prompt: `lib/executeos/planner.ts`, `lib/executeos/streaming-planner.ts`
- CRE: `lib/executeos/capability-resolution.ts`
- OPEN_WORLD handling in engine: `lib/executeos/engine.ts` (step execution loop)
- Canonical step shape: `lib/executeos/types/canonical.ts` (`PlanStepCanonical`), `lib/executeos/types/adapters.ts` (`toCanonicalPlanStep`)
