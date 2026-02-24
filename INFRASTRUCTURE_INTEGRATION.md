# Infrastructure Integration Guide

## Overview

This guide covers integrating external infrastructure for video processing, audio transcription, and code execution sandbox.

---

## 1. Video Processing

### Option A: FFmpeg (Local)

**Installation**:
```bash
# macOS
brew install ffmpeg

# Ubuntu/Debian
sudo apt-get install ffmpeg

# Windows
# Download from https://ffmpeg.org/download.html
```

**Configuration**:
```env
VIDEO_PROCESSOR_PROVIDER=ffmpeg
```

**Usage**:
```typescript
import { getVideoProcessor } from '@/lib/infrastructure/video-processor'

const processor = getVideoProcessor()
const frames = await processor.extractFrames(videoUrl, {
  strategy: 'uniform',
  framesPerSecond: 1,
  maxFrames: 10,
})
```

### Option B: Cloud API

**Google Video Intelligence**:
```env
VIDEO_PROCESSOR_PROVIDER=cloud
VIDEO_PROCESSOR_API_KEY=your_google_api_key
VIDEO_PROCESSOR_ENDPOINT=https://videointelligence.googleapis.com/v1
```

**AWS Rekognition Video**:
```env
VIDEO_PROCESSOR_PROVIDER=cloud
VIDEO_PROCESSOR_API_KEY=your_aws_access_key
VIDEO_PROCESSOR_ENDPOINT=https://rekognition.us-east-1.amazonaws.com
```

---

## 2. Audio Transcription

### Option A: OpenAI Whisper (Recommended)

**Configuration**:
```env
AUDIO_TRANSCRIBER_PROVIDER=openai
OPENAI_API_KEY=your_openai_key
AUDIO_TRANSCRIBER_LANGUAGE=en
```

**Usage**:
```typescript
import { getAudioTranscriber } from '@/lib/infrastructure/audio-transcriber'

const transcriber = getAudioTranscriber()
const result = await transcriber.transcribe(audioBuffer, 'audio/mp3', {
  language: 'en',
  includeTimestamps: true,
})
```

### Option B: Google Speech-to-Text

```env
AUDIO_TRANSCRIBER_PROVIDER=google
AUDIO_TRANSCRIBER_API_KEY=your_google_api_key
```

### Option C: AssemblyAI

```env
AUDIO_TRANSCRIBER_PROVIDER=assemblyai
AUDIO_TRANSCRIBER_API_KEY=your_assemblyai_key
```

---

## 3. Code Execution Sandbox

### Option A: Docker (Local)

**Installation**:
```bash
# Install Docker Desktop
# https://www.docker.com/products/docker-desktop
```

**Configuration**:
```env
CODE_SANDBOX_PROVIDER=docker
CODE_SANDBOX_TIMEOUT=5000
CODE_SANDBOX_MEMORY_LIMIT=512
```

**Usage**:
```typescript
import { getCodeSandbox } from '@/lib/infrastructure/code-sandbox'

const sandbox = getCodeSandbox()
const result = await sandbox.execute('print("Hello")', 'python', {
  timeout: 5000,
  memoryLimit: 512,
})
```

### Option B: Replit API

```env
CODE_SANDBOX_PROVIDER=replit
CODE_SANDBOX_API_KEY=your_replit_key
CODE_SANDBOX_ENDPOINT=https://replit.com/api
```

### Option C: CodeSandbox API

```env
CODE_SANDBOX_PROVIDER=codesandbox
CODE_SANDBOX_API_KEY=your_codesandbox_key
```

---

## Integration Steps

1. **Install Dependencies**:
   ```bash
   npm install dockerode  # For Docker sandbox
   npm install @google-cloud/video-intelligence  # For Google Video API
   npm install @google-cloud/speech  # For Google Speech API
   ```

2. **Set Environment Variables**:
   Add to `.env.local`:
   ```env
   # Video Processing
   VIDEO_PROCESSOR_PROVIDER=ffmpeg
   
   # Audio Transcription
   AUDIO_TRANSCRIBER_PROVIDER=openai
   OPENAI_API_KEY=your_key
   
   # Code Sandbox
   CODE_SANDBOX_PROVIDER=docker
   ```

3. **Update Implementation Files**:
   - `lib/infrastructure/video-processor.ts` - Add actual implementation
   - `lib/infrastructure/audio-transcriber.ts` - Add actual implementation
   - `lib/infrastructure/code-sandbox.ts` - Add actual implementation

4. **Test Integration**:
   ```bash
   npm test tests/master-implementation.test.ts
   ```

---

## Current Status

- ✅ Infrastructure interfaces created
- ⏳ Actual implementations needed (placeholders ready)
- ⏳ Dependencies need to be installed
- ⏳ Environment variables need to be configured

---

**Status**: Foundation ready. Implementations can be added incrementally.
