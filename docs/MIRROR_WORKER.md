# Mirror Worker

Mirror worker enables adoption of ExecutionOS references without UI. It parses `executionos://ref/...` URLs and `[Execution Reference]` blocks from inbound artifacts (webhooks, emails, logs) and posts compact references into external systems.

## Modes

### Pull Mode

Polls for references from inbound sources (webhook payloads, email logs, etc).

```bash
MODE=pull node src/index.js
```

### Webhook Mode

Receives inbound events via HTTP POST and extracts references.

```bash
MODE=webhook PORT=3001 node src/index.js
```

## Configuration

Copy `.env.example` to `.env` and set:

- `EXECUTIONOS_BASE_URL`: ExecutionOS server URL
- `SYSTEM`: Target system (slack, jira, zendesk, salesforce)
- `DESTINATION`: Target identifier (channel ID, issue key, ticket ID, case ID)
- `SYSTEM_AUTH`: Authentication token/webhook

## Docker

```bash
docker-compose up -d
```

## Testing

Dry run mode (no actual writes):

```bash
DRY_RUN=1 node src/index.js
```

Sample reference:

```
executionos://ref/123e4567-e89b-12d3-a456-426614174000
```

Or:

```
[Execution Reference] 123e4567-e89b-12d3-a456-426614174000
```

## Security

- No tokens ever logged
- Rate limits: 60 posts per minute
- Idempotency: SQLite cache prevents duplicate posts
- All outbound actions non-destructive

## Systems Supported

- **Slack**: Posts thread reply with reference + verify URL
- **Jira**: Adds comment to issue
- **Zendesk**: Adds internal note to ticket
- **Salesforce**: Adds CaseComment (internal)
