# Phase 6 Testing Guide: Viral Distribution

## Overview
Phase 6 implements shareable execution receipts, public gallery, one-click sharing, and "Powered by ExecuteOS" watermark for viral growth.

## Prerequisites
- Phase 1-5 completed
- Migration run: `020_phase6_public_sharing.sql`
- At least one completed goal

## Test 1: Opt-In Toggle

### Steps
1. Create and complete a goal
2. Navigate to goal page
3. **Expected**: See "Private" button in header
4. Click "Private" button
   - **Expected**: 
     - Confirmation dialog appears
     - After confirming, button changes to "Public"
     - Button styling changes (indigo border)
5. Click "Public" button again
   - **Expected**: 
     - Button changes back to "Private"
     - No confirmation needed

### Verify
- Toggle works correctly
- Confirmation appears when making public
- Button state reflects current setting
- Changes persist after page refresh

## Test 2: Share Button

### Steps
1. Make a goal public (toggle to "Public")
2. **Expected**: "Share" button becomes enabled
3. Click "Share" button
   - **Expected**: 
     - If native share available: Share dialog opens
     - Otherwise: Link copied to clipboard
     - Button shows "Copied!" for 2 seconds
4. Paste link
   - **Expected**: Link is `/goals/[id]/share`

### Verify
- Share button disabled when private
- Share button enabled when public
- Link copied correctly
- Native share works (if available)
- "Copied!" feedback appears

## Test 3: Shareable Receipt Page

### Steps
1. Make a goal public
2. Copy share link
3. Open link in incognito/private window (or different browser)
4. **Expected**: See public receipt page with:
   - Goal title and type
   - Key metrics (emails sent, replies, etc.)
   - Timeline highlights (top 10 events)
   - Completion status
   - "Try ExecuteOS Free" CTA
   - "Powered by ExecuteOS" watermark at bottom

### Verify
- Page loads without authentication
- All data displays correctly
- Metrics show accurate numbers
- Timeline highlights show key events
- CTA button works
- Watermark appears

## Test 4: Public Gallery

### Steps
1. Make 2-3 goals public
2. Navigate to `/gallery`
3. **Expected**: See gallery page with:
   - Header: "Execution Gallery"
   - Filter buttons (All Goals, Get Clients, Apply Jobs, etc.)
   - Grid of goal cards
   - Each card shows:
     - Goal title
     - Creation date
     - Status badge
     - Key metric
     - "View Results" button
4. Click a goal card
   - **Expected**: Navigate to share receipt page

### Verify
- Gallery shows only public goals
- Filters work correctly
- Goal cards display correctly
- Clicking card navigates to receipt page
- Empty state shows when no public goals

## Test 5: Gallery Filters

### Steps
1. Create goals of different types (GET_CLIENTS, APPLY_JOBS, RUN_SOCIAL)
2. Make them all public
3. Navigate to `/gallery`
4. Click "Get Clients" filter
   - **Expected**: Only GET_CLIENTS goals shown
5. Click "All Goals" filter
   - **Expected**: All goals shown

### Verify
- Filters work correctly
- URL updates with `?type=` parameter
- Filter state persists on refresh
- All goal types filterable

## Test 6: Share Receipt Privacy

### Steps
1. Make a goal public
2. Copy share link
3. Make goal private again
4. Try to access share link
   - **Expected**: 404 Not Found

### Verify
- Private goals not accessible via share link
- 404 page shown for private goals
- Public goals accessible without auth

## Test 7: Watermark

### Steps
1. Open any share receipt page
2. Scroll to bottom
3. **Expected**: See "Powered by ExecuteOS" watermark
4. Check styling
   - **Expected**: Small, subtle, centered

### Verify
- Watermark appears on all receipt pages
- Styling is subtle and professional
- Text is correct

## Test 8: CTA on Receipt Page

### Steps
1. Open share receipt page
2. Scroll to CTA section
3. **Expected**: See:
   - "Want similar results?" heading
   - Description text
   - "Try ExecuteOS Free" button
4. Click button
   - **Expected**: Navigate to homepage

### Verify
- CTA section appears
- Button works correctly
- Navigates to homepage

## Test 9: Gallery Empty State

### Steps
1. Make all goals private
2. Navigate to `/gallery`
3. **Expected**: See empty state with:
   - Icon
   - "No public goals yet" message
   - Encouragement text

### Verify
- Empty state displays correctly
- Message is encouraging
- No errors shown

## Test 10: Share Link Format

### Steps
1. Make a goal public
2. Copy share link
3. Check link format
   - **Expected**: `https://your-domain.com/goals/[goal-id]/share`

### Verify
- Link format is correct
- Link is absolute (includes domain)
- Link works when pasted

## Success Criteria

✅ Opt-in toggle works  
✅ Share button copies link  
✅ Share receipt page loads (public, no auth)  
✅ Public gallery shows opt-in goals  
✅ Gallery filters work  
✅ Private goals not accessible  
✅ Watermark appears  
✅ CTA works  
✅ Empty state shows  
✅ Share links work  

## Known Limitations

- Share button requires goal to be public (by design)
- Gallery shows max 50 goals (can be paginated)
- No social media preview cards yet (can be added with Open Graph)

## Setup Instructions

1. **Run migration**:
   ```sql
   -- In Supabase SQL Editor
   -- Run: supabase/migrations/020_phase6_public_sharing.sql
   ```

2. **Test sharing**:
   - Create a goal
   - Complete it
   - Make it public
   - Share the link
   - Verify receipt page loads

3. **Test gallery**:
   - Make multiple goals public
   - Navigate to `/gallery`
   - Verify goals appear
   - Test filters
