# Browser Operator Extension

## Overview

Chrome extension integration enables ExecuteOS to execute browser-based tasks on authenticated user sessions. Handles form submissions, web app interactions, and provides proof bundles.

## Architecture

### Components

1. **Chrome Extension**: Executes browser tasks
2. **Server API**: Creates/manages tasks, receives proofs
3. **Device Pairing**: Links extension to user identity
4. **Task Queue**: Queues tasks for extension execution

## Device Pairing Flow

1. **Extension generates**:
   - `device_id`: Unique device identifier
   - Requests pairing code from server

2. **Server generates**:
   - `pairing_code`: 6-digit code
   - `pairing_code_expires_at`: 10 minutes

3. **User enters code** in web UI

4. **Server verifies** and activates session:
   - Links `device_id` to `identity_id`
   - Sets session status to `paired`

### API Endpoints

**POST /api/browser/pair**
```json
{
  "deviceId": "chrome-extension-id"
}
```

Response:
```json
{
  "success": true,
  "pairingCode": "123456",
  "expiresAt": "2026-02-05T15:30:00Z"
}
```

**PUT /api/browser/pair**
```json
{
  "deviceId": "chrome-extension-id",
  "pairingCode": "123456"
}
```

Response:
```json
{
  "success": true,
  "sessionId": "uuid",
  "identityId": "uuid"
}
```

## Task Execution Model

### Create Task

**POST /api/browser/tasks**
```json
{
  "identityId": "uuid",
  "url": "https://example.com/form",
  "steps": [
    { "type": "navigate", "value": "https://example.com/form" },
    { "type": "wait", "value": "2000" },
    { "type": "type", "selector": "#email", "value": "user@example.com" },
    { "type": "click", "selector": "button[type='submit']" },
    { "type": "screenshot" }
  ],
  "requiresApproval": false,
  "idempotencyKey": "optional-key"
}
```

### Task Statuses

- `pending`: Created, waiting for extension
- `queued`: Approved, in queue
- `executing`: Extension is executing
- `awaiting_approval`: Requires user approval
- `approved`: Approved, ready to execute
- `completed`: Successfully completed
- `failed`: Execution failed
- `cancelled`: Cancelled by user

### Poll Tasks (Extension)

**GET /api/browser/tasks?deviceId=xxx&status=pending**

Extension polls for pending tasks and executes them.

### Update Task Status

**PUT /api/browser/tasks**
```json
{
  "taskId": "uuid",
  "status": "completed",
  "resultJson": { "success": true },
  "proofJson": {
    "screenshot": "base64...",
    "domSnapshot": "...",
    "timestamp": "2026-02-05T15:30:00Z"
  }
}
```

## CAPTCHA/2FA Detection

Extension detects:
- CAPTCHA challenges
- 2FA prompts
- Login required screens

When detected:
1. Task status → `awaiting_approval`
2. Extension uploads screenshot
3. User completes challenge in browser
4. User clicks "Continue" in web UI
5. Task resumes execution

## Two-Step Commit

For dangerous actions (submit, pay, delete):

1. **Preview Step**:
   - Extension extracts form fields
   - Takes screenshot
   - Uploads preview to server

2. **Approval Step**:
   - User reviews preview in web UI
   - User approves or rejects

3. **Execution Step**:
   - If approved, extension executes final action
   - Uploads proof bundle

### Preview API

Extension calls:
```json
POST /api/browser/tasks/{id}/preview
{
  "screenshot": "base64...",
  "extractedFields": {
    "email": "user@example.com",
    "amount": "$100.00"
  }
}
```

## Proof Bundles

Every completed task produces:

```json
{
  "screenshot": "base64...",
  "domSnapshot": "...",
  "extractedData": { ... },
  "timestamp": "2026-02-05T15:30:00Z",
  "url": "https://example.com/confirmation"
}
```

## Security

- **Device Pairing**: One-time codes expire in 10 minutes
- **Identity Linking**: Tasks are scoped to identities
- **Permission Checks**: Tasks require browser permissions
- **Idempotency**: Duplicate tasks are prevented
- **Approval Gates**: Risky actions require approval

## Extension Implementation

### Task Polling

```javascript
// Extension polls every 5 seconds
setInterval(async () => {
  const tasks = await fetch(`/api/browser/tasks?deviceId=${deviceId}&status=pending`)
  for (const task of tasks) {
    await executeTask(task)
  }
}, 5000)
```

### Task Execution

```javascript
async function executeTask(task) {
  // Update status to executing
  await updateTaskStatus(task.id, 'executing')
  
  // Execute steps
  for (const step of task.steps) {
    await executeStep(step)
  }
  
  // Capture proof
  const proof = {
    screenshot: await captureScreenshot(),
    domSnapshot: await captureDOM(),
    timestamp: new Date().toISOString(),
  }
  
  // Update task
  await updateTaskStatus(task.id, 'completed', {
    resultJson: { success: true },
    proofJson: proof,
  })
}
```

## Integration Points

- **Action Resolver**: Browser tasks are fallback for native connectors
- **Permission Engine**: Browser tasks require SUBMIT permission
- **Proof Bundles**: All browser tasks produce proofs
- **Execution Queue**: Tasks are queued and executed asynchronously
