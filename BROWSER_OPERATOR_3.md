# Browser Operator 3.0

## Overview

Universal fallback connector that enables ExecuteOS to work with ANY web application, even when no native API exists.

## When Browser Operator is Used

1. **No native connector exists** for the platform
2. **API permissions are missing** (user hasn't connected integration)
3. **Platform blocks API usage** (rate limits, restrictions)
4. **User explicitly requests browser execution**

## Features

### Session Management
- **Per-user session storage**: Each user gets isolated browser context
- **Encrypted state**: Browser cookies/localStorage stored securely
- **Session persistence**: Maintains login state across actions

### Robust Selector Strategy
- **Multiple selector types**: CSS, XPath, role-based, text-based
- **Fallback chain**: If primary selector fails, tries alternatives
- **Wait strategies**: Waits for elements to be visible/interactable

### Screenshot Proof
- **Before irreversible actions**: Screenshot before submit/post/send
- **After completion**: Screenshot of result page
- **Base64 storage**: Screenshots stored in proof bundles

### CAPTCHA/2FA Detection
- **Automatic detection**: Detects common CAPTCHA patterns
- **2FA detection**: Identifies OTP/code input fields
- **Graceful pause**: Stops execution and asks user to complete manually
- **Resume capability**: Can continue after user completes

### Approval Gating
- **Before submit**: Requires approval for form submissions
- **Before post**: Requires approval for social media posts
- **Before send**: Requires approval for message sending
- **Clear preview**: Shows exactly what will happen

### Idempotency
- **Duplicate prevention**: Tracks executed actions
- **Idempotency keys**: Prevents double submissions
- **State tracking**: Knows what's already been done

## Capabilities

### browser.fill_form
Fill form fields on any website.

**Input**:
```typescript
{
  url: string
  selectors: Record<string, string> // field name -> CSS selector
  values: Record<string, any> // field name -> value
}
```

**Output**:
```typescript
{
  success: boolean
  filled: string[] // List of fields filled
  screenshot?: string // Base64 screenshot
}
```

### browser.submit
Submit a form on any website.

**Input**:
```typescript
{
  url: string
  selector: string // Submit button selector
}
```

**Output**:
```typescript
{
  success: boolean
  resultUrl: string // URL after submission
  screenshot?: string
}
```

### browser.click
Click any element on a webpage.

**Input**:
```typescript
{
  url: string
  selector: string
}
```

**Output**:
```typescript
{
  success: boolean
  screenshot?: string
}
```

### browser.extract
Extract data from any webpage.

**Input**:
```typescript
{
  url: string
  selectors: Record<string, string> // data key -> CSS selector
}
```

**Output**:
```typescript
{
  data: Record<string, any>
}
```

## User Experience

### In Chat

When browser operator is used:

> "I can do this in your browser. I'll need your approval before each final step (submit, post, send)."

### Approval Flow

1. **Preview**: Shows what will happen
2. **Screenshot**: Shows current page state
3. **Approval**: User approves or rejects
4. **Execution**: Proceeds if approved
5. **Proof**: Screenshot of result

## Safety Features

### CAPTCHA Handling
```
CAPTCHA detected → Pause execution
→ "Please complete the CAPTCHA, then I can continue"
→ User completes → Resume
```

### 2FA Handling
```
2FA detected → Pause execution
→ "Please enter your 2FA code, then I can continue"
→ User enters code → Resume
```

### Error Recovery
- **Navigation errors**: Retries with exponential backoff
- **Selector failures**: Tries alternative selectors
- **Timeout errors**: Increases timeout and retries
- **Network errors**: Waits and retries

## Integration

### In Action Map

```typescript
const { connector, isFallback } = await resolveConnectorForAction('crm', 'create_contact', userId)

if (isFallback) {
  // Browser connector will be used
  // Show message: "I can do this in your browser..."
}
```

### In Conversation Handler

```typescript
// When no native connector available
const browserConnector = connectorRegistry.getBrowserConnector()
const result = await browserConnector.runAction(userId, 'browser.fill_form', {
  url: 'https://crm.example.com/contacts/new',
  selectors: {
    name: 'input[name="name"]',
    email: 'input[name="email"]',
  },
  values: {
    name: 'John Doe',
    email: 'john@example.com',
  },
}, { requireApproval: true })
```

## Limitations

1. **Slower than native APIs**: Browser automation is slower
2. **Requires page structure**: Needs selectors to work
3. **CAPTCHA/2FA**: Requires user intervention
4. **Rate limits**: Subject to website rate limits
5. **Maintenance**: Selectors may break if site changes

## Status

✅ **Complete**: Browser Operator 3.0
- Session management
- Screenshot proof
- CAPTCHA/2FA detection
- Approval gating
- Idempotency

---

**File**: `lib/connectors/browser-connector.ts`
