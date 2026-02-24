# Zoom Connector Capabilities

## What the Zoom Connector Will Enable

The Zoom connector will allow ExecuteOS to create, manage, and interact with Zoom meetings on behalf of users. This extends ExecuteOS's execution capabilities into video conferencing and remote collaboration.

---

## Core Capabilities

### 1. Create Meetings ✅
**Action**: `create_meeting`
**What it does**: Creates a new Zoom meeting with specified details
**Inputs**:
- `topic`: Meeting title/subject
- `start_time`: When the meeting starts (ISO 8601)
- `duration`: Meeting duration in minutes
- `timezone`: Timezone (e.g., "America/New_York")
- `type`: Meeting type (instant, scheduled, recurring)
- `settings`: Meeting settings (password, waiting room, recording, etc.)
- `attendees`: Email addresses to invite

**Outputs**:
- `meeting_id`: Zoom meeting ID
- `join_url`: URL for participants to join
- `start_url`: URL for host to start
- `password`: Meeting password (if enabled)
- `proof`: Meeting link, screenshot, timestamp

**Example User Request**:
```
"Schedule a Zoom meeting tomorrow at 2pm with john@example.com and jane@example.com about the Q4 project"
```

**What ExecuteOS Does**:
1. Creates Zoom meeting for tomorrow at 2pm
2. Invites john@example.com and jane@example.com
3. Sets topic to "Q4 project"
4. Generates join links
5. Sends calendar invites (if Google Calendar connected)
6. Provides proof (meeting link, confirmation)

---

### 2. List Meetings ✅
**Action**: `list_meetings`
**What it does**: Retrieves user's scheduled meetings
**Inputs**:
- `type`: Filter by type (scheduled, live, upcoming, etc.)
- `from`: Start date filter
- `to`: End date filter
- `page_size`: Number of results

**Outputs**:
- Array of meetings with:
  - Meeting ID, topic, start time, duration
  - Join URLs, host info
  - Attendee count, status

**Example User Request**:
```
"Show me all my Zoom meetings this week"
```

**What ExecuteOS Does**:
1. Fetches all meetings for the week
2. Formats as readable list
3. Shows: date, time, topic, attendees
4. Provides links to join

---

### 3. Update Meetings ✅
**Action**: `update_meeting`
**What it does**: Modifies an existing meeting
**Inputs**:
- `meeting_id`: Zoom meeting ID
- `topic`: New topic (optional)
- `start_time`: New start time (optional)
- `duration`: New duration (optional)
- `settings`: Updated settings (optional)
- `attendees`: Add/remove attendees (optional)

**Outputs**:
- Updated meeting details
- Proof of changes

**Example User Request**:
```
"Move my 2pm meeting to 3pm and add sarah@example.com"
```

**What ExecuteOS Does**:
1. Finds the 2pm meeting
2. Updates start time to 3pm
3. Adds sarah@example.com as attendee
4. Sends updated invites
5. Confirms changes

---

### 4. Delete/Cancel Meetings ✅
**Action**: `delete_meeting`
**What it does**: Cancels a scheduled meeting
**Inputs**:
- `meeting_id`: Zoom meeting ID
- `notify_attendees`: Whether to notify attendees (default: true)

**Outputs**:
- Confirmation of cancellation
- Proof (cancellation notice)

**Example User Request**:
```
"Cancel my meeting with the team tomorrow"
```

**What ExecuteOS Does**:
1. Finds the meeting
2. Cancels it
3. Notifies all attendees
4. Confirms cancellation

---

### 5. Get Meeting Details ✅
**Action**: `get_meeting`
**What it does**: Retrieves full details of a specific meeting
**Inputs**:
- `meeting_id`: Zoom meeting ID

**Outputs**:
- Complete meeting information:
  - Topic, description, start/end times
  - Attendees list, host info
  - Settings (password, waiting room, recording, etc.)
  - Join URLs, dial-in numbers
  - Registration info (if required)

**Example User Request**:
```
"What's the join link for my meeting with John?"
```

**What ExecuteOS Does**:
1. Finds the meeting
2. Retrieves join URL
3. Provides link and password (if set)
4. Shows meeting details

---

## Real-World Use Cases

### 1. Automated Meeting Scheduling
**Scenario**: User wants to schedule recurring team standups
**Request**: "Set up daily standup meetings at 9am for the next month"
**What ExecuteOS Does**:
- Creates recurring Zoom meetings
- Invites team members
- Sets up calendar invites
- Provides meeting links

### 2. Client Onboarding
**Scenario**: User needs to schedule onboarding calls with new clients
**Request**: "Schedule a 30-minute onboarding call with newclient@example.com for next Tuesday at 10am"
**What ExecuteOS Does**:
- Creates Zoom meeting
- Invites client
- Sends calendar invite
- Provides join link
- Adds to CRM (if connected)

### 3. Interview Scheduling
**Scenario**: User is hiring and needs to schedule interviews
**Request**: "Create a Zoom interview link for candidate@example.com tomorrow at 2pm"
**What ExecuteOS Does**:
- Creates meeting with password
- Invites candidate
- Sends interview details
- Adds to calendar
- Tracks in ATS (if connected)

