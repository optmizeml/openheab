# Operator Review Guide
**Phase 4: DEV-only operator review panel**

---

## Overview

The Operator Review Panel (`/dev/operator-review`) is a DEV-only tool for reviewing beta runs and identifying issues that need attention.

**Purpose**:
- Monitor beta execution health
- Identify failures and partial outcomes
- Track blocked runs
- Review execution patterns
- Link directly to chat thread replay

---

## Access

**Route**: `/dev/operator-review`

**Access Control**: DEV-only (no auth required in dev, should be protected in production)

**Data**: Last 24 hours of beta runs

---

## Features

### 1. Summary Cards

Shows at-a-glance metrics:
- **Total Runs**: All runs in last 24h
- **Failures**: Runs with `outcome_status = 'failed'`
- **Partial**: Runs with `outcome_status = 'partial'`
- **Blocked**: Runs with `outcome_status = 'blocked'` or `status = 'paused'`

### 2. Issues Requiring Attention

Highlights runs that need review:
- Failures (red)
- Partial outcomes (yellow)
- Blocked runs (orange)

Each issue shows:
- Intent text
- Outcome status badge
- Outcome notes (if any)
- Error message (if failed)
- Timestamp
- Link to chat thread

### 3. All Runs

Complete list of all runs in last 24h:
- Status icon
- Intent text
- Outcome status badge
- Timestamp
- Link to chat thread

---

## Review Workflow

### Daily Review

1. **Check Summary Cards**
   - How many runs total?
   - How many failures?
   - How many partial/blocked?

2. **Review Issues**
   - Click through failures
   - Check partial outcomes
   - Review blocked runs

3. **Identify Patterns**
   - Common failure modes?
   - Integration issues?
   - User confusion patterns?

4. **Take Action**
   - Fix bugs
   - Improve copy
   - Adjust defaults
   - Document in `BETA_ITERATION_LOG.md`

---

## Outcome Status Meanings

### `success`
- All steps completed
- No errors
- Outcome met

**Action**: None needed

### `partial`
- Some steps completed
- Errors occurred but didn't block completion
- Outcome partially met

**Action**: Review errors, improve error handling

### `blocked`
- Missing integration
- Plan limit reached
- User action required
- Execution paused

**Action**: Check if user needs help, improve messaging

### `failed`
- Execution failed
- Errors prevented completion
- Outcome not met

**Action**: Investigate error, fix bug, improve recovery

### `pending`
- Execution in progress
- Not yet verified

**Action**: Wait for completion

---

## Common Issues

### 1. Integration Failures

**Symptom**: `outcome_status = 'blocked'`, `outcome_notes` mentions integration

**Check**:
- Is integration connected?
- Is token expired?
- Are scopes correct?

**Fix**:
- Improve integration health checks
- Better error messages
- Auto-reconnect flow

### 2. Plan Limit Reached

**Symptom**: `outcome_status = 'blocked'`, `outcome_notes` mentions plan limit

**Check**:
- User plan tier
- Daily execution count
- Cap enforcement

**Fix**:
- Clear upgrade CTA
- Better plan limit messaging
- Consider raising free tier limits

### 3. User Confusion

**Symptom**: Multiple runs with same intent, `repeated_instructions_count > 0`

**Check**:
- Chat messages
- User behavior patterns
- System responses

**Fix**:
- Improve copy
- Add clarification prompts
- Better confirmation messages

### 4. Execution Errors

**Symptom**: `outcome_status = 'failed'`, error messages in events

**Check**:
- Error logs
- Execution events
- Capability failures

**Fix**:
- Fix bugs
- Improve error handling
- Add retry logic
- Better error messages

---

## Linking to Chat Thread

Each run has a "View" button that links to:
```
/app?goal={goalId}
```

This opens the chat interface filtered to that goal's thread, allowing you to:
- See full execution timeline
- Review chat messages
- Check receipts
- Understand user experience

---

## Data Retention

**Current**: Last 24 hours

**Consider**:
- Extend to 7 days for pattern analysis
- Archive older runs
- Aggregate metrics over time

---

## Next Steps

After reviewing:

1. **Document Findings** in `BETA_ITERATION_LOG.md`
2. **Prioritize Fixes** based on frequency and impact
3. **Make Surgical Improvements** (Phase 5)
4. **Track Progress** toward exit criteria (Phase 6)

---

**Status**: ✅ **OPERATOR REVIEW PANEL COMPLETE**
