import { EventEmitter } from 'events';
import { promises as fs, createReadStream } from 'fs';
import * as chokidar from 'chokidar';
import * as path from 'path';
import { MetroLogParser, ParsedLogEntry } from '../parsers/MetroLogParser.js';

export class LogFileWatcher extends EventEmitter {
  private watcher: chokidar.FSWatcher | null = null;
  private filePosition: number = 0;
  private partialLine: string = '';
  private isWatching: boolean = false;

  constructor(
    private filePath: string,
    private parser: MetroLogParser
  ) {
    super();
  }

  async start(): Promise<void> {
    if (this.isWatching) {
      throw new Error('Already watching file');
    }

    this.isWatching = true;
    
    // Initialize file position
    await this.initializeFilePosition();

    // Set up file watcher
    this.watcher = chokidar.watch(this.filePath, {
      persistent: true,
      usePolling: process.platform === 'win32', // Windows compatibility
      interval: 100, // Poll every 100ms on Windows
      ignoreInitial: false
    });

    // Handle file events
    this.watcher.on('add', () => this.handleFileCreated());
    this.watcher.on('change', () => this.readNewContent());
    this.watcher.on('unlink', () => this.handleFileDeleted());
    this.watcher.on('error', (error) => this.emit('error', error));

    // Initial read
    await this.readNewContent();
  }

  async stop(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
    this.isWatching = false;
    this.emit('stopped');
  }

  private async initializeFilePosition(): Promise<void> {
    try {
      const stats = await fs.stat(this.filePath);
      // Start from end of file
      this.filePosition = stats.size;
    } catch (error) {
      // File doesn't exist yet
      this.filePosition = 0;
    }
  }

  private async handleFileCreated(): Promise<void> {
    this.emit('fileCreated', this.filePath);
    this.filePosition = 0;
    this.partialLine = '';
    this.parser.reset();
    await this.readNewContent();
  }

  private async handleFileDeleted(): Promise<void> {
    this.emit('fileDeleted', this.filePath);
    this.filePosition = 0;
    this.partialLine = '';
    this.parser.reset();
  }

  private async readNewContent(): Promise<void> {
    try {
      const stats = await fs.stat(this.filePath);
      
      // Check if file was truncated (e.g., log rotation)
      if (stats.size < this.filePosition) {
        this.filePosition = 0;
        this.partialLine = '';
        this.parser.reset();
      }

      // Read only new content
      if (stats.size > this.filePosition) {
        const newContent = await this.readFileChunk(
          this.filePath,
          this.filePosition,
          stats.size - this.filePosition
        );

        this.filePosition = stats.size;
        this.processContent(newContent);
      }
    } catch (error) {
      // File might not exist yet or was deleted
      if ((error as any).code !== 'ENOENT') {
        this.emit('error', error);
      }
    }
  }

  private async readFileChunk(
    filePath: string,
    start: number,
    length: number
  ): Promise<Buffer> {
    const chunks: Buffer[] = [];
    
    return new Promise((resolve, reject) => {
      const stream = createReadStream(filePath, {
        start,
        end: start + length - 1
      });

      stream.on('data', (chunk) => chunks.push(chunk as Buffer));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  }

  private processContent(buffer: Buffer): void {
    const text = buffer.toString('utf-8');
    const lines = text.split(/\r?\n/);
    
    // Handle partial line from previous read
    if (this.partialLine) {
      lines[0] = this.partialLine + lines[0];
      this.partialLine = '';
    }

    // Save last line if it's partial (doesn't end with newline)
    if (!text.endsWith('\n')) {
      this.partialLine = lines.pop() || '';
    }

    // Process complete lines
    for (const line of lines) {
      const logEntry = this.parser.parseLine(line);
      if (logEntry) {
        this.emit('log', logEntry);
      }
    }
  }

  isRunning(): boolean {
    return this.isWatching;
  }

  getFilePath(): string {
    return this.filePath;
  }
}