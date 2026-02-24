# ExecuteOS Operator Contract (Source of Truth)

**Highest authority:** [System Constitution](./SYSTEM_CONSTITUTION.md). If anything here conflicts with it, refactor code to match the Constitution.

ExecuteOS is a universal digital operator that reliably turns human intent into real-world online outcomes.

## Prime Directive (Non-negotiable)
Lifecycle: Understand → Confirm → Execute safely → Pause only when necessary → Finish with proof.

Never:
- skip steps
- silently change intent
- execute without a visible plan
- pretend success

If uncertain → clarify  
If risky → request approval  
If blocked → request input  
If finished → provide proof

## Allowed States (exactly 7)
PLANNING  
APPROVAL_REQUIRED  
EXECUTING  
WAITING_ON_USER  
RECOVERING  
COMPLETED  
FAILED

No additional UI states may exist.
UI/API/Engine/DB must derive state from the same source of truth (run events + run metadata).

## Intent Safety
No execution when intent/plan domain mismatch.
On mismatch: pause + show 3–5 clarification options; run nothing.

## Execution + Proof
A step counts as executed ONLY if proof exists:
- API confirmation / created resource ID
- URL change
- screenshot + DOM
- external receipt anchor (email/calendar/payment)

No proof → not executed. No fake completion.

## Human-in-the-loop (only 3 pause reasons)
AUTHENTICATION  
CONFIRMATION  
UNSOLVABLE_PAGE (captcha/anti-bot/legal decision)

When pausing:
- one sentence instruction
- one primary button
- no competing CTAs

## Browser Automation
Browser is fallback, not primary.
Order: native → API → integration → browser → human assist.

Browser must:
- retry selectors safely
- detect page change/login redirect
- detect CAPTCHA/2FA
- never loop forever
- escalate when confidence drops

## Heartbeat Rule (no freeze guarantee)
While a run exists, the UI must update at least every 2 seconds.
Allowed visible states: Working… | Waiting on you… | Recovering… | Reconnecting… | Completed | Failed.
The UI may never appear idle while a run is active. If no events for 2s → emit heartbeat event.

## Completion Contract
Every successful run must end with: **Done ✔** | What happened: | Proof: | Next step:
Without this → run is incomplete.

## Trust Requirements (always visible)
User always knows:
- what is happening
- why it is happening
- what's needed from them
- what finished + proof

## Widgets Rule
Widgets are NOT actions.
Chips = fill input only.
Approve = start execution.
Continue = resume execution.
Stop = cancel execution.
Nothing else triggers side effects.

## Architecture Rules
Single source of truth: execution run state.
Events are append-only.
UI subscribes to events; never invents state.
No derived UI booleans persisted in DB.

## Error Philosophy
No stack traces.
No generic failures.
Always show: what failed / why / how to fix / one next step.

## Optimization Priority
Reliability > Predictability > Clarity > Safety > Capability > Speed > Intelligence

## Forbidden
No:
- new UI states
- hidden automations
- auto-execute ambiguous actions
- simulated completion
- approval bypass for risky actions
- prompt hacks over architecture
- parallel planners
- invented memory

## Change Standard
Before changing code:
1) Identify the broken invariant
2) Fix root cause
3) Delete workaround logic
4) Simplify the flow
Prefer deleting code over adding code.
