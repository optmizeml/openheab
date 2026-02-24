# Action Selector Launch Checklist

Reliability + UX hardening: selectedAction persisted, no blank UI, every pause has a reason.

## Manual smoke steps

1. **Research request**  
   Type a research-style request (e.g. "find me the best job sites for remote work").  
   - You should see the **"Here's what I'll do"** banner with title and bullets.  
   - A plan should appear and execution (or plan steps) should start.

2. **Ambiguous request**  
   Type something vague (e.g. "do something").  
   - You should see a **clarify question** above the input.  
   - **Suggested chips** (e.g. "Find something for me", "Draft or create content", "Do a task in my browser") should appear; clicking a chip only fills the input (does not submit).

3. **Browser request**  
   Type a browser-style request (e.g. "apply to this job on the link I sent").  
   - You should see the banner with **"I'll guide you step-by-step"** (or similar) and a "Needs you" line if assisted.  
   - Browser/execution should start when applicable.

4. **Refresh mid-run**  
   Start a run (e.g. research or execute), then refresh the page and re-open the same thread.  
   - The **"Here's what I'll do"** banner should still show (selectedAction loaded from trace).

## Commands (run before deploy)

```bash
npm run typecheck
npm run build
npm run test:gate
npm run test:ci:core
```

## What’s covered

- **Run metadata**: `selectedAction`, `intentReceipt`, `intentText` persisted on run create; engine and trace read from run metadata.
- **Trace**: `GET /api/goals/[id]/trace` returns `selectedAction`, `intentReceipt`; UI hydrates banner from trace when viewing a thread.
- **Clarify**: Stream sends question + options; UI shows question and chips that set input only; reducer stores clarification and clears on new turn or stop.
- **Action summary**: Premium copy (title + bullets + "Needs you") from `lib/executeos/action-summary.ts`.
- **Pause reasons**: Every pause uses `normalizePausePayload` / `buildUserInputRequestedData` so `reason`, `message`, and `nextStep` are always set; fallback is `missing_context`.

## Non-negotiables

- Do not weaken approval gates.
- Browser operator runs only when `selectedAction.kind === 'automate_browser'`.
- No blank UI: banner or clarify or status must show.
- Every pause explains itself (reason + message + nextStep).
