#!/bin/bash

# Expo Debug MCP Server - Claude Code Installation Script
# This script automatically configures the Expo Debug MCP Server for Claude Code

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Get absolute path of the project
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MCP_SERVER_PATH="$PROJECT_DIR/dist/index.js"
CLAUDE_CONFIG="$HOME/.claude.json"

print_status "Starting Expo Debug MCP Server installation..."
print_status "Project directory: $PROJECT_DIR"

# Check if built MCP server exists
if [ ! -f "$MCP_SERVER_PATH" ]; then
    print_error "MCP server not found at: $MCP_SERVER_PATH"
    print_status "Building the project first..."
    
    if [ ! -f "$PROJECT_DIR/package.json" ]; then
        print_error "package.json not found. Are you in the correct directory?"
        exit 1
    fi
    
    # Build the project
    cd "$PROJECT_DIR"
    if command -v npm >/dev/null 2>&1; then
        npm install
        npm run build
    else
        print_error "npm not found. Please install Node.js and npm first."
        exit 1
    fi
    
    if [ ! -f "$MCP_SERVER_PATH" ]; then
        print_error "Build failed. MCP server still not found."
        exit 1
    fi
    
    print_success "Project built successfully"
fi

# Check if Claude Code is installed
if ! command -v claude >/dev/null 2>&1; then
    print_warning "Claude Code CLI not found in PATH"
    print_status "You can still manually configure the MCP server"
else
    print_success "Claude Code CLI found"
fi

# Check if Node.js is available
if ! command -v node >/dev/null 2>&1; then
    print_error "Node.js not found. Please install Node.js first."
    exit 1
fi

print_success "Node.js found: $(node --version)"

# Backup existing config if it exists
if [ -f "$CLAUDE_CONFIG" ]; then
    BACKUP_FILE="$CLAUDE_CONFIG.backup.$(date +%Y%m%d_%H%M%S)"
    cp "$CLAUDE_CONFIG" "$BACKUP_FILE"
    print_status "Backed up existing config to: $BACKUP_FILE"
else
    print_status "No existing Claude config found, creating new one"
fi

# Create or update Claude config
print_status "Configuring Claude Code MCP server..."

# Create the MCP server configuration
MCP_CONFIG='{
  "mcpServers": {
    "expo-debug": {
      "type": "stdio",
      "command": "node",
      "args": ["'"$MCP_SERVER_PATH"'"],
      "env": {}
    }
  }
}'

# If config file exists, merge with existing servers
if [ -f "$CLAUDE_CONFIG" ]; then
    # Use node to merge JSON configs
    node -e "
    const fs = require('fs');
    const path = '$CLAUDE_CONFIG';
    const newServer = {
      'expo-debug': {
        'type': 'stdio',
        'command': 'node',
        'args': ['$MCP_SERVER_PATH'],
        'env': {}
      }
    };
    
    let config = {};
    try {
      config = JSON.parse(fs.readFileSync(path, 'utf8'));
    } catch (e) {
      console.log('Creating new config file');
    }
    
    if (!config.mcpServers) {
      config.mcpServers = {};
    }
    
    config.mcpServers['expo-debug'] = newServer['expo-debug'];
    
    fs.writeFileSync(path, JSON.stringify(config, null, 2));
    console.log('Configuration updated successfully');
    "
else
    # Create new config file
    echo "$MCP_CONFIG" > "$CLAUDE_CONFIG"
fi

print_success "Claude Code configuration updated"

# Verify the configuration
print_status "Verifying configuration..."

if [ -f "$CLAUDE_CONFIG" ]; then
    if grep -q "expo-debug" "$CLAUDE_CONFIG"; then
        print_success "MCP server 'expo-debug' found in configuration"
    else
        print_error "Configuration verification failed"
        exit 1
    fi
else
    print_error "Configuration file not created"
    exit 1
fi

# Test if the MCP server can start
print_status "Testing MCP server startup..."
timeout 5 node "$MCP_SERVER_PATH" >/dev/null 2>&1 || {
    if [ $? -eq 124 ]; then
        print_success "MCP server started successfully (timeout expected)"
    else
        print_warning "MCP server test failed, but this might be normal for stdio servers"
    fi
}

# Final instructions
echo ""
print_success "🎉 Installation completed successfully!"
echo ""
print_status "Next steps:"
echo "  1. Restart Claude Code to load the new MCP server"
echo "  2. Start your Expo development server: npx expo start"
echo "  3. In Claude Code, try: start_debug_session({\"platforms\": [\"metro\"]})"
echo ""
print_status "Available MCP tools in Claude Code:"
echo "  • start_debug_session - Start debugging your Expo app"
echo "  • get_recent_logs - Get filtered recent logs"
echo "  • search_with_context - Search logs with context"
echo "  • detect_issues - Automatically detect problems"
echo "  • export_debug_session - Export debug data"
echo "  • stop_debug_session - Stop debugging session"
echo ""
print_status "Troubleshooting:"
echo "  • Run: ./verify.sh to test the installation"
echo "  • Run: ./uninstall.sh to remove the MCP server"
echo "  • Check Claude Code status with: claude mcp list"
echo ""
print_status "Configuration file: $CLAUDE_CONFIG"
print_status "MCP server path: $MCP_SERVER_PATH"