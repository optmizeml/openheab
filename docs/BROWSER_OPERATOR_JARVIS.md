# Browser Operator 3.0 - "Jarvis Mode"

## Overview

Browser Operator 3.0 is an upgraded browser automation system that can handle most real-world web tasks with robust selectors, CAPTCHA detection, retry logic, and comprehensive proof capture.

## Key Features

### 1. Robust Selectors

Multiple selector strategies tried in order:
1. **Role selector** (most accessible) - `[role="button"]`
2. **Text content** - `text="Submit"`
3. **CSS selector** - `button.submit-btn`
4. **Label association** - `label:has-text("Email") + input`
5. **Placeholder** - `[placeholder="Email"]`
6. **Name attribute** - `[name="email"]`
7. **ID** - `#email`
8. **Test ID** - `[data-testid="email"]`
9. **Fallback selectors** - Custom fallback list

This ensures elements are found even when pages change or use dynamic IDs.

### 2. CAPTCHA/2FA Detection

Automatically detects:
- **reCAPTCHA** - `.g-recaptcha`, `#recaptcha`
- **hCaptcha** - `.h-captcha`
- **Cloudflare** - `.cf-challenge`
- **2FA** - Verification code inputs

When detected:
- Pauses execution
- Shows user instructions
- Waits for manual completion
- Resumes after user confirms

### 3. Action Retries with Jitter

- Configurable max retries (default: 3)
- Exponential backoff with jitter
- Prevents thundering herd
- Handles transient failures

### 4. Page Change Detection

Tracks:
- URL changes
- DOM snapshots before/after
- Timestamps for each change
- Proof bundles for verification

### 5. Proof Capture

Every step captures:
- **Screenshot** (base64 encoded)
- **DOM snapshot** (full HTML)
- **Page change events**
- **Element selectors used**
- **Timestamps**

### 6. Safe Submit Guard

Prevents double submissions:
- Tracks submitted forms per task
- Blocks duplicate submissions
- Stores in proof bundle

### 7. Form Detection + Field Mapping

Automatically detects:
- Form fields (name, type, selector)
- Submit buttons
- Required fields
- Field values

### 8. Multi-Tab Support

- Can open multiple tabs
- Track tasks across tabs
- Isolated contexts per tab

### 9. Human Takeover

- User can pause execution
- Complete step manually
- Resume operator
- Seamless handoff

## Skill Library

Pre-built skills for common flows:

1. **Job Application** - Indeed, LinkedIn Jobs, Glassdoor
2. **Invoice Submission** - Payment portals
3. **CRM Update** - Salesforce, HubSpot
4. **Shopify Add Product** - Product creation
5. **Generic Form** - Any form submission
6. **Login Flow** - Authentication

Each skill includes:
- Pre-tested selectors
- CAPTCHA detection points
- Approval requirements
- Test coverage

## Usage

```typescript
import { executeBrowserTask3 } from '@/lib/executeos/operators/browser-operator-3'
import { JOB_APPLICATION_SKILL } from '@/lib/executeos/operators/browser-skills'

const result = await executeBrowserTask3(
  {
    identityId: 'identity-123',
    taskId: 'task-456',
    maxRetries: 3,
    retryJitter: 500,
  },
  JOB_APPLICATION_SKILL.steps.map(step => ({
    ...step,
    url: step.url?.replace('{{jobUrl}}', 'https://indeed.com/job/123'),
    value: step.value?.replace('{{name}}', 'John Doe'),
  }))
)

if (result.captchaSteps?.length > 0) {
  // Handle CAPTCHA
  console.log('CAPTCHA detected:', result.captchaSteps[0].captcha)
}
```

## Testing

Each skill has Playwright test coverage:

```typescript
// tests/browser-skills/job-application.test.ts
import { test, expect } from '@playwright/test'
import { JOB_APPLICATION_SKILL } from '@/lib/executeos/operators/browser-skills'

test('job application skill', async ({ page }) => {
  // Test each step
  for (const step of JOB_APPLICATION_SKILL.steps) {
    // Verify selectors work
    // Test CAPTCHA detection
    // Verify proof capture
  }
})
```

## Integration Points

- **Chrome Extension**: Executes browser tasks
- **API Routes**: `/api/browser/tasks` - Create/manage tasks
- **Universal Executor**: Uses browser operator as fallback
- **Action Resolver**: Routes to browser operator when native connector unavailable

## Security

- **Permission checks** before execution
- **Approval gates** for risky actions
- **Proof bundles** for audit trail
- **Idempotency keys** prevent duplicates
- **Safe submit guard** prevents double submissions

## Performance

- **Parallel execution** where safe
- **Retry with jitter** prevents overload
- **Efficient selectors** minimize DOM queries
- **Cached selectors** for repeated actions

## Future Enhancements

- Video recording per step
- Visual anchors (screenshot matching)
- AI-powered selector generation
- Cross-browser support (Firefox, Safari)
- Mobile browser support
