# Phase 1 Audit: Universal Task Entry + Planner

## Current State Analysis

### ✅ What EXISTS

1. **"Do This For Me" Entry Point**
   - Location: `/goal/custom/start`
   - Component: `components/executeos/custom-goal-start.tsx`
   - Gating: Behind completed goals OR paid plan
   - Input: Textarea + constraints (speed, risk, maxSteps)
   - API: `POST /api/goals/execute` → creates goal + run

2. **Universal Planner**
   - Location: `lib/executeos/planner.ts`
   - Function: `generateExecutionPlan()`
   - Fixed goals: Deterministic planning
   - Custom goals: LLM-based planning (GPT-4o-mini)
   - Output: `ExecutionPlan` with steps array

3. **Execution Queue UI**
   - Location: `components/executeos/execution-queue.tsx`
   - Shows: Plan steps with status (pending/running/completed/paused/blocked/simulated)
   - Updates: Polling every 3 seconds
   - CTAs: Connect buttons for blocked steps

4. **Event System**
   - Events emitted: `intent_received`, `plan_generated`, `plan_step_started`, `plan_step_completed`
   - Location: `lib/executeos/engine.ts`

### ⚠️ What NEEDS IMPROVEMENT

1. **PlanStep Interface Missing Fields**
   - ❌ `riskLevel` (low/med/high)
   - ❌ `requiredIntegrations` (array)
   - ❌ `unblockAction` (connect_gmail/upload_csv/approve_step/add_credentials)
   - Currently: Only has `id`, `description`, `requiredCapabilities`, `executionMode`, `dependencies`

2. **Event Emission**
   - ❌ Missing `plan_step_created` events for each step
   - ⚠️ "Starting..." event should be within 1 second (currently `intent_received` is emitted, but could be faster)

3. **Execution Queue UI**
   - ⚠️ CTA buttons exist but could be enhanced:
     - Upload CSV button
     - Approve step button
     - Better visual hierarchy

4. **Live Updates**
   - ⚠️ Polling every 3s works but SSE would be better
   - Current: `fetchPlan()` called every 3s

5. **Never Idle Rule**
   - ⚠️ Need to ensure "Starting..." event within 1 second
   - Currently: `intent_received` is emitted, but timing could be improved

## Phase 1 Requirements vs Current State

| Requirement | Status | Notes |
|------------|--------|-------|
| "Do This For Me" entry point | ✅ Complete | Gated, has constraints |
| Universal planner | ✅ Complete | LLM-based for custom goals |
| Plan steps with all fields | ⚠️ Partial | Missing riskLevel, requiredIntegrations, unblockAction |
| plan_step_created events | ❌ Missing | Need to emit for each step |
| Execution Queue UI | ✅ Complete | Has CTAs, could enhance |
| Live updates (SSE/polling) | ⚠️ Partial | Polling works, SSE preferred |
| "Never idle" rule (1s) | ⚠️ Partial | Intent received emitted, but could be faster |

## Implementation Plan

1. **Enhance PlanStep Interface**
   - Add `riskLevel?: 'low' | 'medium' | 'high'`
   - Add `requiredIntegrations?: string[]`
   - Add `unblockAction?: string`

2. **Update Planner**
   - Extract `requiredIntegrations` from capabilities
   - Add `riskLevel` assessment
   - Add `unblockAction` based on step type

3. **Emit plan_step_created Events**
   - After plan generation, emit event for each step
   - Include step metadata in event data

4. **Improve "Never Idle" Rule**
   - Emit "Starting..." event immediately (within 100ms)
   - Then emit `intent_received` with full details

5. **Enhance Execution Queue UI**
   - Add Upload CSV button for lead import steps
   - Add Approve button for ask_user steps
   - Improve visual hierarchy

6. **Add SSE Support (Optional)**
   - Create `/api/goals/[id]/events/stream` endpoint
   - Update Execution Queue to use SSE if available, fallback to polling
