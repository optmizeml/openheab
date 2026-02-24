# Connector Certification Harness

## Overview

Dev-only panel for testing connectors and verifying they work correctly.

## Implementation

### Files

- `app/dev/connectors/page.tsx` - Connector certification UI
- `app/api/dev/test-connector/route.ts` - Test connector endpoint

## Test Actions

### Gmail (Google)
- **Test**: Draft email (not send)
- **Payload**: Test email draft
- **Rollback**: Not needed (draft only)

### Google Calendar
- **Test**: Create test event
- **Payload**: Test event with "TEST-EXECUTEOS" in title
- **Rollback**: Delete test event

### Slack
- **Test**: Send message to test channel
- **Payload**: Test message with "TEST-EXECUTEOS"
- **Rollback**: Not needed (message sent)

### Notion
- **Test**: Create test page in test database
- **Payload**: Test page with "TEST-EXECUTEOS" title
- **Rollback**: Delete test page

### HubSpot / Pipedrive / Salesforce
- **Test**: Create test contact
- **Payload**: Contact with name "TEST-EXECUTEOS"
- **Rollback**: Delete test contact

### Jira / Asana
- **Test**: Create test task in sandbox project
- **Payload**: Task with "TEST-EXECUTEOS" in title
- **Rollback**: Delete test task

## Test Requirements

### Environment Variables

- `SLACK_TEST_CHANNEL` - Test channel for Slack tests
- `NOTION_TEST_DATABASE_ID` - Test database for Notion tests
- `JIRA_TEST_PROJECT` - Test project for Jira tests
- `ASANA_TEST_PROJECT` - Test project for Asana tests

## Test Flow

1. **Health Check**: Verify connector is connected
2. **Test Action**: Execute safe test action
3. **Proof Generation**: Generate proof bundle
4. **Rollback**: Delete test data if possible
5. **Report**: Return success/failure with proof

## Usage

### Access Panel

Navigate to `/dev/connectors` (dev mode only)

### Test Connector

1. Click "Test Connector" button
2. Wait for test to complete
3. View result (Passed/Failed)
4. Check proof bundle if successful

## Test Results

### Success Criteria

- ✅ Connector health check passes
- ✅ Test action executes successfully
- ✅ Proof bundle generated
- ✅ Rollback successful (if applicable)

### Failure Cases

- ❌ Connector not connected
- ❌ Test action fails
- ❌ Proof bundle not generated
- ❌ Rollback fails (warning, not failure)

## Proof Bundles

Every test produces a proof bundle:
- Action ID
- Timestamp
- Test payload
- Result
- External ID (if available)
- Screenshot (if browser)

## Status

✅ **Complete**: Connector Certification Harness
- Test actions for all connectors
- Proof bundle generation
- Rollback where possible
- Dev panel UI

---

**Files**:
- `app/dev/connectors/page.tsx`
- `app/api/dev/test-connector/route.ts`
