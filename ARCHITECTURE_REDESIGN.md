# MCP Expo Server Architecture Redesign

## Problem Statement

Our current architecture spawns Metro bundler as a child process, which prevents developers from:
- Using Expo Go app to scan QR codes
- Accessing Metro's interactive terminal features (reload, dev menu)
- Running Metro on their preferred port or with custom options
- Having full control over the Metro process

## Research Findings

### VisionCraft Analysis
- **Recommended**: Custom Metro reporter plugin (most reliable but requires config)
- **Key Insight**: Metro provides structured events through reporter API
- **Challenge**: Requires developers to modify `metro.config.js`

### Zen MCP Analysis
- **Recommended**: Hybrid approach with progressive enhancement
- **Key Insight**: Start with zero-config methods, add advanced features optionally
- **Reality Check**: No documented Metro `/logs` endpoint or WebSocket protocol

### Industry Examples
- **Sentry**: Uses Metro plugins for error tracking (requires config)
- **Dynatrace**: Implements transformer + reporter (requires config)
- **Pattern**: All production tools require metro.config.js modifications

## Architecture Decision: Log File Tailing

After extensive research, we're implementing a **log file tailing approach** that:
- Preserves full developer control over Metro
- Works with existing Metro setups (zero config)
- Provides real-time log streaming to our web UI

## Phase 1: Log File Tailing Implementation

### Core Components

#### 1. LogFileWatcher Class
```typescript
// src/watchers/LogFileWatcher.ts
class LogFileWatcher extends EventEmitter {
  private filePosition: number = 0;
  private watcher: FSWatcher | null = null;
  
  constructor(
    private filePath: string,
    private parser: MetroLogParser
  ) {}
  
  async start(): Promise<void> {
    // Use chokidar for cross-platform file watching
    this.watcher = chokidar.watch(this.filePath, {
      persistent: true,
      usePolling: process.platform === 'win32', // Windows compatibility
    });
    
    // Handle file events
    this.watcher.on('add', () => this.handleFileCreated());
    this.watcher.on('change', () => this.readNewContent());
    this.watcher.on('unlink', () => this.handleFileDeleted());
  }
  
  private async readNewContent(): Promise<void> {
    // Read from last position
    // Parse lines
    // Emit structured log entries
  }
}
```

#### 2. MetroLogParser Class
```typescript
// src/parsers/MetroLogParser.ts
interface LogEntry {
  timestamp: Date;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  raw: string;
  metadata?: {
    isQrCode?: boolean;
    qrCodeData?: string;
    errorStack?: string;
  };
}

class MetroLogParser {
  private readonly ANSI_ESCAPE = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;
  private qrCodeBuffer: string[] = [];
  private inQrCode = false;
  
  parseLine(line: string): LogEntry | null {
    const cleanLine = this.stripAnsiCodes(line);
    
    // QR code detection
    if (this.isQrCodeStart(cleanLine)) {
      this.inQrCode = true;
      this.qrCodeBuffer = [cleanLine];
      return null; // Buffer until complete
    }
    
    if (this.inQrCode) {
      this.qrCodeBuffer.push(cleanLine);
      if (this.isQrCodeEnd(cleanLine)) {
        return this.parseQrCode();
      }
      return null;
    }
    
    // Standard log parsing
    return this.parseLogLine(cleanLine, line);
  }
  
  private stripAnsiCodes(text: string): string {
    return text.replace(this.ANSI_ESCAPE, '');
  }
}
```

#### 3. LogFileLocator Service
```typescript
// src/services/LogFileLocator.ts
class LogFileLocator {
  private readonly commonPaths = [
    path.join(os.homedir(), 'metro.log'),
    path.join(os.tmpdir(), 'metro.log'),
    './metro.log',
    './.expo/metro.log',
    // Windows-specific
    process.platform === 'win32' ? 
      path.join(process.env.TEMP || '', 'metro.log') : null
  ].filter(Boolean);
  
  async findLogFile(): Promise<string | null> {
    for (const filePath of this.commonPaths) {
      if (await this.fileExists(filePath)) {
        return filePath;
      }
    }
    return null;
  }
  
  async promptForLocation(): Promise<string> {
    // Show instructions for setting up log file
    // Return user-specified path
  }
}
```

### Implementation Steps

- [ ] **Remove Child Process Code**
   - [ ] Delete `src/process/MetroProcessManager.ts`
   - [ ] Remove all process spawning logic from `start_metro_logs`
   - [ ] Clean up unused imports and types

- [ ] **Add Dependencies**
   - [ ] Install chokidar: `npm install chokidar`
   - [ ] Install types: `npm install --save-dev @types/chokidar`
   - [ ] Update package.json:
   ```json
   {
     "dependencies": {
       "chokidar": "^3.5.3"
     }
   }
   ```

- [ ] **Create LogFileWatcher Class**
   - [ ] Create `src/watchers/LogFileWatcher.ts`
   - [ ] Implement file watching with chokidar
   - [ ] Handle file creation, modification, deletion events
   - [ ] Implement efficient reading from last position
   - [ ] Add error handling and recovery

- [ ] **Create MetroLogParser Class**
   - [ ] Create `src/parsers/MetroLogParser.ts`
   - [ ] Implement ANSI escape code stripping
   - [ ] Add error/warning detection patterns
   - [ ] Implement QR code detection state machine
   - [ ] Create LogEntry interface and types

- [ ] **Create LogFileLocator Service**
   - [ ] Create `src/services/LogFileLocator.ts`
   - [ ] Implement common path checking
   - [ ] Add platform-specific path logic
   - [ ] Create user prompt for custom paths
   - [ ] Add file existence validation

