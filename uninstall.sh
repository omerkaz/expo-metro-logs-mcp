#!/bin/bash

# Expo Debug MCP Server - Claude Code Uninstallation Script
# This script removes the Expo Debug MCP Server from Claude Code configuration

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

CLAUDE_CONFIG="$HOME/.claude.json"

print_status "Starting Expo Debug MCP Server uninstallation..."

# Check if Claude config exists
if [ ! -f "$CLAUDE_CONFIG" ]; then
    print_warning "Claude config file not found at: $CLAUDE_CONFIG"
    print_status "Nothing to uninstall."
    exit 0
fi

# Check if expo-debug server exists in config
if ! grep -q "expo-debug" "$CLAUDE_CONFIG"; then
    print_warning "Expo Debug MCP Server not found in Claude configuration"
    print_status "Nothing to uninstall."
    exit 0
fi

# Backup existing config
BACKUP_FILE="$CLAUDE_CONFIG.backup.$(date +%Y%m%d_%H%M%S)"
cp "$CLAUDE_CONFIG" "$BACKUP_FILE"
print_status "Backed up existing config to: $BACKUP_FILE"

# Remove the expo-debug server from configuration
print_status "Removing Expo Debug MCP Server from Claude Code configuration..."

# Use node to remove the expo-debug server
node -e "
const fs = require('fs');
const path = '$CLAUDE_CONFIG';

let config = {};
try {
    config = JSON.parse(fs.readFileSync(path, 'utf8'));
} catch (e) {
    console.log('Error reading config file');
    process.exit(1);
}

if (config.mcpServers && config.mcpServers['expo-debug']) {
    delete config.mcpServers['expo-debug'];
    console.log('Removed expo-debug server from configuration');
    
    // If no MCP servers left, remove the mcpServers object entirely
    if (Object.keys(config.mcpServers).length === 0) {
        delete config.mcpServers;
        console.log('Removed empty mcpServers object');
    }
    
    fs.writeFileSync(path, JSON.stringify(config, null, 2));
    console.log('Configuration updated successfully');
} else {
    console.log('expo-debug server not found in configuration');
    process.exit(1);
}
"

if [ $? -eq 0 ]; then
    print_success "Expo Debug MCP Server removed from Claude Code configuration"
else
    print_error "Failed to remove MCP server from configuration"
    print_status "Restoring backup..."
    cp "$BACKUP_FILE" "$CLAUDE_CONFIG"
    exit 1
fi

# Verify removal
if grep -q "expo-debug" "$CLAUDE_CONFIG" 2>/dev/null; then
    print_error "Verification failed: expo-debug still found in configuration"
    print_status "Restoring backup..."
    cp "$BACKUP_FILE" "$CLAUDE_CONFIG"
    exit 1
else
    print_success "Verification passed: expo-debug removed from configuration"
fi

# Final instructions
echo ""
print_success "🗑️ Uninstallation completed successfully!"
echo ""
print_status "Next steps:"
echo "  1. Restart Claude Code to apply the changes"
echo "  2. The expo-debug MCP server is no longer available in Claude Code"
echo ""
print_status "To reinstall, run: ./install.sh"
print_status "Backup file kept at: $BACKUP_FILE"
echo ""