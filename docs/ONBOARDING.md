# ExecuteOS Viral Onboarding

**Last Updated:** 2026-01-30  
**Status:** ✅ Core Flow Complete, ⏳ Viral Elements Pending

---

## Goal

Convert a cold user into "holy sh*t" in **< 60 seconds**.

---

## Current Onboarding Flow

### Step 1: Identity Setup (`/onboarding`)
**Duration:** ~30 seconds

**What happens:**
1. User signs up (email/password or OAuth)
2. Identity profile form:
   - Name
   - Email
   - Role (Student/Worker/Business/Creator/Personal Life)
   - Goals (chips: Inbox zero, Schedule week, Apply jobs, Get clients, etc.)
   - Tone preference (Professional/Casual/Friendly)
   - Risk tolerance (Low/Medium/High)

**Database:** Creates `identity_profiles` record  
**Auto-assigns:** FREE plan subscription

---

### Step 2: Beta Onboarding (`/onboarding/beta`)
**Duration:** ~20 seconds

**What happens:**
1. **Training Step:**
   - Tone selection (Professional/Casual/Friendly)
   - Risk tolerance (Low/Medium/High)
   - Saves to `identity_profiles`

2. **Connection Step (Optional):**
   - Connect Google (Gmail + Calendar)
   - Connect Slack (optional, can skip)
   - Checks `oauth_connections` table

3. **First Run:**
   - Triggers orchestrator run (`/api/orchestrator/run`)
   - Marks `onboarding_completed_at` timestamp
   - Redirects to first win screen

**Files:**
- `components/onboarding/beta-onboarding-flow.tsx`
- `app/onboarding/beta/page.tsx`

---

### Step 3: First Win Screen (`/onboarding/first-win`)
**Duration:** ~10 seconds

**What happens:**
1. Shows **actions handled count** (from orchestrator run)
2. Shows **time saved** (calculated from action types)
3. Highlights **top 3 actions** completed
4. Feedback question: "Was this helpful?" (Yes/No + optional note)
5. Stores feedback in `identity_profiles.first_win_feedback`
6. Marks `first_win_completed = true`

**Files:**
- `components/onboarding/first-win-screen.tsx`
- `app/onboarding/first-win/page.tsx`

**Metrics Shown:**
- Actions handled: `orchestrator_runs.actions_executed`
- Time saved: Calculated from action types (email=3min, calendar=2min, etc.)
- Top actions: From `agent_actions` table

---

## Viral Onboarding Enhancements (TODO)

### 1. "Holy Sh*t" Demo Flow ⏳
**Goal:** One-click demo that executes a real action

**Options:**
- **Option A:** "Make my week run itself"
  - Calendar + inbox + tasks + reminders
  - Shows steps in chat
  - Executes real actions when connected
  - Shows proof
  - Ends with shareable receipt

- **Option B:** "Get me clients"
  - Lead sourcing + outreach + booking flow + follow-ups
  - Shows steps in chat
  - Executes real actions when connected
  - Shows proof
  - Ends with shareable receipt

**Implementation:**
- Create `/onboarding/demo` route
- Pre-configured goal that runs immediately
- Shows streaming execution
- Generates shareable receipt at end

---

### 2. Activation Tracking ⏳
**Goal:** Track conversion funnel metrics

**Events to Track:**
- `onboarding_started` - User lands on `/onboarding`
- `identity_setup_completed` - Profile created
- `google_connected` - OAuth completed
- `first_run_started` - Orchestrator triggered
- `first_run_completed` - Actions executed
- `first_win_viewed` - First win screen shown
- `first_win_feedback` - User provides feedback
- `referral_code_used` - User uses referral code

**Implementation:**
- Add analytics events to onboarding flow
- Track in `analytics_events` table or external service (PostHog/Mixpanel)
- Create conversion funnel dashboard

---

### 3. Referral Loop ⏳
**Goal:** Generate shareable receipt + referral reward

**Flow:**
1. After first win, show "Share your success" card
2. Generate referral code: `REF-{userId}-{random}`
3. Create shareable receipt page: `/r/{receiptId}`
4. Show referral link with reward: "Get 100 credits when friends sign up"
5. Track referrals in `referrals` table
6. Apply credits when referral completes

**Implementation:**
- `components/executeos/share-card.tsx` (exists, needs enhancement)
- `app/r/[id]/page.tsx` (receipt page, exists)
- Referral code generation (`lib/executeos/distribution-engine.ts`)
- Credit rewards (`lib/billing/credits.ts`)

---

### 4. Upgrade Moment ⏳
**Goal:** Convert when user hits "continue" on second big task

**Flow:**
1. User completes first task (free tier)
2. User starts second task
3. System detects: "This will use X credits. Upgrade to Pro for unlimited?"
4. Shows upgrade CTA with:
   - Current usage
   - Credits remaining
   - What they'll get with upgrade
5. One-click upgrade → Stripe checkout
6. Auto-resume after payment

**Implementation:**
- `components/executeos/upgrade-cta.tsx` (exists)
- Credit check before expensive actions
- Upgrade CTA shown when credits low

---

### 5. Sample Prompts ⏳
**Goal:** Help users discover what's possible

**First Task Wizard:**
- Show chips with sample prompts:
  - "Clear my inbox"
  - "Schedule my week"
  - "Find 10 potential clients"
  - "Apply to 5 jobs"
  - "Organize my tasks"
- User clicks chip → Pre-fills input
- Runs immediately

**Implementation:**
- Add sample prompts to onboarding flow
- Pre-fill chat input with selected prompt
- Trigger conversation immediately

---

## Onboarding Analytics

### Key Metrics

**Conversion Funnel:**
1. Signup → Identity Setup: **Target: 90%**
2. Identity Setup → First Run: **Target: 80%**
3. First Run → First Win: **Target: 70%**
4. First Win → Second Task: **Target: 50%**
5. Second Task → Upgrade: **Target: 20%**

**Time to Value:**
- **Target:** < 60 seconds from signup to first action
- **Current:** ~60 seconds (meets target ✅)

**Activation Rate:**
- **Target:** 70% of users complete first win
- **Current:** Tracked in `first_win_completed` field

---

## A/B Testing Hooks

**Onboarding Copy:**
- Welcome message variants
- Role selection copy
- Goal selection copy
- First win messaging

**Implementation:**
- Add `onboarding_variant` to `identity_profiles`
- Random assignment on signup
- Track conversion by variant

---

## Current Status

✅ **Complete:**
- Identity setup flow
- Beta onboarding flow
- First win screen
- Connection flows (Google, Slack)
- First orchestrator run

⏳ **Pending:**
- "Holy sh*t" demo flow
- Activation tracking events
- Referral loop enhancement
- Upgrade moment optimization
- Sample prompts wizard
- A/B testing infrastructure

---

## Next Steps

1. **Implement "Holy Sh*t" Demo**
   - Choose best demo option (A or B)
   - Create `/onboarding/demo` route
   - Pre-configure goal
   - Add streaming execution
   - Generate shareable receipt

2. **Add Activation Tracking**
   - Add analytics events to onboarding flow
   - Create conversion funnel dashboard
   - Track key metrics

3. **Enhance Referral Loop**
   - Improve share card UI
   - Add referral code generation
   - Create referral tracking
   - Apply credit rewards

4. **Optimize Upgrade Moment**
   - Detect upgrade opportunities
   - Show contextual upgrade CTAs
   - Streamline checkout flow

---

**For questions or improvements:** support@executeos.com
