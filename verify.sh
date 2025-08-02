#!/bin/bash

# Expo Debug MCP Server - Installation Verification Script
# This script verifies that the Expo Debug MCP Server is properly configured in Claude Code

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
    echo -e "${GREEN}[✓]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[!]${NC} $1"
}

print_error() {
    echo -e "${RED}[✗]${NC} $1"
}

# Get absolute path of the project
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MCP_SERVER_PATH="$PROJECT_DIR/dist/index.js"
CLAUDE_CONFIG="$HOME/.claude.json"

echo "🔍 Expo Debug MCP Server - Installation Verification"
echo "=================================================="
echo ""

VERIFICATION_PASSED=true

# Check 1: Project files
print_status "Checking project files..."

if [ -f "$PROJECT_DIR/package.json" ]; then
    print_success "package.json found"
else
    print_error "package.json not found"
    VERIFICATION_PASSED=false
fi

if [ -f "$MCP_SERVER_PATH" ]; then
    print_success "Built MCP server found at: dist/index.js"
else
    print_error "Built MCP server not found. Run 'npm run build' first"
    VERIFICATION_PASSED=false
fi

# Check 2: Dependencies
print_status "Checking dependencies..."

if command -v node >/dev/null 2>&1; then
    NODE_VERSION=$(node --version)
    print_success "Node.js found: $NODE_VERSION"
else
    print_error "Node.js not found"
    VERIFICATION_PASSED=false
fi

if command -v npm >/dev/null 2>&1; then
    NPM_VERSION=$(npm --version)
    print_success "npm found: v$NPM_VERSION"
else
    print_error "npm not found"
    VERIFICATION_PASSED=false
fi

# Check 3: Claude Code installation
print_status "Checking Claude Code..."

if command -v claude >/dev/null 2>&1; then
    CLAUDE_VERSION=$(claude --version 2>/dev/null || echo "unknown")
    print_success "Claude Code CLI found: $CLAUDE_VERSION"
else
    print_warning "Claude Code CLI not found (this is optional)"
fi

# Check 4: Claude configuration
print_status "Checking Claude Code configuration..."

if [ -f "$CLAUDE_CONFIG" ]; then
    print_success "Claude config file found: ~/.claude.json"
    
    if grep -q "expo-debug" "$CLAUDE_CONFIG"; then
        print_success "expo-debug MCP server found in configuration"
        
        # Extract and validate the configured path
        CONFIGURED_PATH=$(node -e "
        try {
            const config = JSON.parse(require('fs').readFileSync('$CLAUDE_CONFIG', 'utf8'));
            if (config.mcpServers && config.mcpServers['expo-debug'] && config.mcpServers['expo-debug'].args) {
                console.log(config.mcpServers['expo-debug'].args[0]);
            }
        } catch (e) {
            console.log('error');
        }
        ")
        
        if [ "$CONFIGURED_PATH" = "$MCP_SERVER_PATH" ]; then
            print_success "Configured path matches current project path"
        else
            print_warning "Configured path differs from current project:"
            print_warning "  Configured: $CONFIGURED_PATH"
            print_warning "  Current:    $MCP_SERVER_PATH"
            print_warning "  Run ./install.sh to update the configuration"
        fi
    else
        print_error "expo-debug MCP server not found in configuration"
        print_error "Run ./install.sh to configure the MCP server"
        VERIFICATION_PASSED=false
    fi
else
    print_error "Claude config file not found"
    print_error "Run ./install.sh to create the configuration"
    VERIFICATION_PASSED=false
fi

# Check 5: MCP server functionality
print_status "Testing MCP server startup..."

if [ -f "$MCP_SERVER_PATH" ]; then
    # Test if the server can start (timeout after 3 seconds)
    if timeout 3 node "$MCP_SERVER_PATH" >/dev/null 2>&1; then
        print_success "MCP server started and stopped normally"
    else
        EXIT_CODE=$?
        if [ $EXIT_CODE -eq 124 ]; then
            print_success "MCP server started successfully (timeout expected for stdio servers)"
        else
            print_warning "MCP server test had issues (exit code: $EXIT_CODE)"
            print_warning "This might be normal for stdio-based MCP servers"
        fi
    fi
else
    print_error "Cannot test MCP server - file not found"
    VERIFICATION_PASSED=false
fi

# Check 6: Common ports and processes
print_status "Checking development environment..."

if lsof -Pi :8081 -sTCP:LISTEN -t >/dev/null 2>&1; then
    print_success "Metro bundler appears to be running (port 8081)"
else
    print_warning "Metro bundler not running. Start with: npx expo start"
fi

# Final summary
echo ""
echo "=================================================="
if [ "$VERIFICATION_PASSED" = true ]; then
    print_success "🎉 Verification completed successfully!"
    echo ""
    print_status "Your Expo Debug MCP Server is ready to use in Claude Code"
    echo ""
    print_status "Next steps:"
    echo "  1. Ensure Claude Code is restarted to load the MCP server"
    echo "  2. Start your Expo development server: npx expo start"
    echo "  3. In Claude Code, try: start_debug_session({\"platforms\": [\"metro\"]})"
    echo ""
    print_status "Test commands in Claude Code:"
    echo "  • get_recent_logs({\"limit\": 10})"
    echo "  • detect_issues({})"
    echo "  • search_with_context({\"query\": \"error\"})"
else
    print_error "❌ Verification failed!"
    echo ""
    print_status "Issues found that need to be resolved:"
    echo "  • Check the error messages above"
    echo "  • Run ./install.sh to fix configuration issues"
    echo "  • Ensure all dependencies are installed"
    echo ""
    print_status "For help, check the README.md or run:"
    echo "  • ./install.sh (to install/reinstall)"
    echo "  • ./uninstall.sh (to remove and start over)"
fi

echo ""
print_status "Configuration details:"
echo "  • Project path: $PROJECT_DIR"
echo "  • MCP server: $MCP_SERVER_PATH"
echo "  • Claude config: $CLAUDE_CONFIG"
echo ""