### 4. Team Collaboration
**Scenario**: User needs to quickly set up a team sync
**Request**: "Start a Zoom meeting right now with the design team"
**What ExecuteOS Does**:
- Creates instant meeting
- Invites design team members
- Provides join link immediately
- Sends notifications

### 5. Meeting Management
**Scenario**: User needs to reschedule multiple meetings
**Request**: "Move all my meetings tomorrow back by 1 hour"
**What ExecuteOS Does**:
- Lists all meetings for tomorrow
- Updates each meeting's start time
- Notifies all attendees
- Confirms changes

---

## Integration with Other Capabilities

### Calendar Integration
- **Google Calendar**: Automatically creates calendar events when Zoom meetings are created
- **Microsoft 365 Calendar**: Syncs with Outlook calendar
- **Apple Calendar**: Adds to iCal (via Google Calendar sync)

### Email Integration
- **Gmail/Outlook**: Sends meeting invites via email
- **Email Templates**: Uses templates for professional invites

### CRM Integration
- **Salesforce**: Logs meetings as activities
- **HubSpot**: Tracks meeting outcomes
- **Pipedrive**: Associates meetings with deals

### Social/Communication
- **Slack**: Posts meeting links in channels
- **Teams**: Creates Teams calendar events
- **Discord**: Shares meeting links

---

## Execution Flow Example

**User Request**: "Schedule a product demo with acme@example.com next Friday at 3pm"

**ExecuteOS Execution**:
1. **Router**: Classifies as EXECUTE mode (scheduling action)
2. **Planner**: Creates plan:
   - Step 1: Create Zoom meeting (Friday 3pm, 60min)
   - Step 2: Invite acme@example.com
   - Step 3: Create Google Calendar event (if connected)
   - Step 4: Send email invite (if Gmail connected)
   - Step 5: Generate proof bundle
3. **Execution**:
   - Creates Zoom meeting via API
   - Gets meeting ID and join URL
   - Invites acme@example.com
   - Creates calendar event
   - Sends email invite
   - Generates proof (meeting link, confirmation)
4. **Result**: 
   - Meeting created
   - Invite sent
   - Calendar event added
   - Proof provided (meeting link, screenshot, timestamp)

---

## Proof Generation

Every Zoom action generates verifiable proof:

**Create Meeting Proof**:
```json
{
  "action": "create_meeting",
  "meeting_id": "123456789",
  "join_url": "https://zoom.us/j/123456789",
  "start_url": "https://zoom.us/s/123456789?zak=...",
  "topic": "Product Demo",
  "start_time": "2024-01-15T15:00:00Z",
  "attendees": ["acme@example.com"],
  "timestamp": "2024-01-10T10:00:00Z",
  "screenshot": "data:image/png;base64,..." // Meeting confirmation page
}
```

**Update Meeting Proof**:
```json
{
  "action": "update_meeting",
  "meeting_id": "123456789",
  "changes": {
    "start_time": "2024-01-15T16:00:00Z",
    "attendees_added": ["sarah@example.com"]
  },
  "timestamp": "2024-01-11T09:00:00Z"
}
```

---

## Security & Permissions

**OAuth Scopes Required**:
- `meeting:write` - Create, update, delete meetings
- `meeting:read` - View meeting details
- `user:read` - Access user profile

**Risk Level**: Medium
- Meetings can be created/updated/deleted
- Attendees can be added/removed
- Settings can be changed
- Requires approval for high-risk actions

**Approval Required For**:
- Deleting meetings with many attendees
- Changing recurring meeting settings
- Creating meetings with external participants (if configured)

---

## Error Handling

**Common Errors & Recovery**:
1. **Token Expired**: Auto-refresh OAuth token
2. **Invalid Time**: Clarify timezone or suggest alternatives
3. **Attendee Not Found**: Ask for correct email
4. **Meeting Conflict**: Suggest alternative times
5. **API Rate Limit**: Retry with backoff

**Fallback Options**:
- If Zoom API fails → Browser operator (create via web UI)
- If browser fails → Assisted mode (provide instructions)

---

## Benefits

### For Users
- **Time Saved**: No manual meeting creation
- **Consistency**: Standardized meeting setup
- **Integration**: Works with calendar, email, CRM
- **Proof**: Verifiable meeting creation

### For ExecuteOS
- **Execution Completeness**: Can handle full meeting lifecycle
- **Real-World Actions**: Demonstrates real execution capability
- **Integration Depth**: Connects multiple systems (Zoom + Calendar + Email)
- **User Trust**: Provides proof of every action

---

## Implementation Status

**Status**: ❌ Not Yet Implemented

**Next Steps**:
1. Create `lib/connectors/native/zoom.ts`
2. Implement OAuth 2.0 flow
3. Add all 5 capabilities
4. Generate proof bundles
5. Register in connector registry
6. Add tests
7. Update documentation

---

**Generated**: $(date)
**Connector**: Zoom
**Type**: OAuth 2.0
**Priority**: High