- [ ] **Update MCP Tools**
   - [ ] Modify `start_metro_logs` to use LogFileWatcher
   - [ ] Add Metro running check (port 8081)
   - [ ] Implement log file discovery logic
   - [ ] Update response messages with setup instructions
   - [ ] Update tool description in schema
   ```typescript
   async function start_metro_logs(args: StartMetroLogsArgs) {
     // Check if Metro is already running
     const metroRunning = await checkPort(8081);
     if (!metroRunning) {
       return {
         success: false,
         message: "Metro is not running. Please start it with:\nnpx expo start 2>&1 | tee ~/metro.log"
       };
     }
     
     // Find or prompt for log file
     const logPath = await logFileLocator.findLogFile() || 
                     await logFileLocator.promptForLocation();
     
     // Start watching
     const watcher = new LogFileWatcher(logPath, new MetroLogParser());
     await watcher.start();
     
     // Open web UI
     if (args.openBrowser !== false) {
       await open('http://localhost:8090');
     }
     
     return {
       success: true,
       message: "Watching Metro logs",
       webUrl: 'http://localhost:8090'
     };
   }
   ```

- [ ] **Update Web UI**
   - [ ] Ensure WebSocket still works with new log source
   - [ ] Add connection status indicator
   - [ ] Show log file path in UI
   - [ ] Add "Setup Instructions" help section

- [ ] **Add Setup Documentation**
   - [ ] Update README.md with new usage instructions
   - [ ] Add platform-specific setup guides
   - [ ] Create troubleshooting section
   - [ ] Update CLAUDE.md with new architecture

- [ ] **Testing**
   - [ ] Test on macOS with tee command
   - [ ] Test on Linux with script command
   - [ ] Test on Windows with PowerShell
   - [ ] Test file rotation handling
   - [ ] Test error recovery scenarios

- [ ] **Polish**
   - [ ] Add helpful error messages
   - [ ] Implement graceful shutdown
   - [ ] Add logging for debugging
   - [ ] Clean up old code and comments

### Developer Setup Instructions

#### Option 1: Using tee (Recommended - Cross-platform)
```bash
# Bash/Zsh (Mac/Linux)
npx expo start 2>&1 | tee ~/metro.log

# PowerShell (Windows)
npx expo start 2>&1 | Tee-Object -FilePath "$HOME\metro.log"

# Command Prompt (Windows) 
npx expo start 2>&1 > "%USERPROFILE%\metro.log" & type "%USERPROFILE%\metro.log"
```

#### Option 2: Using script (Mac/Linux only)
```bash
# Records terminal session with immediate flush
script -f ~/metro.log npx expo start
```

#### Option 3: Custom wrapper (Future)
```bash
# Phase 2 improvement
npx expo-mcp start
```

### Edge Cases Handled

1. **File Not Found**
   - Display setup instructions
   - Poll every 2 seconds for file creation
   - Provide copy-paste commands

2. **File Rotation**
   - Detect rename/delete events via chokidar
   - Gracefully close old handle
   - Open new file, reset position

3. **Partial Lines**
   - Buffer incomplete lines
   - Prepend to next read
   - Never lose log data

4. **Large Files**
   - Stream processing (never load entire file)
   - Read in 64KB chunks
   - Track file position for efficiency

5. **QR Code Detection**
   - Multi-line state machine
   - Pattern matching for box-drawing characters
   - Buffer until complete QR code detected

### Platform-Specific Considerations

#### Windows
- Use polling for file watching (chokidar option)
- Support both PowerShell and CMD
- Handle different line endings (CRLF)

#### macOS/Linux  
- Use native file system events
- Support both bash and zsh
- Handle ANSI escape codes

## Phase 2: Wrapper Command (Future)

Create `expo-mcp` CLI that:
- [ ] Design CLI interface and commands
- [ ] Implement TTY allocation for interactive Metro
- [ ] Capture output while preserving interactivity  
- [ ] Automatically configure logging paths
- [ ] Publish as separate npm package
- [ ] Add to Expo ecosystem

## Phase 3: Official Integration (Future)

Work with Expo/Metro teams to:
- [ ] Draft RFC for Metro logging API
- [ ] Implement proof of concept
- [ ] Submit PR to Metro repository
- [ ] Add official logging hooks
- [ ] Create external log consumption API
- [ ] Update documentation

## Benefits of This Approach

✅ **Zero Configuration**: Works with existing Metro setups  
✅ **Full Terminal Control**: All Metro features preserved  
✅ **Cross-Platform**: Windows, Mac, Linux support  
✅ **Graceful Degradation**: Clear instructions when setup needed  
✅ **Real-Time Updates**: Sub-second latency with file watching  
✅ **Minimal Dependencies**: Only adds chokidar  

## Migration Guide

For users of the current version:
1. Update to new version
2. Start Metro normally: `npx expo start 2>&1 | tee ~/metro.log`
3. Run `start_metro_logs` tool
4. Enjoy full Metro control with MCP logging

## Technical Decisions

1. **Why not WebSocket?** Undocumented protocol, risk of breaking changes
2. **Why not HTTP polling?** No official `/logs` endpoint found
3. **Why not reporter plugin?** Requires config changes, adds friction
4. **Why file tailing?** Zero config, reliable, cross-platform

## References

- [Metro Documentation](https://metrobundler.dev/)
- [Expo Metro Guide](https://docs.expo.dev/guides/customizing-metro/)
- [MCP Specification](https://modelcontextprotocol.io/)
- VisionCraft AI Analysis (2025-08-01)
- Zen MCP Consultation (2025-08-01)