# PHASE 7: Holy Sh*t Demo Flow

## Overview

Killer demo flow that converts users by showing the full power of ExecuteOS:
**"Get me 10 qualified calls this week for my [offer]"**

## Flow Steps

1. **Infer ICP + Strategy**
   - System analyzes the offer
   - Generates Ideal Customer Profile
   - Creates targeting strategy

2. **Source Leads**
   - Uses lead sources (LinkedIn, Apollo, etc.)
   - Scores leads based on ICP match
   - Returns top candidates

3. **Show Top 20 Lead Preview**
   - Displays lead cards with:
     - Name, company, title
     - Match score
     - Why they match
   - User can review before approval

4. **Ask for Approval Once**
   - Single approval for entire campaign
   - Shows preview of outreach messages
   - User approves or modifies

5. **Send Outreach Across 2 Channels**
   - Primary: Email (via Gmail/Outlook connector)
   - Fallback: LinkedIn (via LinkedIn connector or browser)
   - Personalized messages per lead

6. **Track Replies**
   - Monitors email replies
   - Tracks LinkedIn message responses
   - Identifies interested leads

7. **Book Calendar Slots**
   - For interested leads, books calendar slots
   - Uses Zoom/Google Calendar connector
   - Sends calendar invites

8. **Show Proof Receipts and Time Saved**
   - Displays execution receipts:
     - Emails sent (with proof links)
     - Meetings booked (with calendar links)
     - Time saved estimate
   - Shows shareable receipt

9. **Produce Shareable Public Receipt + Referral Prompt**
   - Generates public receipt page
   - Includes referral link
   - "I discovered something powerful" messaging

## Implementation

See `lib/executeos/demo/holy-shit-demo.ts` for the implementation.

## Demo Mode

In demo mode (executionEnabled=false), the system:
- Simulates all actions
- Shows what WOULD happen
- Generates realistic proof receipts
- Behaves identically to production logic (execution disabled only)

## Acceptance Criteria

- ✅ Demo mode simulates with identical brain, no execution
- ✅ Production does it if connected
- ✅ All steps produce proof
- ✅ Time saved is calculated and displayed
- ✅ Shareable receipt is generated
