# Onboarding Flow - "Holy Sh*t" in <60 Seconds

## Overview

One-screen onboarding that gets users to their first "holy sh*t" moment in <60 seconds.

## Flow

### Screen 1: "Give me something you don't want to think about anymore"

**3 questions max:**
1. **"What do you do?"** (role) - Student/Worker/Business/Creator/Personal Life
2. **"What do you want handled?"** (one task) - Pre-defined tasks or custom
3. **"Connect what you use"** (Google/Microsoft) - Optional, only when needed

**Default first win:**
- Turn messy idea into full plan + outreach assets + calendar block + tasks

**If user provides business:**
- Generate landing page copy
- 3 ad angles
- 10 posts
- 1 email sequence
- 1 calendar event for follow-up
- 1 Notion doc (if connected)

**If not connected:**
- Produce copy-ready packets + ask to connect to execute

## Implementation

### Components

- **`components/executeos/onboarding-flow.tsx`** - Main onboarding component
- **`components/onboarding/first-win-screen.tsx`** - First win results screen
- **`components/executeos/explainability-drawer.tsx`** - Explainability drawer

### API Routes

- **`/api/onboarding/golden-task`** - Get/execute golden first task
- **`/api/orchestrator/run`** - Run orchestrator for first sync

### Features

1. **One-screen onboarding** - All questions on one screen
2. **Permission request only when needed** - Not upfront
3. **First win in <60s** - Immediate results
4. **Proof bundle** - Shows what was done
5. **Share button** - Share first win
6. **Explainability drawer** - "Why I did this"

## Explainability Drawer

Shows:
- **Decision reasoning** - Why this action was taken
- **Confidence level** - High/Medium/Low
- **Alternatives considered** - What else was considered
- **Context** - What influenced the decision

## Success Metrics

- **Time to first win**: <60 seconds
- **Completion rate**: >80%
- **Share rate**: >20%
- **Return rate**: >60%
