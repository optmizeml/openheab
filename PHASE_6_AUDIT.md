# Phase 6 Audit: Viral Distribution

## Current State

### ✅ Already Available
- Goal execution page with metrics and timeline
- Events and metrics data
- Goal completion status

### ⏳ Missing / Needs Implementation

1. **Shareable Receipt Page**
   - ⏳ Public route: `/goals/[id]/share`
   - ⏳ Shows metrics + timeline highlights
   - ⏳ "Powered by ExecuteOS" watermark
   - ⏳ No authentication required (public)

2. **One-Click Share**
   - ⏳ Share button on goal page
   - ⏳ Copy link to clipboard
   - ⏳ Share to social media (optional)

3. **Public Gallery**
   - ⏳ Gallery page: `/gallery`
   - ⏳ Shows opt-in goals
   - ⏳ Filterable by goal type
   - ⏳ "Before/After" result cards

4. **Opt-In Toggle**
   - ⏳ Toggle on goal page: "Share publicly"
   - ⏳ Stores in `goals.public` or `goals.shareable` field
   - ⏳ Default: false (private)

## Implementation Plan

### Task 1: Shareable Receipt Page
- Create `/app/goals/[id]/share/page.tsx`
- Public route (no auth required)
- Shows:
  - Goal title and type
  - Key metrics (emails sent, replies received, etc.)
  - Timeline highlights (top 10 events)
  - Completion status
  - "Powered by ExecuteOS" watermark
  - CTA to try ExecuteOS

### Task 2: Share Button
- Add share button to goal page
- Copy share link to clipboard
- Show success message
- Optional: Native share API

### Task 3: Public Gallery
- Create `/app/gallery/page.tsx`
- Shows goals where `public = true`
- Filter by goal type
- Sort by completion date
- "Before/After" cards showing results

### Task 4: Opt-In Toggle
- Add toggle to goal page
- Update goal `public` field
- Show confirmation message
- Respect privacy (default: false)

### Task 5: Database Migration
- Add `public` boolean field to `goals` table
- Default: false
- Index for gallery queries

## Files to Create/Modify

### New Files
- `app/goals/[id]/share/page.tsx` - Shareable receipt page
- `app/gallery/page.tsx` - Public gallery
- `components/executeos/share-button.tsx` - Share button component
- `components/executeos/public-toggle.tsx` - Opt-in toggle
- `supabase/migrations/020_phase6_public_sharing.sql` - Database migration

### Modified Files
- `components/executeos/goal-execution-page.tsx` - Add share button and opt-in toggle
- `app/goals/[id]/page.tsx` - Pass public flag

## Success Criteria

✅ Shareable receipt page works (public, no auth)  
✅ Share button copies link to clipboard  
✅ Public gallery shows opt-in goals  
✅ Opt-in toggle works  
✅ Watermark appears on receipt page  
✅ Gallery filterable by goal type  
