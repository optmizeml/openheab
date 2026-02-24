# Ambient Attention Engine (AAE)

The Ambient Attention Engine is a **low-frequency observation and reasoning loop** that turns weak signals into **operational intents only**. It does not execute actions. It makes the system feel proactive and “in tune” with the workflow while staying protocol-safe and deterministic.

## Observation-based intent vs automation rules

| | Automation rules | Ambient Attention Engine |
|--|------------------|---------------------------|
| **Trigger** | Explicit “when X then Y” conditions | Weak signals (failures, manual steps, temporal patterns) |
| **Output** | Often direct execution or hard automation | **Only intents or suggestions** — never execution |
| **Frequency** | Event-driven or scheduled per rule | Low-frequency loop (e.g. every 2 min) + sidecar signals |
| **Scope** | Per-rule, can be broad | Scoped to connectors, sidecar, runtime, temporal data only |
| **Safety** | Depends on rule design | **Never executes**; obeys guardian and execution scopes |

AAE is **not** automation. It only **notices** patterns (repeated manual logins, user corrections, stuck items, reliability drops) and **creates intents** (e.g. `maintain_session`, `stabilize_field_state`, `monitor_subject`). Downstream systems (e.g. autopilot, connectors) decide whether and how to act on those intents, within guardian and scope rules.

## Why it feels proactive but safe

1. **Proactive**  
   The engine runs in the background (cron + sidecar reports). It turns observations into intents **before** the user has to ask, so the system can “prepare to monitor” or “adapt to observed behavior” and surface that in the feed.

2. **Safe**  
   - **No execution** — AAE only writes to `attention_observations` and creates rows in `operational_intents` (and feed events). It never runs connector actions, sidecar plans, or runtime steps.  
   - **Deterministic and protocol-safe** — No scraping of secrets or page content; only structured, allowed signals (connector queue status, sidecar report flags, run outcomes).  
   - **Guardian-aware** — When the guardian is degraded or unsafe, the cron skips observer and reasoner runs.  
   - **Scopes** — Intent creation does not bypass execution scopes; execution still requires normal scope checks when something later acts on the intent.

3. **Transparent**  
   When an intent is created, the feed shows info-level messages (e.g. “System noticed repeated manual steps”, “Preparing to monitor this workflow”). Proactive intents are marked so the guarantee layer can show “System is monitoring this process automatically.”

## Components

- **Database** — `attention_observations`: weak signals only (source_type: connector | sidecar | runtime | temporal).  
- **Observers** — Connector (repeated failures, stuck pending, manual login, retries > 3), Sidecar (manual login after system tried, user correction), Temporal (reliability drops, missed patterns).  
- **Reasoner** — `processAttentionQueue(orgId)`: load unprocessed observations, group by subject, compute attention score, create one operational intent per subject when score > threshold; mark observations processed.  
- **Cron** — `POST /api/cron/attention-engine`: every 2 min (or as configured), for each org run observers then reasoner; guarded by CRON_SECRET; skipped when guardian is halted/unsafe.  
- **Feed** — When AAE creates an intent, a feed event is written with status `info` and a human-readable summary.  
- **Guarantee** — Intents created by AAE are marked proactive; the guarantee layer shows “System is monitoring this process automatically” for them.

## Safety rules (non-negotiables)

- The engine **never** executes actions.  
- It **only** creates intents (and writes observations and feed events).  
- It obeys execution scopes and is suppressed when the guardian is degraded or unsafe.  
- It does not scrape secrets or page content; it uses only allowed connector/sidecar/runtime/temporal signals.

## Result

Users get a system that “understands the workflow” by turning observed patterns into clear intents and feed messages, while execution remains gated by guardian, scopes, and existing execution paths.
