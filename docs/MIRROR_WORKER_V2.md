# Mirror Worker v2 — Networked Adoption Bridge

Mirror Worker v2 enables safe, scalable propagation of ExecutionOS references across external systems.

## Ingestion Sources

### Webhook Mode

Receives events from Slack/Jira/Zendesk/Salesforce webhooks:

```bash
MODE=webhook PORT=3001 node src/index.js
```

### HTTP Intake Mode

Generic POST endpoint for text snippets:

```bash
MODE=intake PORT=3001 node src/index.js
```

POST to `/intake` with text body.

### Email Forward Mode

Parses RFC822 email forwards (visible text only, no attachments):

```bash
MODE=email node src/index.js
```

## Verification & Deduplication

- **Reference verification**: Fetches `/api/public/reference/<id>` to verify authenticity
- **Deduplication**: SQLite tables `seen_references` and `emissions` prevent duplicate posts per (system, destination, ref_hash)
- **Invalid reference detection**: Records attempts for abuse monitoring

## Propagation Modes

### Echo (Default)

Posts compact reference + verify link only:

```
Execution reference: {summary}
Verify: {verifyUrl}
```

### Summary

Fetches reference and renders plain-language statement:

```
Execution reference: {human_summary}
Reference: executionos://ref/{id}
Verify: {verifyUrl}
```

### Strict

Only emits if:
- `X-ExecutionOS-Behavior` >= `assist` OR
- `X-ExecutionOS-Consistency` >= 0.95

Set via `PROPAGATION_MODE=strict`.

## One-Line Deploy

### Slack

```bash
docker run -d \
  -e EXECUTIONOS_BASE_URL=https://executionos.com \
  -e SYSTEM=slack \
  -e DESTINATION=#channel \
  -e SYSTEM_AUTH=xoxb-token \
  -e MODE=webhook \
  -e PROPAGATION_MODE=echo \
  executionos/mirror-worker
```

### Jira

```bash
docker run -d \
  -e EXECUTIONOS_BASE_URL=https://executionos.com \
  -e SYSTEM=jira \
  -e DESTINATION=PROJ-123 \
  -e JIRA_BASE_URL=https://company.atlassian.net \
  -e JIRA_EMAIL=user@example.com \
  -e JIRA_TOKEN=api-token \
  -e MODE=webhook \
  executionos/mirror-worker
```

## Helm Chart

See `packages/mirror-worker/helm/` for Kubernetes deployment.

## Security

- No tokens ever logged
- Rate limits: 60 posts per minute
- Idempotency: prevents duplicate posts
- All outbound actions non-destructive
- Reference verification prevents spoofing
