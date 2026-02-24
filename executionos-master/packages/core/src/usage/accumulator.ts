/**
 * RunUsageAccumulator: collect usage metrics during execution, flush at finalizeRun.
 * Events are buffered in memory context and never written directly from tool calls.
 */
export interface UsageEventData {
  type:
    | "execution_time_ms"
    | "browser_actions"
    | "nodes_executed"
    | "verifications_run"
    | "human_interventions"
    | "monitor_runs"
    | "proof_pack_generated"
    | "file_downloaded"
    | "file_uploaded";
  quantity: number;
  unit: string;
  metadata?: Record<string, unknown>;
}

export class RunUsageAccumulator {
  private events: UsageEventData[] = [];

  /**
   * Record a usage event (buffered, not written to DB yet).
   */
  record(event: UsageEventData): void {
    this.events.push(event);
  }

  /**
   * Increment a counter-type event (e.g., browser_actions, nodes_executed).
   */
  increment(type: UsageEventData["type"], amount: number = 1, metadata?: Record<string, unknown>): void {
    const existing = this.events.find((e) => e.type === type);
    if (existing) {
      existing.quantity += amount;
      if (metadata) {
        existing.metadata = { ...existing.metadata, ...metadata };
      }
    } else {
      this.events.push({
        type,
        quantity: amount,
        unit: "count",
        metadata,
      });
    }
  }

  /**
   * Record execution time (milliseconds).
   */
  recordExecutionTime(ms: number): void {
    this.increment("execution_time_ms", ms);
  }

  /**
   * Record browser action.
   */
  recordBrowserAction(metadata?: Record<string, unknown>): void {
    this.increment("browser_actions", 1, metadata);
  }

  /**
   * Record node execution.
   */
  recordNodeExecuted(nodeId: string, nodeType: string): void {
    this.increment("nodes_executed", 1, { nodeId, nodeType });
  }

  /**
   * Record verification run.
   */
  recordVerification(metadata?: Record<string, unknown>): void {
    this.increment("verifications_run", 1, metadata);
  }

  /**
   * Record human intervention (blocked, needs_user, etc.).
   */
  recordHumanIntervention(reason: string): void {
    this.increment("human_interventions", 1, { reason });
  }

  /**
   * Record proof pack generation.
   */
  recordProofPack(): void {
    this.increment("proof_pack_generated", 1);
  }

  /**
   * Record file download (bytes).
   */
  recordFileDownload(bytes: number): void {
    this.increment("file_downloaded", bytes);
  }

  /**
   * Record file upload (bytes).
   */
  recordFileUpload(bytes: number): void {
    this.increment("file_uploaded", bytes);
  }

  /**
   * Get all accumulated events (for flushing to DB).
   */
  getEvents(): UsageEventData[] {
    return [...this.events];
  }

  /**
   * Clear accumulator (after flush).
   */
  clear(): void {
    this.events = [];
  }
}
