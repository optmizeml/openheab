# Browser Operator Reality Hardening

## Overview

Enhanced browser operator with reliability features for real-world web applications.

## Browser Reliability Pack

**File**: `lib/connectors/browser-reliability.ts`

### Features

1. **Selector Fallbacks**
   - Multiple selector strategies: CSS, XPath, role-based, text-based
   - Automatic fallback if primary selector fails
   - Generates strategies for common field types

2. **Retry Strategy with Jitter**
   - Exponential backoff with jitter
   - Prevents thundering herd
   - Configurable retry counts and delays

3. **Auto-Screenshot on Every Step**
   - Screenshot before and after each action
   - Stored with step name for debugging
   - Included in proof bundles

4. **Enhanced Detection**
   - CAPTCHA detection
   - 2FA detection
   - Login expired detection
   - Cookie banner detection
   - "Are you a robot" page detection

5. **Submit Double-Guard**
   - Screenshot before submit
   - Multiple selector strategies for submit button
   - Screenshot after submit
   - Prevents accidental double submits

## Detection Types

### CAPTCHA
- Detects: reCAPTCHA, hCaptcha, custom CAPTCHA
- Action: Pause execution, ask user to complete
- Message: "CAPTCHA detected. Please complete the CAPTCHA, then I can continue."

### 2FA
- Detects: OTP/code input fields
- Action: Pause execution, ask user for code
- Message: "2FA code required. Please enter your verification code, then I can continue."

### Login Expired
- Detects: Sign in prompts, session expired messages
- Action: Pause execution, ask user to sign in
- Message: "Login session expired. Please sign in again, then I can continue."

### Cookie Banner
- Detects: Cookie consent banners
- Action: Pause execution, ask user to accept
- Message: "Cookie banner detected. Please accept cookies, then I can continue."

### Robot Check
- Detects: "Are you a robot" pages
- Action: Pause execution, ask user to verify
- Message: "Robot check detected. Please complete the verification, then I can continue."

## Selector Strategies

### For Form Fields
1. `[name="fieldName"]`
2. `[id="fieldName"]`
3. `[placeholder*="fieldName"]`
4. `input[type="text"]` or `input[type="email"]`
5. Role-based (if applicable)
6. Text-based (if label visible)

### For Buttons
1. Primary selector (provided)
2. `button[type="submit"]`
3. `input[type="submit"]`
4. `button:has-text("submit")`
5. `button:has-text("send")`
6. `button:has-text("post")`
7. Role-based: `getByRole('button')`

## Retry Configuration

```typescript
const config: RetryConfig = {
  maxRetries: 3,
  delays: [1000, 2000, 5000], // 1s, 2s, 5s
  jitter: true, // Add random jitter (0-30% of delay)
}
```

## User Experience

### When Detection Occurs

1. **Pause Execution**: Stop immediately
2. **Show Message**: Clear message in chat
3. **Wait for User**: User completes manual step
4. **Resume**: Continue from last safe step

### Example Flow

```
User: "Post this to LinkedIn"
System: "I can do this in your browser. Approve each final step."

[System navigates to LinkedIn]
[System fills form]
[System detects CAPTCHA]

System: "CAPTCHA detected. Please complete the CAPTCHA, then I can continue."

[User completes CAPTCHA]

System: "Continuing..."
[System takes screenshot]
[System submits form]
[System generates proof bundle]
```

## Submit Double-Guard

### Before Submit
1. Take screenshot
2. Verify form is filled correctly
3. Check for submit button (multiple strategies)
4. Require approval (if configured)

### After Submit
1. Wait for navigation
2. Take screenshot
3. Verify submission success
4. Generate proof bundle

## Integration

### In Browser Connector

```typescript
import { trySelectors, retryWithJitter, screenshotStep } from './browser-reliability'

// Use selector strategies
const strategies = generateSelectorStrategies('email', 'email')
const result = await trySelectors(page, strategies, 'fill', 'test@example.com')

// Use retry with jitter
const result = await retryWithJitter(async () => {
  return await page.click(selector)
})

// Screenshot on step
const screenshot = await screenshotStep(page, 'fill_form')
```

## Status

✅ **Complete**: Browser Operator Reality Hardening
- Selector fallbacks
- Retry with jitter
- Auto-screenshot
- Enhanced detection
- Submit double-guard

---

**Files**:
- `lib/connectors/browser-connector.ts` (updated)
- `lib/connectors/browser-reliability.ts` (new)
