import { LogEntry } from '../types.js';

export interface ParsedLogEntry extends LogEntry {
  metadata?: {
    isQrCode?: boolean;
    qrCodeData?: string;
    errorStack?: string;
    buildProgress?: number;
  };
}

export class MetroLogParser {
  private readonly ANSI_ESCAPE = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;
  private qrCodeBuffer: string[] = [];
  private inQrCode = false;

  parseLine(line: string): ParsedLogEntry | null {
    const cleanLine = this.stripAnsiCodes(line);
    
    // Skip empty lines unless we're in a QR code
    if (!cleanLine.trim() && !this.inQrCode) {
      return null;
    }

    // QR code detection
    if (this.isQrCodeStart(cleanLine)) {
      this.inQrCode = true;
      this.qrCodeBuffer = [cleanLine];
      return null; // Buffer until complete
    }

    if (this.inQrCode) {
      this.qrCodeBuffer.push(cleanLine);
      if (this.isQrCodeEnd(cleanLine) || this.qrCodeBuffer.length > 50) {
        const qrEntry = this.parseQrCode();
        this.inQrCode = false;
        this.qrCodeBuffer = [];
        return qrEntry;
      }
      return null;
    }

    // Standard log parsing
    return this.parseLogLine(cleanLine, line);
  }

  private stripAnsiCodes(text: string): string {
    return text.replace(this.ANSI_ESCAPE, '');
  }

  private isQrCodeStart(line: string): boolean {
    // QR codes in Metro often start with blocks of █ or ▄ characters
    return /^[\s]*[█▄▀]{5,}/.test(line) || 
           line.includes('Scan the QR code') ||
           line.includes('exp://');
  }

  private isQrCodeEnd(line: string): boolean {
    // QR codes typically end with similar block patterns or empty lines
    return this.qrCodeBuffer.length > 10 && 
           (line.trim() === '' || /^[\s]*[█▄▀]{5,}/.test(line));
  }

  private parseQrCode(): ParsedLogEntry {
    const qrText = this.qrCodeBuffer.join('\n');
    const cleanQrText = this.qrCodeBuffer.map(l => this.stripAnsiCodes(l)).join('\n');
    
    // Try to extract URL from QR code area
    const urlMatch = cleanQrText.match(/exp:\/\/[^\s]+/);
    const expoUrl = urlMatch ? urlMatch[0] : undefined;

    return {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      level: 'info',
      message: 'QR Code detected',
      source: 'metro',
      context: {
        rawLog: true,
        preservedFormatting: true
      },
      metadata: {
        isQrCode: true,
        qrCodeData: expoUrl
      }
    };
  }

  private parseLogLine(cleanLine: string, rawLine: string): ParsedLogEntry {
    const level = this.detectLogLevel(cleanLine);
    const source = this.detectSource(cleanLine);
    
    // Check for build progress
    const progressMatch = cleanLine.match(/(\d+)%/);
    const buildProgress = progressMatch ? parseInt(progressMatch[1]) : undefined;

    // Check for error stack traces
    const isStackTrace = /^\s+at\s+/.test(cleanLine);
    
    return {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      level,
      message: rawLine, // Preserve original formatting
      source,
      context: {
        rawLog: true,
        preservedFormatting: true,
        cleanMessage: cleanLine
      },
      metadata: {
        buildProgress,
        errorStack: isStackTrace ? cleanLine : undefined
      }
    };
  }

  private detectLogLevel(line: string): LogEntry['level'] {
    const lowerLine = line.toLowerCase();
    
    if (lowerLine.includes('error') || 
        lowerLine.includes('failed') || 
        lowerLine.includes('exception')) {
      return 'error';
    } else if (lowerLine.includes('warn') || 
               lowerLine.includes('warning')) {
      return 'warn';
    } else if (lowerLine.includes('info') || 
               lowerLine.includes('›') ||
               lowerLine.includes('starting') ||
               lowerLine.includes('loading')) {
      return 'info';
    }
    
    return 'debug';
  }

  private detectSource(line: string): LogEntry['source'] {
    if (line.includes('Metro') || 
        line.includes('bundler') || 
        line.includes('transform')) {
      return 'metro-build';
    } else if (line.includes('Expo') || 
               line.includes('dev server')) {
      return 'expo';
    }
    
    return 'metro';
  }

  // Reset parser state (useful when starting a new log file)
  reset(): void {
    this.qrCodeBuffer = [];
    this.inQrCode = false;
  }
}