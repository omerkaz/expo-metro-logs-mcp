# Expo Debug MCP Server

A Model Context Protocol (MCP) server that provides real-time log viewing for Expo/React Native applications. This server watches Metro bundler output from log files and presents it through a web interface, solving the "no terminal in MCP" limitation.

## Features

### 🎯 **Zero-Config Log Watching**
- **File-Based Approach**: Watches Metro output from log files (no process spawning)
- **Preserves Terminal Control**: Developers keep full Metro interactivity (reload, dev menu, QR codes)
- **Real-Time Updates**: Sub-second latency with efficient file watching
- **Cross-Platform**: Works on Windows, macOS, and Linux

### 🧠 **Intelligent Log Parsing**
- **ANSI Code Handling**: Strips terminal color codes for clean display
- **QR Code Detection**: Identifies and extracts Expo URLs from QR codes
- **Error/Warning Detection**: Automatically categorizes log levels
- **Build Progress Tracking**: Monitors bundling progress percentages

### 🔍 **Web-Based Log Viewer**
- **Real-Time Streaming**: WebSocket connection for instant updates
- **Search and Filter**: Find specific logs quickly
- **Level Filtering**: Show only errors, warnings, or all logs
- **Export Options**: Save logs for sharing or analysis

### 📊 **MCP Integration**
- **AI-Friendly Format**: Structured log data for Claude's analysis
- **Contextual Information**: Preserves source, timestamps, and metadata
- **Error Summaries**: Quick overview of issues for debugging help

## Installation

```bash
npm install
npm run build
```

## Claude Code Integration

### 🚀 Automatic Installation (Recommended)

The easiest way to install the Expo Debug MCP Server:

```bash
# Clone or download this project first, then:
npm install
npm run build
./install.sh        # macOS/Linux
# or
install.bat         # Windows
```

The installation script will:
- ✅ Build the project automatically
- ✅ Configure Claude Code's `~/.claude.json` file  
- ✅ Backup your existing configuration
- ✅ Verify the installation works
- ✅ Provide clear next steps

### 📋 Manual Installation (Alternative)

If you prefer manual setup:

1. **Build the project**:
   ```bash
   npm install
   npm run build
   ```

2. **Configure Claude Code** by editing `~/.claude.json`:
   ```json
   {
     "mcpServers": {
       "expo-debug": {
         "type": "stdio",
         "command": "node",
         "args": ["/absolute/path/to/mcp-expo-server/dist/index.js"],
         "env": {}
       }
     }
   }
   ```

3. **Get your absolute path**:
   ```bash
   pwd  # Copy the full path and update the config above
   ```

4. **Restart Claude Code** to load the new MCP server.

### ✅ Verification & Management

Test your installation:

```bash
npm run verify-claude  # or ./verify.sh
```

Remove the MCP server:

```bash
npm run uninstall-claude  # or ./uninstall.sh
```

### Quick Start with Claude Code

1. **Start your Expo app with logging**:
   
   **macOS/Linux:**
   ```bash
   cd /path/to/your/expo/project
   npx expo start 2>&1 | tee ~/metro.log
   ```
   
   **Windows PowerShell:**
   ```powershell
   cd C:\path\to\your\expo\project
   npx expo start 2>&1 | Tee-Object -FilePath "$HOME\metro.log"
   ```

2. **In Claude Code**, start watching logs:
   ```
   start_metro_logs()
   ```

3. **Get recent logs**:
   ```
   get_logs({"limit": 50, "level": "error"})
   ```

### Verification

To verify the MCP server is working:

1. **Check Claude Code status bar** - should show "expo-debug" as connected
2. **Test the tools** in Claude Code:
   ```
   start_metro_logs()
   ```
3. **You should see** either:
   - Success message with log viewer URL
   - Instructions on how to pipe Metro output to a log file

### Troubleshooting

