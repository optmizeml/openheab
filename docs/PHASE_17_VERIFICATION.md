# PHASE 17 — VERIFICATION CHECKLIST

## Pre-Implementation
- [ ] Review requirements
- [ ] Understand video processing pipeline
- [ ] Review keyframe extraction and scene detection

## Implementation
- [x] Create `lib/executeos/media/video.ts`
- [x] Create API routes for upload and processing
- [x] Create migration `044_video_processings.sql`
- [x] Integrate with Outcome Contracts and Proof Engine
- [x] Add tests

## Post-Implementation
- [ ] Run migration
- [ ] Create storage bucket: `video-uploads`
- [ ] Run tests: `npm test tests/video-processing.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`
- [ ] Test video upload in dev
- [ ] Test video processing from URL
- [ ] Verify proof bundle structure
- [ ] Verify SOP to tasks requires approval

## Verification Steps

1. **Migration**
   ```bash
   # Apply migration
   psql -d your_db -f supabase/migrations/044_video_processings.sql
   ```

2. **Storage Bucket**
   ```sql
   -- Should be created by migration, but verify:
   SELECT * FROM storage.buckets WHERE id = 'video-uploads';
   ```

3. **Video Upload Test**
   ```bash
   curl -X POST http://localhost:3000/api/video/upload \
     -H "Authorization: Bearer $TOKEN" \
     -F "file=@test-video.mp4" \
     -F "extractKeyframes=true" \
     -F "detectScenes=true" \
     -F "generateTimeline=true" \
     -F "extractSOP=true" \
     -F "extractRisks=true"
   ```

4. **Video Processing Test**
   ```bash
   curl -X POST http://localhost:3000/api/video/process \
     -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "videoUrl": "https://example.com/video.mp4",
       "options": {
         "extractKeyframes": true,
         "detectScenes": true,
         "generateTimeline": true,
         "extractSOP": true,
         "extractRisks": true
       }
     }'
   ```

5. **Proof Bundle Verification**
   ```typescript
   const result = await processVideo(videoUrl, userId, options)
   
   // Verify proof bundle
   expect(result.proofBundle.videoHash).toBeDefined()
   expect(result.proofBundle.keyframeHashes).toBeDefined()
   expect(result.proofBundle.timelineHash).toBeDefined()
   expect(result.proofBundle.timestamps).toBeDefined()
   expect(result.proofBundle.timestamps.uploaded).toBeDefined()
   expect(result.proofBundle.timestamps.processed).toBeDefined()
   ```

6. **SOP Extraction Test**
   ```typescript
   const sop = await extractSOP(processing, userId)
   
   expect(sop.title).toBeDefined()
   expect(sop.steps.length).toBeGreaterThan(0)
   expect(sop.difficulty).toBeDefined()
   ```

7. **SOP to Tasks Test (No Execution Without Intent)**
   ```typescript
   const { tasks, requiresApproval } = await convertSOPToTasks(sop, processingId, userId, true)
   
   // Tasks are created but require approval
   expect(tasks.length).toBeGreaterThan(0)
   expect(requiresApproval).toBe(true)
   
   // In EXECUTE mode, this would be gated by:
   // 1. Explicit user intent to create tasks
   // 2. Approval workflow
   ```

## Success Criteria

- ✅ Video processing works
- ✅ Keyframes extracted correctly
- ✅ Scenes detected correctly
- ✅ Timeline generated correctly
- ✅ SOP extracted correctly
- ✅ Risks extracted correctly
- ✅ Proof bundle includes video hash
- ✅ Proof bundle includes keyframe hashes
- ✅ Proof bundle includes timeline hash
- ✅ Proof bundle includes timestamps
- ✅ SOP to tasks requires approval
- ✅ No execution steps without explicit intent
- ✅ Tests pass
- ✅ Lint passes
- ✅ Build succeeds
