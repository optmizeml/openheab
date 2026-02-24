# PHASE 17 — MULTIMODAL PIPELINE (VIDEO)

## Overview

Video ingestion and processing pipeline that extracts keyframes, detects scenes, generates timelines, and extracts SOPs and risks from video content.

## Features

### Video Processing
- **Keyframe Extraction**: Sample keyframes at intervals or scene changes
- **Scene Detection**: Identify scene boundaries and categorize scenes
- **Timeline Generation**: Create timeline of events from scenes
- **SOP Extraction**: Extract Standard Operating Procedures with step-by-step instructions
- **Risk Extraction**: Identify potential risks, hazards, and mitigation strategies

### Integration
- **Outcome Contracts**: Video processing generates outcome contracts
- **Proof Engine**: Proof bundles include video hashes, keyframe hashes, and timeline hashes
- **EXECUTE Mode**: SOP steps can become tasks (gated by explicit intent + approvals)

## Files

- `lib/executeos/media/video.ts` - Video processing logic
- `app/api/video/upload/route.ts` - Video upload API
- `app/api/video/process/route.ts` - Video processing API (from URL)
- `app/api/video/processings/[processingId]/route.ts` - Processing retrieval API
- `supabase/migrations/044_video_processings.sql` - Database schema

## API Endpoints

### POST `/api/video/upload`
Upload video file and process.

**Request:**
- `file`: Video file (multipart/form-data)
- `extractKeyframes`: Boolean (optional, default: true)
- `detectScenes`: Boolean (optional, default: true)
- `generateTimeline`: Boolean (optional, default: true)
- `extractSOP`: Boolean (optional, default: true)
- `extractRisks`: Boolean (optional, default: true)

**Response:**
```json
{
  "processingId": "video_123",
  "summary": "Video summary...",
  "keyframes": [...],
  "scenes": [...],
  "timeline": [...],
  "sop": {
    "title": "Procedure Title",
    "steps": [...],
    "difficulty": "medium"
  },
  "risks": [...],
  "proofBundle": {
    "videoHash": "sha256...",
    "keyframeHashes": [...],
    "timelineHash": "sha256...",
    "timestamps": {...}
  }
}
```

### POST `/api/video/process`
Process video from URL.

**Request:**
```json
{
  "videoUrl": "https://example.com/video.mp4",
  "options": {
    "extractKeyframes": true,
    "detectScenes": true,
    "generateTimeline": true,
    "extractSOP": true,
    "extractRisks": true
  }
}
```

### GET `/api/video/processings/[processingId]`
Get video processing results.

**Response:**
```json
{
  "processing": {
    "id": "video_123",
    "summary": "Video summary...",
    "keyframes": [...],
    "scenes": [...],
    "timeline": [...],
    "sop": {...},
    "risks": [...]
  }
}
```

## Database Schema

### `video_processings`
- `id`: Processing ID
- `user_id`: User who uploaded
- `video_url`: URL of video file
- `video_hash`: SHA256 hash of video file
- `duration`: Video duration in seconds
- `resolution`: JSONB {width, height}
- `format`: Video format
- `keyframes`: JSONB array of keyframes
- `scenes`: JSONB array of scenes
- `timeline`: JSONB array of timeline entries
- `sop`: JSONB SOP object
- `risks`: JSONB array of risks
- `summary`: Generated summary

### `video_keyframes`
- `id`: Keyframe ID
- `processing_id`: Reference to processing
- `user_id`: User who owns processing
- `timestamp`: When keyframe occurs (seconds)
- `frame_url`: URL of keyframe image
- `description`: Description of keyframe
- `thumbnail`: Thumbnail URL

## Proof Bundle Structure

```json
{
  "type": "video_processing",
  "videoHash": "sha256 hash of video",
  "keyframeHashes": ["sha256 hash of each keyframe"],
  "timelineHash": "sha256 hash of timeline",
  "timestamps": {
    "uploaded": "ISO timestamp",
    "processed": "ISO timestamp",
    "keyframesExtracted": "ISO timestamp",
    "sopExtracted": "ISO timestamp"
  },
  "metadata": {
    "duration": 120.5,
    "resolution": {"width": 1920, "height": 1080},
    "sceneCount": 5,
    "stepCount": 10,
    "riskCount": 3
  },
  "artifacts": {
    "summary": "Full summary...",
    "keyframeCount": 10,
    "sceneCount": 5,
    "timelineEntries": 5,
    "sopSteps": 10,
    "riskCount": 3
  }
}
```

## SOP to Tasks Conversion

SOP steps can be converted to tasks, but this requires:
- **Explicit Intent**: User must explicitly request task creation
- **Approvals**: Tasks require approval before execution (if `requiresApproval: true`)

```typescript
const { tasks, requiresApproval } = await convertSOPToTasks(sop, processingId, userId, true)

// In EXECUTE mode, this would be gated by:
// 1. Explicit user intent to create tasks
// 2. Approval workflow if requiresApproval is true
```

## Dev Verification Checklist

- [ ] Run migration: `044_video_processings.sql`
- [ ] Create storage bucket: `video-uploads`
- [ ] Test video upload endpoint
- [ ] Test video processing from URL
- [ ] Verify keyframe extraction
- [ ] Verify scene detection
- [ ] Verify timeline generation
- [ ] Verify SOP extraction
- [ ] Verify risk extraction
- [ ] Verify proof bundle includes hashes and timestamps
- [ ] Verify SOP to tasks requires approval
- [ ] Run tests: `npm test tests/video-processing.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/video-processing.test.ts
```

## Usage

```typescript
// Process video
const result = await processVideo(
  videoUrl,
  userId,
  {
    extractKeyframes: true,
    detectScenes: true,
    generateTimeline: true,
    extractSOP: true,
    extractRisks: true,
  }
)

// Get processing
const processing = await getVideoProcessing(processingId)

// Extract SOP
const sop = await extractSOP(processing, userId)

// Convert SOP to tasks (requires approval)
const { tasks, requiresApproval } = await convertSOPToTasks(sop, processingId, userId, true)

// Create outcome contract
const contract = await createOutcomeContractFromVideo(processing, userId)

// Generate proof bundle
const proofBundle = generateVideoProofBundle(processing, result.proofBundle)
```
