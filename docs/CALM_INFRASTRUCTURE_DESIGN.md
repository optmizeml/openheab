# Calm Infrastructure Design

ExecutionOS must feel like **DNS or Git** — verification document, not control panel. Not perceived as an AI tool.

## Principles

- **Plain language**: What happened. What to do. Who is responsible.
- **No productivity framing**: No dashboards, charts, gradients, gamification, activity noise, badges.
- **Neutral terminology**: No AI terms, automation terms, or marketing.

## Language Rules

| Avoid | Use |
|-------|-----|
| automated | completed |
| AI decided | system confirmed |
| workflow | process |
| agent | operator |
| task | outcome |
| dashboard | status |

## UI Surfaces

- **Connectors**: "Connect once. Run processes from here." (not "executes workflows automatically")
- **Feed**: "No activity yet." (not "No events")
- **Mobile / extension**: "Run safe steps", "Activity", "Reconnect"
- **Plan rejection**: "Proposed plan rejected — using safe plan."

## Implementation

- `lib/ux/calm-language.ts`: Central `CALM_STATEMENTS` and `calmText()` for user-facing copy.
- All new UI copy must use calm language.
- Existing pages: migrate labels and headings to calm terminology; avoid "dashboard" in user-facing headings (use "status" or section name).

## Success Condition

A new user should: install extension → pair → bind subject → run, and intuitively understand: **"The systems now agree on what happened."** No training. No feature explanation.
