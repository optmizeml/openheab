# Gold Paths - Demo-Ready Flows
**Phase 5: Perfect demo flows that work every time**

---

## Path 1: Office Admin
**User Intent**: "Schedule a meeting tomorrow at 2pm, create an agenda doc, and email it to team@example.com"

### Expected Flow

1. **Intent Received**
   - Chat: "Got it. I'll handle: Schedule a meeting tomorrow at 2pm, create an agenda doc, and email it to team@example.com"

2. **Plan Generated**
   - Chat: "I've created a plan with 3 steps. Starting now."

3. **Step 1: Create Calendar Event**
   - Chat: "✓ Creating calendar event: Meeting tomorrow at 2pm"
   - **Receipt**: "Calendar event created: [link]"

4. **Step 2: Create Agenda Doc**
   - Chat: "✓ Creating agenda document"
   - **Receipt**: "Document created: [link]"

5. **Step 3: Send Email**
   - Chat: "✓ Sending email to team@example.com"
   - **Receipt**: "Email sent to team@example.com"

6. **Completion**
   - Chat: "Done. 3 steps completed."

### Prerequisites
- Google Calendar connected
- Google Drive connected
- Gmail connected

### Success Criteria
- ✅ All 3 steps execute without approval (low risk)
- ✅ Receipts posted in chat for each action
- ✅ Total time < 30 seconds
- ✅ No errors or pauses

---

## Path 2: Client Acquisition
**User Intent**: "Find leads for my software development business, preview them, then start outreach"

### Expected Flow

1. **Intent Received**
   - Chat: "Got it. I'll handle: Find leads for my software development business, preview them, then start outreach"

2. **Plan Generated**
   - Chat: "I've created a plan with 5 steps. Starting now."

3. **Step 1: Understand Business**
   - Chat: "✓ Understanding your business and ideal clients"

4. **Step 2: Source Leads**
   - Chat: "✓ Sourcing leads automatically"
   - **Receipt**: "Found 25 leads"

5. **Step 3: Lead Preview** (if enabled)
   - Chat: "I need your approval. Preview 20 leads before first outreach"
   - **Drawer Opens**: Shows top 20 leads
   - User clicks "Approve" or "Skip"
   - Chat: "Resuming now."

6. **Step 4: Draft Emails**
   - Chat: "✓ Drafting personalized emails"

7. **Step 5: Send Emails** (rate-limited)
   - Chat: "✓ Sending emails via Gmail"
   - **Receipt**: "Sent 5 emails (rate-limited for safety)"

8. **Completion**
   - Chat: "Done. 5 steps completed. Reply polling will check for responses."

### Prerequisites
- Gmail connected
- Leads provided (paste/CSV) OR auto-sourcing enabled

### Success Criteria
- ✅ Lead preview shown (if enabled)
- ✅ Emails sent with rate limiting
- ✅ Receipts posted in chat
- ✅ Do-not-contact list checked
- ✅ Bounce monitoring active

---

## Path 3: Document → Actions
**User Intent**: "I have a PDF with deadlines, extract them and schedule calendar events"

### Expected Flow

1. **Intent Received**
   - Chat: "Got it. I'll handle: I have a PDF with deadlines, extract them and schedule calendar events"

2. **Plan Generated**
   - Chat: "I've created a plan with 3 steps. Starting now."

3. **Step 1: Upload PDF**
   - Chat: "I need your help: Upload the PDF file"
   - **User uploads file**
   - Chat: "✓ File uploaded"

4. **Step 2: Extract Entities**
   - Chat: "✓ Extracting deadlines from PDF"
   - **Receipt**: "Found 5 deadlines"

5. **Step 3: Create Calendar Events**
   - Chat: "I need your approval. Create 5 calendar events"
   - **Drawer Opens**: Shows preview of 5 events
   - User clicks "Approve"
   - Chat: "Resuming now."
   - Chat: "✓ Created calendar event: [Event 1]"
   - Chat: "✓ Created calendar event: [Event 2]"
   - ... (5 events)

6. **Completion**
   - Chat: "Done. 5 calendar events created."

### Prerequisites
- Google Calendar connected
- File upload capability

### Success Criteria
- ✅ PDF uploaded and parsed
- ✅ Deadlines extracted correctly
- ✅ Approval requested for calendar events
- ✅ All events created after approval
- ✅ Receipts posted in chat

---

## Demo Scripts

### Demo Script 1: Office Admin (30 seconds)

**Setup**:
1. Connect Google Calendar
2. Connect Google Drive
3. Connect Gmail

**Script**:
```
User: "Schedule a meeting tomorrow at 2pm, create an agenda doc, and email it to team@example.com"

System: "Got it. I'll handle: Schedule a meeting tomorrow at 2pm, create an agenda doc, and email it to team@example.com"
System: "I've created a plan with 3 steps. Starting now."
System: "✓ Creating calendar event: Meeting tomorrow at 2pm"
System: "Calendar event created: [link]"
System: "✓ Creating agenda document"
System: "Document created: [link]"
System: "✓ Sending email to team@example.com"
System: "Email sent to team@example.com"
System: "Done. 3 steps completed."
```

**Expected Time**: 20-30 seconds

---

### Demo Script 2: Client Acquisition (60 seconds)

**Setup**:
1. Connect Gmail
2. Provide leads (paste or CSV)

**Script**:
```
User: "Find leads for my software development business, preview them, then start outreach"

System: "Got it. I'll handle: Find leads for my software development business, preview them, then start outreach"
System: "I've created a plan with 5 steps. Starting now."
System: "✓ Understanding your business and ideal clients"
System: "✓ Sourcing leads automatically"
System: "Found 25 leads"
System: "I need your approval. Preview 20 leads before first outreach"
[Drawer opens with lead preview]
User: [Clicks "Approve"]
System: "Resuming now."
System: "✓ Drafting personalized emails"
System: "✓ Sending emails via Gmail"
System: "Sent 5 emails (rate-limited for safety)"
System: "Done. 5 steps completed. Reply polling will check for responses."
```

**Expected Time**: 45-60 seconds

---

### Demo Script 3: Document → Actions (45 seconds)

**Setup**:
1. Connect Google Calendar
2. Have a PDF with dates/deadlines ready

**Script**:
```
User: "I have a PDF with deadlines, extract them and schedule calendar events"

System: "Got it. I'll handle: I have a PDF with deadlines, extract them and schedule calendar events"
System: "I've created a plan with 3 steps. Starting now."
System: "I need your help: Upload the PDF file"
[User uploads PDF]
System: "✓ File uploaded"
System: "✓ Extracting deadlines from PDF"
System: "Found 5 deadlines"
System: "I need your approval. Create 5 calendar events"
[Drawer opens with event preview]
User: [Clicks "Approve"]
System: "Resuming now."
System: "✓ Created calendar event: Project deadline - Jan 15"
System: "✓ Created calendar event: Review meeting - Jan 20"
... (3 more events)
System: "Done. 5 calendar events created."
```

**Expected Time**: 40-45 seconds

---

## Verification Checklist

For each gold path:
- [ ] All steps execute without manual intervention (except approvals)
- [ ] Receipts posted in chat for each action
- [ ] No errors or unexpected pauses
- [ ] Total time < 60 seconds
- [ ] Chat messages are calm and clear
- [ ] Drawer opens for approvals
- [ ] Resume works correctly after approval

---

## Testing

Run each gold path in `/dev/qa`:
- Scenario F: Office Admin
- Scenario G: Client Acquisition
- Scenario H: Document → Actions

All should pass with ✅ status.
