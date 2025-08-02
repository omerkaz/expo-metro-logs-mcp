# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an MCP (Model Context Protocol) server that watches Metro bundler log files and provides real-time viewing through a web interface. It solves the "no terminal in MCP" limitation by allowing developers to maintain full control of Metro while still capturing logs for AI analysis.

## Common Development Commands

```bash
# Install dependencies
npm install

# Build TypeScript to JavaScript
npm run build

# Start the MCP server
npm start

# Development mode with TypeScript execution
npm run dev

# Install/configure for Claude Code
npm run install-claude    # or ./install.sh (macOS/Linux)
install.bat              # Windows

# Verify installation
npm run verify-claude    # or ./verify.sh

# Uninstall from Claude Code
npm run uninstall-claude # or ./uninstall.sh
```

## Architecture

The codebase follows a file-watching architecture that preserves developer control:

### Core Components

1. **Main Server** (`src/index.ts`): MCP server with two tools:
   - `start_metro_logs`: Watches log files and opens web viewer at http://localhost:8090
   - `get_logs`: Retrieve logs for AI analysis

2. **File Watcher** (`src/watchers/LogFileWatcher.ts`):
   - Monitors log files using chokidar
   - Reads only new content (incremental)
   - Handles file rotation gracefully

3. **Log Parser** (`src/parsers/MetroLogParser.ts`):
   - Strips ANSI escape codes
   - Detects errors, warnings, QR codes
   - Maintains parsing state for multi-line patterns

4. **Log Locator** (`src/services/LogFileLocator.ts`):
   - Auto-detects common log file locations
   - Provides setup instructions
   - Checks if Metro is running

5. **Web Server** (`src/web/server.ts`):
   - Express server on port 8090
   - WebSocket for real-time streaming
   - Serves minimal HTML/JS viewer

6. **Storage** (`src/storage/LogBuffer.ts`):
   - Circular buffer for log storage (1000 entries)
   - Shared between web UI and MCP tools

### Data Flow

```
Metro outputs to terminal → Developer pipes to file → LogFileWatcher monitors
                                                   ↓
                                          MetroLogParser processes
                                                   ↓
                                          LogBuffer + WebSocket
                                                   ↓
                                          Browser shows logs
```

### Key Design Decisions

- **File watching** - Developers keep full Metro control
- **Zero config** - Works with existing Metro setups
- **Cross-platform** - Different piping methods for each OS
- **Efficient reading** - Only reads new content, handles large files

## Available MCP Tools

The server exposes two focused tools:

1. `start_metro_logs`: Spawn Metro and start web viewer:
   - `projectPath`: Expo project directory (optional, defaults to cwd)
   - `logLevel`: Minimum log level (debug/info/warn/error)
   - `openBrowser`: Auto-open browser (default: true)

2. `get_logs`: Retrieve logs for AI analysis:
   - `limit`: Number of logs to return (default: 50)
   - `level`: Filter by log level (all/error/warn/info/debug)
   - `query`: Search logs containing text
   - `rawLogs`: Show raw terminal format

## Development Guidelines

- All source files use ES modules (`type: "module"` in package.json)
- TypeScript strict mode enabled with ES2022 target
- No test framework configured (test script shows error)
- Build output goes to `dist/` directory
- Installation scripts automatically handle Claude Code configuration

## Usage Example

```bash
# Step 1: Developer starts Metro with logging
npx expo start 2>&1 | tee ~/metro.log

# Step 2: In Claude Desktop
> start_metro_logs

# Response:
✅ Started watching Metro logs!
📁 Watching: /Users/username/metro.log
🌐 View logs at: http://localhost:8090

# Browser opens showing real-time Metro output
```

## Architecture Benefits

- **Developer control**: Full Metro terminal access preserved
- **Zero configuration**: No Metro config changes needed
- **Cross-platform**: Works on Windows, macOS, and Linux
- **Real-time updates**: Sub-second latency with file watching
- **Graceful degradation**: Clear instructions when setup needed