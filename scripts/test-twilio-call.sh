#!/bin/bash
# Test Twilio Phone Call
# Usage: ./scripts/test-twilio-call.sh <phone_number>

set -e

PHONE_NUMBER=${1:-"+18504679287"}  # Default to your Twilio number for testing
SCRIPT="Hello, this is a test call from ExecuteOS. If you can hear this, the phone calling feature is working correctly."

echo "Testing Twilio Phone Call..."
echo "Phone Number: $PHONE_NUMBER"
echo "Script: $SCRIPT"
echo ""

# Check if .env.local exists and has Twilio credentials
if [ ! -f .env.local ]; then
    echo "❌ Error: .env.local not found"
    exit 1
fi

if ! grep -q "TWILIO_ACCOUNT_SID" .env.local; then
    echo "❌ Error: TWILIO_ACCOUNT_SID not found in .env.local"
    exit 1
fi

# Load environment variables
export $(grep -v '^#' .env.local | xargs)

# Test the TwiML endpoint
echo "Testing TwiML endpoint..."
TWiML_RESPONSE=$(curl -s "http://localhost:3000/api/voice/twiml?script=${SCRIPT// /%20}&record=false")
if echo "$TWiML_RESPONSE" | grep -q "Response"; then
    echo "✅ TwiML endpoint working"
else
    echo "❌ TwiML endpoint failed"
    echo "Response: $TWiML_RESPONSE"
    exit 1
fi

echo ""
echo "✅ Basic tests passed!"
echo ""
echo "To make an actual call, use ExecuteOS through the UI or API:"
echo "  POST /api/voice/call"
echo "  Body: {"
echo "    \"goalId\": \"test-goal-id\","
echo "    \"runId\": \"test-run-id\","
echo "    \"stepId\": \"test-step-id\","
echo "    \"to\": \"$PHONE_NUMBER\","
echo "    \"script\": \"$SCRIPT\""
echo "  }"
echo ""
echo "Note: Actual calls require valid goal/run IDs and will charge your Twilio account."
