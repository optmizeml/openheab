# Risk Reason Codes

Deterministic reason codes produced by the policy engine for action classification. Used for audit, TRUST compliance, and never-auto-execute rules.

## When `riskReasonCode` is set

- **`null`**: Action is **safe** (clear safe patterns: thanks, got it, confirm, scheduled, etc.). Safe to auto-execute per policy.
- **Non-null**: Action is **sensitive** or **forbidden**. Reason code explains why (e.g. FINANCIAL, UNCLEAR_INTENT).

## Codes

| Code | Meaning | Auto-execute |
|------|---------|--------------|
| `null` | Safe; matches safe patterns or low-risk type | Yes |
| `UNCLEAR_INTENT` | Content too short/vague to infer intent (e.g. "hi"); or AI evaluation failed | No (needs_approval) |
| `FINANCIAL` | Financial keywords (payment, invoice, etc.) | Never |
| `LEGAL` | Legal keywords (contract, agreement, sue, etc.) | Never |
| `HR` | HR keywords (complaint, terminate, etc.) | Never |
| `MEDICAL` | Medical keywords | No |
| `REPUTATION` | Reputation/social media keywords | No |
| `EXPLICIT` | Explicit content | Never |
| `OTHER` | Other sensitive (confidential, threat, etc.) or generic sensitive | No |

## Policy rules (engine)

1. **Safe patterns** (e.g. "thanks", "got it", "confirmed") → `riskLevel: 'safe'`, `riskReasonCode: null`.
2. **Short/vague** content that does *not* match safe patterns (e.g. "hi", or &lt; 20 chars) → `UNCLEAR_INTENT`.
3. **Never auto-execute** codes: `FINANCIAL`, `LEGAL`, `HR`, `EXPLICIT` — always `needs_approval` or `blocked`.
4. All other codes → `needs_approval` unless overridden by policy.

## Tests

- `risk-reason-codes.test.ts`: Asserts each code and null for safe actions. Safe content (e.g. "thanks got it") must yield `riskReasonCode: null`, `riskLevel: 'safe'`.
