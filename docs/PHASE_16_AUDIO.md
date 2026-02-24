# PHASE 16 — MULTIMODAL PIPELINE (AUDIO)

## Overview

Audio ingestion and processing pipeline that transcribes, diarizes, summarizes, and extracts action items from audio files.

## Features

### Audio Processing
- **Transcription**: Convert audio to text using OpenAI Whisper
- **Diarization**: Identify speakers and segment by speaker
- **Summarization**: Generate concise summaries of audio content
- **Action Item Extraction**: Extract actionable items with priorities, assignments, and due dates

### Integration
- **Outcome Contracts**: Audio processing generates outcome contracts
- **Proof Engine**: Proof bundles include transcript hashes, audio hashes, and timestamps
- **EXECUTE Mode**: Action items can become tasks (gated by explicit intent + approvals)

## Files

- `lib/executeos/media/audio.ts` - Audio processing logic
- `app/api/audio/upload/route.ts` - Audio upload API
- `app/api/audio/process/route.ts` - Audio processing API (from URL)
- `app/api/audio/transcripts/[transcriptId]/route.ts` - Transcript retrieval API
- `supabase/migrations/043_audio_transcripts.sql` - Database schema

## API Endpoints

### POST `/api/audio/upload`
Upload audio file and process.

**Request:**
- `file`: Audio file (multipart/form-data)
- `diarize`: Boolean (optional, default: false)
- `summarize`: Boolean (optional, default: true)
- `extractActionItems`: Boolean (optional, default: true)
- `language`: String (optional, ISO 639-1 code)

**Response:**
```json
{
  "transcriptId": "transcript_123",
  "transcript": "Full transcript text...",
  "summary": "Summary of key points...",
  "actionItems": [
    {
      "id": "action_1",
      "text": "Follow up on project",
      "priority": "high",
      "speaker": "Speaker 1",
      "timestamp": 10.5
    }
  ],
  "proofBundle": {
    "transcriptHash": "sha256...",
    "audioHash": "sha256...",
    "timestamps": {
      "uploaded": "2024-01-01T00:00:00Z",
      "transcribed": "2024-01-01T00:01:00Z",
      "processed": "2024-01-01T00:02:00Z"
    }
  }
}
```

### POST `/api/audio/process`
Process audio from URL.

**Request:**
```json
{
  "audioUrl": "https://example.com/audio.mp3",
  "options": {
    "diarize": true,
    "summarize": true,
    "extractActionItems": true,
    "language": "en"
  }
}
```

### GET `/api/audio/transcripts/[transcriptId]`
Get transcript and action items.

**Response:**
```json
{
  "transcript": {
    "id": "transcript_123",
    "transcript": "Full transcript...",
    "summary": "Summary...",
    "diarization": [...],
    "actionItems": [...]
  },
  "actionItems": [...]
}
```

## Database Schema

### `audio_transcripts`
- `id`: Transcript ID
- `user_id`: User who uploaded
- `audio_url`: URL of audio file
- `audio_hash`: SHA256 hash of audio file
- `transcript`: Full transcript text
- `diarization`: JSONB array of speaker segments
- `summary`: Generated summary
- `action_items`: JSONB array of action items
- `duration`: Audio duration in seconds
- `language`: Detected language

### `audio_action_items`
- `id`: Action item ID
- `transcript_id`: Reference to transcript
- `user_id`: User who owns transcript
- `text`: Action item text
- `speaker`: Speaker who mentioned it
- `timestamp`: When it was mentioned (seconds)
- `priority`: low, medium, high
- `assigned_to`: Person assigned
- `due_date`: Due date

## Proof Bundle Structure

```json
{
  "type": "audio_processing",
  "transcriptHash": "sha256 hash of transcript",
  "audioHash": "sha256 hash of audio file",
  "timestamps": {
    "uploaded": "ISO timestamp",
    "transcribed": "ISO timestamp",
    "processed": "ISO timestamp"
  },
  "metadata": {
    "duration": 30.5,
    "language": "en",
    "speakerCount": 2,
    "actionItemCount": 5
  },
  "artifacts": {
    "transcript": "First 1000 chars...",
    "summary": "Full summary...",
    "actionItems": [...]
  }
}
```

## Dev Verification Checklist

- [ ] Run migration: `043_audio_transcripts.sql`
- [ ] Create storage bucket: `audio-uploads`
- [ ] Test audio upload endpoint
- [ ] Test audio processing from URL
- [ ] Verify transcription works
- [ ] Verify diarization works
- [ ] Verify action item extraction
- [ ] Verify proof bundle includes hashes and timestamps
- [ ] Run tests: `npm test tests/audio-processing.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/audio-processing.test.ts
```

## Usage

```typescript
// Process audio file
const result = await processAudio(
  audioUrl,
  userId,
  {
    diarize: true,
    summarize: true,
    extractActionItems: true,
  }
)

// Get transcript
const transcript = await getTranscript(transcriptId)

// Get action items
const actionItems = await getActionItemsForTranscript(transcriptId)

// Create outcome contract
const contract = await createOutcomeContractFromAudio(
  transcript,
  actionItems,
  userId
)

// Generate proof bundle
const proofBundle = generateAudioProofBundle(transcript, actionItems)
```