- **"Metro log file not found"**: Follow the setup instructions to pipe Metro output
- **"Permission denied"**: Check file permissions on the log file
- **Web viewer not opening**: Visit http://localhost:8090 manually

## Usage

### Setup Process

1. **Start Metro with logging** (in your Expo project):
   ```bash
   # Choose one of these methods:
   
   # Option 1: Using tee (recommended)
   npx expo start 2>&1 | tee ~/metro.log
   
   # Option 2: Using script (macOS/Linux)
   script -f ~/metro.log npx expo start
   
   # Option 3: Windows PowerShell
   npx expo start 2>&1 | Tee-Object -FilePath "$HOME\metro.log"
   ```

2. **Use MCP tools** in Claude Code to watch the logs

### Available Tools

#### 1. `start_metro_logs`
Start watching Metro bundler logs from a file:

```json
{
  "logFilePath": "/path/to/metro.log",  // Optional, auto-detects common locations
  "openBrowser": true                    // Opens web viewer automatically
}
```

#### 2. `get_logs`
Get recent Metro logs with optional filtering:

```json
{
  "limit": 50,                     // Number of logs to retrieve
  "level": "error",                // Filter by: all, error, warn, info, debug
  "query": "TypeError",            // Search for specific text
  "rawLogs": true                  // Show raw terminal output
}
```

Response includes:
- Recent log entries
- Summary statistics (errors, warnings, etc.)
- Build status information

## How It Works

### Log Collection Flow

```
Metro Bundler Output
       ↓
Piped to Log File (tee/script)
       ↓
LogFileWatcher (real-time monitoring)
       ↓
MetroLogParser (ANSI stripping, categorization)
       ↓
LogBuffer + WebSocket
       ↓
Web UI (http://localhost:8090)
```

### Key Components

1. **File Watching**: Uses chokidar to monitor log files for changes
2. **Incremental Reading**: Only reads new content, handles file rotation
3. **Smart Parsing**: Detects errors, warnings, QR codes, and progress
4. **Web Interface**: Real-time display with search and filtering

## Architecture

```
src/
├── watchers/           # File monitoring
│   └── LogFileWatcher.ts    # Efficient file watching with chokidar
├── parsers/            # Log parsing
│   └── MetroLogParser.ts    # ANSI stripping, QR detection, categorization
├── services/           # Core services
│   └── LogFileLocator.ts    # Find/validate log files
├── storage/
│   └── LogBuffer.ts         # Circular buffer for log storage
├── web/                # Web interface
│   ├── server.ts           # Express + WebSocket server
│   └── public/             # Static web assets
├── types.ts            # TypeScript definitions
└── index.ts           # Main MCP server
```

## Configuration

The server uses sensible defaults:

- **Buffer Size**: 1000 logs (circular buffer)
- **Web Port**: 8090 for log viewer
- **File Watch**: Polls every 100ms on Windows, uses native events on Mac/Linux
- **Auto-Detection**: Checks common log file locations

## Example Session

```bash
# Step 1: In your Expo project, start Metro with logging
npx expo start 2>&1 | tee ~/metro.log

# Step 2: In Claude Code
# Start watching logs
start_metro_logs()
# -> Opens web viewer at http://localhost:8090

# Get recent errors
get_logs({"limit": 20, "level": "error"})

# Search for specific issues
get_logs({"query": "TypeError", "limit": 50})
```

## Troubleshooting

### Log File Not Found
- Make sure Metro is outputting to a log file using one of the methods above
- Check the file exists: `ls -la ~/metro.log`
- Verify permissions: `chmod 644 ~/metro.log`

### Web Viewer Issues
- Check if port 8090 is available: `lsof -i :8090`
- Try accessing directly: http://localhost:8090
- Check browser console for WebSocket errors

### File Watching Issues
- On Windows, file watching uses polling (100ms intervals)
- Large log files may cause delays - consider rotating logs
- If logs stop updating, restart the MCP server

## License

MIT