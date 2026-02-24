#!/bin/bash

# Phase 4 Test Script
# Tests recurring goals and outcome memory

echo "=== Phase 4 Testing: Recurring Goals & Outcome Memory ==="
echo ""

# Check if migrations are run
echo "1. Checking migrations..."
echo "   Run these in Supabase SQL Editor if not already:"
echo "   - supabase/migrations/017_recurring_goals.sql"
echo "   - supabase/migrations/019_phase4_recurring_enhancements.sql"
echo ""

# Test recurring goals cron
echo "2. Testing recurring goals cron..."
echo "   Run: curl -X GET 'http://localhost:3000/api/cron/recurring-goals' -H 'Authorization: Bearer \$CRON_SECRET'"
echo ""

# Test outcome memory
echo "3. Testing outcome memory..."
echo "   Check execution_memory table:"
echo "   SELECT * FROM execution_memory WHERE user_id = '<your_user_id>' AND goal_type = 'GET_CLIENTS';"
echo ""

echo "=== Manual Testing Steps ==="
echo ""
echo "1. Create a daily recurring GET_CLIENTS goal"
echo "2. Verify goal page shows: 'Runs daily • Next run: [date]'"
echo "3. Click 'Pause Recurring' - verify button changes to 'Resume Recurring'"
echo "4. Click 'Resume Recurring' - verify button changes back"
echo "5. Complete the goal, then trigger cron - verify goal re-executes"
echo "6. Send emails successfully - check execution_memory table"
echo "7. Create new goal - verify memory is applied (check subject lines)"
echo ""

echo "✅ Test script complete. Follow manual steps above."
