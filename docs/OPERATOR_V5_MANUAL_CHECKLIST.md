# ExecutionOS V5 “Just Do It” — Manual Verification Checklist (~5 min)

Use this to verify the end-to-end flow: command → approval or execution → outcome/reference.

1. **Operator home**
   - [ ] Go to `/app/operator`. See single command bar “Handle this.” and blocks: Action required, Active goals, Recent outcomes.
   - [ ] No step payloads or raw plans visible in UI.

2. **Command intake**
   - [ ] Type a short command (e.g. “Check my Stripe billing”) and submit.
   - [ ] Either: redirect to approvals with one card, or success and “Recent outcomes” updates.
   - [ ] Response never includes `steps` or plan payloads (check Network tab if needed).

3. **Approval (when required)**
   - [ ] From `/approvals`, see card with what / why / next / responsibility; “Approve” and “Not now.”
   - [ ] Approve → execution proceeds or you see completion/blocked state.

4. **AHA outcome**
   - [ ] After a completed command, operator home shows “All systems agree on outcome.” and “Copy reference.”
   - [ ] Copy reference gives `executionos://ref/{commandId}` (no PII).

5. **Strict mode**
   - [ ] With privacy_mode strict, confirm `raw_text` is not stored for the command (DB or API response).

6. **Browser / sidecar (if extension paired)**
   - [ ] Trigger a browser task; sidecar receives task and can report needs_user_action or completed (stub OK).

Total: ~5 minutes. All boxes checked = V5 flow verified.
