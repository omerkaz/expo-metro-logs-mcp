import { LogEntry } from '../types.js';

export class LogBuffer {
  private buffer: LogEntry[] = [];
  private readonly maxSize: number;
  private writeIndex = 0;
  private isFull = false;

  constructor(maxSize: number = 1000) {
    this.maxSize = maxSize;
  }

  add(log: LogEntry): void {
    if (this.writeIndex >= this.maxSize) {
      this.writeIndex = 0;
      this.isFull = true;
    }

    this.buffer[this.writeIndex] = log;
    this.writeIndex++;
  }

  getRecent(limit: number = 100): LogEntry[] {
    const totalLogs = this.isFull ? this.maxSize : this.writeIndex;
    const startIndex = Math.max(0, totalLogs - limit);
    
    if (!this.isFull) {
      return this.buffer.slice(startIndex, this.writeIndex)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }

    // Handle circular buffer
    const result: LogEntry[] = [];
    const actualStart = (this.writeIndex + startIndex) % this.maxSize;
    
    for (let i = 0; i < Math.min(limit, totalLogs); i++) {
      const index = (actualStart + i) % this.maxSize;
      if (this.buffer[index]) {
        result.push(this.buffer[index]);
      }
    }
    
    return result.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  clear(): void {
    this.buffer = [];
    this.writeIndex = 0;
    this.isFull = false;
  }

  getStats(): { total: number; byLevel: Record<LogEntry['level'], number> } {
    const allLogs = this.getAll();
    const byLevel: Record<LogEntry['level'], number> = { error: 0, warn: 0, info: 0, debug: 0 };

    allLogs.forEach(log => {
      byLevel[log.level]++;
    });

    return {
      total: allLogs.length,
      byLevel
    };
  }

  getLastBuildStatus(): 'success' | 'failed' | 'building' | 'idle' {
    const recentLogs = this.getRecent(10);
    
    for (const log of recentLogs) {
      const message = log.message.toLowerCase();
      
      if (message.includes('bundle ready') || message.includes('successfully')) {
        return 'success';
      } else if (log.level === 'error' || message.includes('failed')) {
        return 'failed';
      } else if (message.includes('building') || message.includes('bundling')) {
        return 'building';
      }
    }
    
    return 'idle';
  }

  private getAll(): LogEntry[] {
    if (!this.isFull) {
      return this.buffer.slice(0, this.writeIndex);
    }

    const result: LogEntry[] = [];
    for (let i = 0; i < this.maxSize; i++) {
      const index = (this.writeIndex + i) % this.maxSize;
      if (this.buffer[index]) {
        result.push(this.buffer[index]);
      }
    }
    
    return result.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }
}