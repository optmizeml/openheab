# Testing Twilio Phone Calling

## Quick Test

### 1. Verify Server is Running

```bash
# Check if server is running
curl http://localhost:3000/api/healthz

# Check dev server logs
tail -f /tmp/executeos-dev.log
```

### 2. Test TwiML Endpoint

```bash
# Test the TwiML generation endpoint
curl "http://localhost:3000/api/voice/twiml?script=Hello%20world&record=false"
```

You should see XML response with TwiML.

### 3. Test Phone Call via API

```bash
# Make a test call (replace with actual goal/run IDs)
curl -X POST http://localhost:3000/api/voice/call \
  -H "Content-Type: application/json" \
  -H "Cookie: your-auth-cookie" \
  -d '{
    "goalId": "your-goal-id",
    "runId": "your-run-id",
    "stepId": "test-step",
    "to": "+18504679287",
    "script": "Hello, this is a test call from ExecuteOS."
  }'
```

### 4. Test via ExecuteOS UI

1. Open ExecuteOS in your browser
2. Create a new goal or task
3. Ask ExecuteOS to "Call +18504679287 and say hello"
4. Approve the call when prompted
5. Check the call log in the database

## Verify Webhook Callbacks

### Check Webhook Logs

```bash
# Watch server logs for webhook calls
tail -f /tmp/executeos-dev.log | grep -i "voice\|twilio\|callback"
```

### Expected Webhook Calls

When a call is made, you should see:
1. **Status Callback**: `/api/voice/status-callback` (call status updates)
2. **Recording Callback**: `/api/voice/recording-callback` (if recording enabled)
3. **DTMF Callback**: `/api/voice/dtmf-callback` (if DTMF input collected)
4. **Voicemail Callback**: `/api/voice/voicemail-callback` (if voicemail detected)

### Test Webhook Endpoints Locally

For local testing, use a tool like **ngrok** to expose your local server:

```bash
# Install ngrok: https://ngrok.com/
ngrok http 3000

# Use the ngrok URL in Twilio Console webhook settings:
# https://your-ngrok-url.ngrok.io/api/voice/status-callback
```

## Database Verification

### Check Call Logs

```sql
-- In Supabase SQL Editor
SELECT * FROM call_logs 
ORDER BY created_at DESC 
LIMIT 10;
```

### Check Call Dispositions

```sql
SELECT * FROM call_dispositions 
ORDER BY captured_at DESC 
LIMIT 10;
```

## Troubleshooting

### Call Not Working?

1. **Check Twilio Credentials**:
   ```bash
   grep TWILIO .env.local
   ```

2. **Check Server Logs**:
   ```bash
   tail -f /tmp/executeos-dev.log
   ```

3. **Verify Phone Number Format**:
   - Must be E.164 format: `+18504679287`
   - No spaces, dashes, or parentheses

4. **Check Twilio Console**:
   - Go to https://console.twilio.com/
   - Check "Monitor" → "Logs" → "Calls"
   - Look for errors or failed calls

### Webhooks Not Working?

1. **For Local Development**:
   - Use ngrok to expose local server
   - Update Twilio webhook URLs to use ngrok URL

2. **For Production**:
   - Ensure `NEXT_PUBLIC_API_URL` is set correctly
   - Verify webhook URLs in Twilio Console
   - Check that endpoints are publicly accessible

3. **Check Webhook Signatures**:
   - Twilio signs webhooks with your Auth Token
   - Verify signature in webhook handlers (if implemented)

## Test Script

Use the provided test script:

```bash
./scripts/test-twilio-call.sh +18504679287
```

This will:
- Verify Twilio credentials are set
- Test TwiML endpoint
- Provide instructions for making actual calls

## Next Steps

Once testing is successful:
1. ✅ Phone calling is working
2. ✅ Webhooks are receiving callbacks
3. ✅ Call logs are being stored
4. Ready for production use!
