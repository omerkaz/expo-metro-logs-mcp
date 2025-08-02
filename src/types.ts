export interface LogEntry {
  id: string;
  timestamp: string;
  level: 'error' | 'warn' | 'info' | 'debug';
  message: string;
  source: 'metro';
  cleanMessage?: string; // Message with ANSI codes stripped
}