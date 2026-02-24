/**
 * Abstract job queue for background execution.
 * Supports in-memory (dev), Redis (prod), or Postgres fallback.
 * Single interface for horizontal scaling.
 */

export type JobKind = 'execution' | 'routine' | 'maintenance'

export interface EnqueueExecutionPayload {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  executionEventId?: string | null
  planHash?: string | null
}

export interface EnqueueRoutinePayload {
  organizationId: string
  routineId: string
  runAt: string
}

export interface EnqueueMaintenancePayload {
  organizationId: string
  maintenanceType: 'drift' | 'compression' | 'guarantee' | 'feed'
}

export interface JobQueueAdapter {
  enqueueExecution(payload: EnqueueExecutionPayload): Promise<string | null>
  enqueueRoutine(payload: EnqueueRoutinePayload): Promise<string | null>
  enqueueMaintenance(payload: EnqueueMaintenancePayload): Promise<string | null>
}

const inMemoryQueue: { kind: JobKind; payload: unknown; id: string }[] = []
let inMemoryId = 0

function nextId(): string {
  inMemoryId += 1
  return `mem-${inMemoryId}-${Date.now()}`
}

/**
 * In-memory adapter (dev). Jobs are stored in process memory; no worker drains them automatically.
 */
export const inMemoryJobQueue: JobQueueAdapter = {
  async enqueueExecution(payload: EnqueueExecutionPayload): Promise<string | null> {
    const id = nextId()
    inMemoryQueue.push({ kind: 'execution', payload, id })
    return id
  },
  async enqueueRoutine(payload: EnqueueRoutinePayload): Promise<string | null> {
    const id = nextId()
    inMemoryQueue.push({ kind: 'routine', payload, id })
    return id
  },
  async enqueueMaintenance(payload: EnqueueMaintenancePayload): Promise<string | null> {
    const id = nextId()
    inMemoryQueue.push({ kind: 'maintenance', payload, id })
    return id
  },
}

let currentAdapter: JobQueueAdapter = inMemoryJobQueue

export function setJobQueueAdapter(adapter: JobQueueAdapter): void {
  currentAdapter = adapter
}

export function getJobQueue(): JobQueueAdapter {
  return currentAdapter
}

export async function enqueueExecution(payload: EnqueueExecutionPayload): Promise<string | null> {
  return currentAdapter.enqueueExecution(payload)
}

export async function enqueueRoutine(payload: EnqueueRoutinePayload): Promise<string | null> {
  return currentAdapter.enqueueRoutine(payload)
}

export async function enqueueMaintenance(payload: EnqueueMaintenancePayload): Promise<string | null> {
  return currentAdapter.enqueueMaintenance(payload)
}
