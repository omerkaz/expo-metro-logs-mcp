#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { LogBuffer } from './storage/LogBuffer.js';
import { LogViewerServer } from './web/server.js';
import { LogFileWatcher } from './watchers/LogFileWatcher.js';
import { MetroLogParser } from './parsers/MetroLogParser.js';
import { LogFileLocator } from './services/LogFileLocator.js';
import open from 'open';

interface ExpoDebugTool {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
}

const tools: ExpoDebugTool[] = [
  {
    name: 'start_metro_logs',
    description: 'Start watching Metro bundler logs from a log file. Metro must be running separately with output piped to a file.',
    inputSchema: {
      type: 'object',
      properties: {
        logFilePath: { type: 'string', description: 'Path to Metro log file (optional, will auto-detect common locations)' },
        openBrowser: {
          type: 'boolean',
          description: 'Automatically open the log viewer in browser (default: true)'
        }
      }
    }
  },
  {
    name: 'get_logs',
    description: 'Get recent Metro logs with optional filtering and search',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Number of logs to retrieve (default: 50)' },
        level: {
          type: 'string',
          enum: ['all', 'error', 'warn', 'info', 'debug'],
          description: 'Filter by log level'
        },
        query: { type: 'string', description: 'Search logs containing this text' },
        rawLogs: { type: 'boolean', description: 'Show raw unfiltered logs exactly as they appear' }
      }
    }
  },
  {
    name: 'get_help',
    description: 'Get comprehensive usage guide for the MCP Expo Debug Server',
    inputSchema: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          enum: ['setup', 'tools', 'troubleshooting', 'examples', 'all'],
          description: 'Specific help topic (default: all)'
        }
      }
    }
  },
];

class MetroLogsServer {
  private server: Server;
  private logBuffer: LogBuffer;
  private logFileWatcher: LogFileWatcher | null = null;
  private webServer: LogViewerServer;
  private logFileLocator: LogFileLocator;

