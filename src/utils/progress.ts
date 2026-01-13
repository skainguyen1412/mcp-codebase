import { ProgressCallback } from "../types/mcp.js";

/**
 * Simple progress reporter for MCP operations
 */
export class ProgressReporter {
  private callback: ProgressCallback | null = null;
  private startTime: number = Date.now();
  private lastReportTime: number = 0;
  private throttleMs: number;
  
  constructor(throttleMs: number = 100) {
    this.throttleMs = throttleMs;
  }
  
  /**
   * Set the callback function for progress updates
   */
  setCallback(callback: ProgressCallback): void {
    this.callback = callback;
  }
  
  /**
   * Report progress with throttling
   */
  async report(message: string, force: boolean = false): Promise<void> {
    const now = Date.now();
    
    // Throttle updates unless forced
    if (!force && now - this.lastReportTime < this.throttleMs) {
      return;
    }
    
    this.lastReportTime = now;
    
    if (this.callback) {
      await this.callback(message);
    } else {
      console.log(message);
    }
  }
  
  /**
   * Report progress with percentage
   */
  async reportProgress(
    phase: string,
    current: number,
    total: number,
    itemName?: string
  ): Promise<void> {
    const percent = Math.round((current / total) * 100);
    const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(1);
    
    let message = `${phase}: ${current}/${total} (${percent}%)`;
    if (itemName) {
      message += ` - ${itemName}`;
    }
    message += ` [${elapsed}s]`;
    
    // Force report at 0%, 25%, 50%, 75%, 100%
    const forceReport = current === 0 || current === total || percent % 25 === 0;
    
    await this.report(message, forceReport);
  }
  
  /**
   * Report a phase start
   */
  async reportPhase(phaseNum: number, totalPhases: number, description: string): Promise<void> {
    const message = `Phase ${phaseNum}/${totalPhases}: ${description}`;
    await this.report(message, true);
  }
  
  /**
   * Report completion
   */
  async reportComplete(summary: string): Promise<void> {
    const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(1);
    await this.report(`Complete in ${elapsed}s: ${summary}`, true);
  }
  
  /**
   * Reset the timer
   */
  reset(): void {
    this.startTime = Date.now();
    this.lastReportTime = 0;
  }
}

// Global progress reporter instance
export const progress = new ProgressReporter();
