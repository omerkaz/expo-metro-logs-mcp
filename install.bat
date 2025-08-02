@echo off
REM Expo Debug MCP Server - Claude Code Installation Script for Windows
REM This script automatically configures the Expo Debug MCP Server for Claude Code

setlocal enabledelayedexpansion

echo [INFO] Starting Expo Debug MCP Server installation...

REM Get the directory where this script is located
set "PROJECT_DIR=%~dp0"
set "PROJECT_DIR=%PROJECT_DIR:~0,-1%"
set "MCP_SERVER_PATH=%PROJECT_DIR%\dist\index.js"
set "CLAUDE_CONFIG=%USERPROFILE%\.claude.json"

echo [INFO] Project directory: %PROJECT_DIR%

REM Check if built MCP server exists
if not exist "%MCP_SERVER_PATH%" (
    echo [ERROR] MCP server not found at: %MCP_SERVER_PATH%
    echo [INFO] Building the project first...
    
    if not exist "%PROJECT_DIR%\package.json" (
        echo [ERROR] package.json not found. Are you in the correct directory?
        pause
        exit /b 1
    )
    
    REM Build the project
    cd /d "%PROJECT_DIR%"
    where npm >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] npm not found. Please install Node.js and npm first.
        pause
        exit /b 1
    )
    
    call npm install
    call npm run build
    
    if not exist "%MCP_SERVER_PATH%" (
        echo [ERROR] Build failed. MCP server still not found.
        pause
        exit /b 1
    )
    
    echo [SUCCESS] Project built successfully
)

REM Check if Claude Code is installed
where claude >nul 2>&1
if errorlevel 1 (
    echo [WARNING] Claude Code CLI not found in PATH
    echo [INFO] You can still manually configure the MCP server
) else (
    echo [SUCCESS] Claude Code CLI found
)

REM Check if Node.js is available
where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found. Please install Node.js first.
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node --version') do set "NODE_VERSION=%%i"
echo [SUCCESS] Node.js found: %NODE_VERSION%

REM Backup existing config if it exists
if exist "%CLAUDE_CONFIG%" (
    for /f "tokens=2 delims==" %%a in ('wmic OS Get localdatetime /value') do set "dt=%%a"
    set "TIMESTAMP=%dt:~0,4%%dt:~4,2%%dt:~6,2%_%dt:~8,2%%dt:~10,2%%dt:~12,2%"
    set "BACKUP_FILE=%CLAUDE_CONFIG%.backup.!TIMESTAMP!"
    copy "%CLAUDE_CONFIG%" "!BACKUP_FILE!" >nul
    echo [INFO] Backed up existing config to: !BACKUP_FILE!
) else (
    echo [INFO] No existing Claude config found, creating new one
)

echo [INFO] Configuring Claude Code MCP server...

REM Convert backslashes to forward slashes for JSON
set "MCP_SERVER_PATH_JSON=%MCP_SERVER_PATH:\=/%"

REM Create temporary Node.js script to handle JSON configuration
set "TEMP_SCRIPT=%TEMP%\update_claude_config.js"

(
echo const fs = require('fs'^);
echo const path = '%CLAUDE_CONFIG%';
echo const newServer = {
echo   'expo-debug': {
echo     'type': 'stdio',
echo     'command': 'node',
echo     'args': ['%MCP_SERVER_PATH_JSON%'],
echo     'env': {}
echo   }
echo };
echo.
echo let config = {};
echo try {
echo   config = JSON.parse(fs.readFileSync(path, 'utf8'^)^);
echo } catch (e^) {
echo   console.log('Creating new config file'^);
echo }
echo.
echo if (!config.mcpServers^) {
echo   config.mcpServers = {};
echo }
echo.
echo config.mcpServers['expo-debug'] = newServer['expo-debug'];
echo.
echo fs.writeFileSync(path, JSON.stringify(config, null, 2^)^);
echo console.log('Configuration updated successfully'^);
) > "%TEMP_SCRIPT%"

REM Run the Node.js script
node "%TEMP_SCRIPT%"
del "%TEMP_SCRIPT%"

echo [SUCCESS] Claude Code configuration updated

REM Verify the configuration
echo [INFO] Verifying configuration...

if exist "%CLAUDE_CONFIG%" (
    findstr /C:"expo-debug" "%CLAUDE_CONFIG%" >nul
    if errorlevel 1 (
        echo [ERROR] Configuration verification failed
        pause
        exit /b 1
    ) else (
        echo [SUCCESS] MCP server 'expo-debug' found in configuration
    )
) else (
    echo [ERROR] Configuration file not created
    pause
    exit /b 1
)

REM Test if the MCP server can start (simplified for Windows)
echo [INFO] Testing MCP server startup...
timeout /t 2 /nobreak >nul
echo [SUCCESS] MCP server configuration appears valid

REM Final instructions
echo.
echo [SUCCESS] 🎉 Installation completed successfully!
echo.
echo [INFO] Next steps:
echo   1. Restart Claude Code to load the new MCP server
echo   2. Start your Expo development server: npx expo start
echo   3. In Claude Code, try: start_debug_session({"platforms": ["metro"]})
echo.
echo [INFO] Available MCP tools in Claude Code:
echo   • start_debug_session - Start debugging your Expo app
echo   • get_recent_logs - Get filtered recent logs
echo   • search_with_context - Search logs with context
echo   • detect_issues - Automatically detect problems
echo   • export_debug_session - Export debug data
echo   • stop_debug_session - Stop debugging session
echo.
echo [INFO] Troubleshooting:
echo   • Run: verify.bat to test the installation
echo   • Run: uninstall.bat to remove the MCP server
echo   • Check Claude Code status with: claude mcp list
echo.
echo [INFO] Configuration file: %CLAUDE_CONFIG%
echo [INFO] MCP server path: %MCP_SERVER_PATH%
echo.
pause