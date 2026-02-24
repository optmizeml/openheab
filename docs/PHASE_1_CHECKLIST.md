# Phase 1 - "REAL WORLD GAP CLOSER" Checklist

## Phase 1A: Phone Calling (Twilio Voice) - COMPLETE IT

### Implementation Plan

#### Files to Create/Modify
- [ ] `lib/executeos/capabilities/voice/call.ts` - Main calling capability
- [ ] `lib/executeos/capabilities/voice/tts.ts` - Text-to-speech generation
- [ ] `lib/executeos/capabilities/voice/disposition.ts` - Call outcome capture
- [ ] `app/api/voice/call/route.ts` - Initiate call API
- [ ] `app/api/voice/callback/route.ts` - Twilio webhook handler
- [ ] `app/api/voice/disposition/route.ts` - Manual disposition capture
- [ ] `supabase/migrations/043_call_logs.sql` - Call logs table
- [ ] `supabase/migrations/044_call_dispositions.sql` - Call dispositions table
- [ ] `tests/capabilities/voice.test.ts` - Capability tests
- [ ] `tests/execution/voice-proof.test.ts` - Proof requirement tests

#### Database Schema
- [ ] `call_logs` table (id, user_id, goal_id, run_id, phone_number, call_sid, status, started_at, ended_at, duration, recording_url, twiml_url)
- [ ] `call_dispositions` table (id, call_log_id, disposition, notes, captured_at, captured_by)

#### API Routes
- [ ] POST `/api/voice/call` - Initiate call with TTS script
- [ ] POST `/api/voice/callback` - Twilio status/webhook handler
- [ ] POST `/api/voice/disposition` - Manual disposition capture

#### Features
- [ ] Place call via Twilio Voice API
- [ ] TTS script generation and playback
- [ ] DTMF input collection
- [ ] Voicemail detection
- [ ] Call recording (optional)
- [ ] Call outcome summarization
- [ ] Human-in-loop fallback (script + checklist)
- [ ] Proof generation (call SID, recording URL, timestamps)
- [ ] UI for manual disposition capture

#### Tests
- [ ] Capability execution test
- [ ] Proof requirement test
- [ ] TTS generation test
- [ ] Disposition capture test
- [ ] Fallback path test

---

## Phase 1B: Social APIs - COMPLETE IT

### Implementation Plan

#### Files to Create/Modify
- [ ] `lib/executeos/capabilities/social/linkedin.ts` - LinkedIn execution
- [ ] `lib/executeos/capabilities/social/twitter.ts` - Twitter/X execution
- [ ] `lib/executeos/capabilities/social/instagram.ts` - Instagram execution
- [ ] `lib/connectors/native/linkedin.ts` - LinkedIn connector
- [ ] `lib/connectors/native/twitter.ts` - Twitter connector
- [ ] `tests/capabilities/social-execution.test.ts` - Social execution tests

#### Features
- [ ] LinkedIn: Browser operator + assisted deep-link
- [ ] Twitter/X: API key flow + browser operator + assisted
- [ ] Instagram: Assisted + deep links + local operator
- [ ] Proof generation (post URL, screenshots, timestamps)

---

## Phase 1C: PPTX/DOCX Full Fidelity - COMPLETE IT

### Implementation Plan

#### Files to Create/Modify
- [ ] `lib/executeos/capabilities/files/docx-export.ts` - DOCX creation
- [ ] `lib/executeos/capabilities/files/pptx-export.ts` - PPTX creation
- [ ] `tests/capabilities/docx-pptx.test.ts` - File export tests

#### Features
- [ ] DOCX creation with styling
- [ ] PPTX creation with themes
- [ ] File download UI
- [ ] Proof generation (file hash + download link)