  constructor() {
    this.server = new Server(
      {
        name: 'expo-debug',
        version: '0.2.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.logBuffer = new LogBuffer(1000);
    this.webServer = new LogViewerServer(8090);
    this.logFileLocator = new LogFileLocator();

    this.setupHandlers();
  }

  private setupHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: tools.map(tool => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      })),
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        switch (name) {
          case 'start_metro_logs':
            return await this.startMetroLogs(args);
          case 'get_logs':
            return await this.getLogs(args);
          case 'get_help':
            return await this.getHelp(args);
          default:
            throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
        }
      } catch (error) {
        if (error instanceof McpError) throw error;
        throw new McpError(ErrorCode.InternalError, `Tool execution failed: ${error}`);
      }
    });
  }

  private async startMetroLogs(args: any) {
    const { 
      logFilePath,
      openBrowser = true
    } = args;

    try {
      // Check if Metro is running
      const metroRunning = await this.logFileLocator.isMetroRunning();
      
      // Find log file
      let filePath = logFilePath;
      if (!filePath) {
        filePath = await this.logFileLocator.findLogFile();
        if (!filePath) {
          return {
            content: [
              {
                type: 'text',
                text: `❌ Metro log file not found!

${metroRunning ? '✅ Metro is running on port 8081' : '⚠️  Metro is not running on port 8081'}

${this.logFileLocator.getSetupInstructions()}`,
              },
            ],
          };
        }
      }

      // Stop existing watcher if running
      if (this.logFileWatcher) {
        await this.logFileWatcher.stop();
        this.logFileWatcher = null;
      }

      // Clear buffer for fresh start
      this.logBuffer.clear();

      // Start web server first
      if (!this.webServer.isListening()) {
        await this.webServer.start();
      }

      // Create and start file watcher
      const parser = new MetroLogParser();
      this.logFileWatcher = new LogFileWatcher(filePath, parser);
      
      // Connect watcher to buffer and web server
      this.logFileWatcher.on('log', (logEntry) => {
        this.logBuffer.add(logEntry);
        this.webServer.sendLog({
          raw: logEntry.message,
          entry: logEntry
        });
      });

      this.logFileWatcher.on('error', (error) => {
        console.error('Log file watcher error:', error);
      });

      await this.logFileWatcher.start();

      const logViewerUrl = this.webServer.getUrl();

      // Open browser if requested
      if (openBrowser) {
        await open(logViewerUrl);
      }

      return {
        content: [
          {
            type: 'text',
            text: `✅ Started watching Metro logs!

📁 Watching: ${filePath}
🌐 View logs at: ${logViewerUrl}
${metroRunning ? '✅ Metro is running' : '⚠️  Metro not detected - make sure it\'s running'}

The log viewer ${openBrowser ? 'should open automatically' : 'is available'} in your browser.

Tip: Use get_logs to retrieve logs programmatically.`,
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `❌ Failed to start log watching: ${error instanceof Error ? error.message : String(error)}

Please check:
- Log file path is correct
- You have necessary permissions
- Metro is outputting to the log file`,
          },
        ],
      };
    }
  }

  private async getLogs(args: any) {
    const { 
      limit = 50, 
      level = 'all',
      rawLogs = false,
      query
    } = args;

    let logs = this.logBuffer.getRecent(limit);

    // Apply filters
    if (level !== 'all') {
      logs = logs.filter(log => log.level === level);
    }

    // Search filter
    if (query) {
      logs = logs.filter(log => 
        log.message.toLowerCase().includes(query.toLowerCase())
      );
    }

    const stats = this.logBuffer.getStats();
    
    // Simple summary counts
    const errors = logs.filter(log => log.level === 'error').length;
    const warnings = logs.filter(log => log.level === 'warn').length;

    let output = `# Recent Logs (${logs.length} entries)${rawLogs ? ' - RAW MODE' : ''}\n\n`;
    
    // Add summary (skip in raw mode for cleaner output)
    if (!rawLogs) {
      output += `## Summary\n`;
      output += `- Total logs in buffer: ${stats.total}\n`;
      output += `- Errors: ${errors}, Warnings: ${warnings}\n`;
      output += `- Build status: ${this.logBuffer.getLastBuildStatus()}\n\n`;
    }

    // Add logs
    output += `## Logs\n`;
    logs.forEach(log => {
      if (rawLogs && log.cleanMessage) {
        // Raw mode: show logs exactly as they appeared in terminal
        output += `${log.cleanMessage}\n`;
      } else {
        // Formatted mode: show structured logs with metadata
        const timestamp = new Date(log.timestamp).toLocaleTimeString();
        const levelIcon = this.getLevelIcon(log.level);
        
        output += `${levelIcon} [${timestamp}] ${log.message}\n`;
        
        if (!rawLogs) {
          output += '\n';
        }
      }
    });

    return {
      content: [
        {
          type: 'text',
          text: output,
        },
      ],
    };
  }






  private cleanup() {
    if (this.logFileWatcher) {
      this.logFileWatcher.stop();
    }
    this.webServer.stop();
  }

  private async getHelp(args: any) {
    const { topic = 'all' } = args;
    let content = '';

    if (topic === 'all' || topic === 'setup') {
      content += `# 🚀 MCP Expo Debug Server - Setup Guide

## Quick Start

### Step 1: Start Metro with Logging
**macOS/Linux:**
\`\`\`bash
npx expo start 2>&1 | tee ~/metro.log
\`\`\`

**Windows PowerShell:**
\`\`\`powershell
npx expo start 2>&1 | Tee-Object -FilePath "$HOME\\metro.log"
\`\`\`

### Step 2: Start MCP Log Watching
\`\`\`
start_metro_logs()
\`\`\`

`;
    }

    if (topic === 'all' || topic === 'tools') {
      content += `## 🛠️ Available Tools

### start_metro_logs
\`\`\`
start_metro_logs()                                    // Auto-detect log file
start_metro_logs({"logFilePath": "/custom/path.log"}) // Custom log file
\`\`\`

### get_logs
\`\`\`
get_logs({"limit": 10})                              // Get last 10 logs
get_logs({"level": "error", "limit": 20})            // Get last 20 errors
get_logs({"query": "TypeError", "limit": 20})        // Search for specific text
\`\`\`

### get_help
\`\`\`
get_help()                                           // Full guide
get_help({"topic": "setup"})                         // Setup only
\`\`\`

`;
    }

    if (topic === 'all' || topic === 'troubleshooting') {
      content += `## 🔧 Troubleshooting

**Metro Log File Not Found:**
1. Check if Metro is running: http://localhost:8081
2. Verify log file exists: \`ls -la ~/metro.log\`
3. Use explicit path: \`start_metro_logs({"logFilePath": "/full/path"})\`

**Web Viewer Issues:**
1. Check port: \`lsof -i :8090\`
2. Try manual access: http://localhost:8090
3. Restart MCP server

`;
    }

    if (topic === 'all' || topic === 'examples') {
      content += `## 📋 Examples

**Basic Session:**
\`\`\`
start_metro_logs()
get_logs({"level": "error", "limit": 10})
\`\`\`

**Build Debugging:**
\`\`\`
get_logs({"query": "failed", "level": "error"})
get_logs({"query": "Unable to resolve"})
\`\`\`

`;
    }

    content += `## ✅ Key Features
- Zero Configuration - Works with existing Metro
- Developer Control - Keep full Metro interactivity  
- Real-Time Updates - File watching with sub-second latency
- Cross-Platform - Windows, macOS, Linux support
- Web Interface - http://localhost:8090 for live viewing`;

    return {
      content: [{ type: 'text', text: content }],
    };
  }

  private getLevelIcon(level: string): string {
    const icons = {
      error: '🔴',
      warn: '🟡', 
      info: '🔵',
      debug: '⚪'
    };
    return icons[level as keyof typeof icons] || '⚪';
  }

  async start() {
    const transport = new StdioServerTransport();
    
    // Handle cleanup on exit
    process.on('SIGINT', () => this.cleanup());
    process.on('SIGTERM', () => this.cleanup());
    process.on('exit', () => this.cleanup());
    
    await this.server.connect(transport);
    console.error('Expo Debug MCP Server running on stdio');
  }
}

const server = new MetroLogsServer();
server.start().catch(console.error);