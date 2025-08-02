// WebSocket connection and log viewer logic
let ws = null;
let isPaused = false;
let logs = [];
let allLogs = []; // Store all logs for filtering
let autoScroll = true;
let currentLevelFilter = 'all';
let currentSearchQuery = '';

// Performance settings
const MAX_LOGS_DISPLAYED = 1000;
const MAX_LOGS_STORED = 5000;

// DOM elements
const logsContainer = document.getElementById('logs-container');
const statusIndicator = document.getElementById('status-indicator');
const statusText = document.getElementById('status-text');
const retryInfo = document.getElementById('retry-info');
const levelFilter = document.getElementById('level-filter');
const searchInput = document.getElementById('search-input');
const clearBtn = document.getElementById('clear-btn');
const pauseBtn = document.getElementById('pause-btn');
const exportBtn = document.getElementById('export-btn');

// ANSI to HTML conversion
function parseANSI(text) {
    // First escape HTML to prevent XSS
    let result = text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    
    // Simple ANSI escape sequence parser
    const ansiRegex = /\u001b\[(\d+)(;\d+)*m/g;
    
    // Map ANSI codes to CSS classes
    const colorMap = {
        '30': 'ansi-black',
        '31': 'ansi-red',
        '32': 'ansi-green',
        '33': 'ansi-yellow',
        '34': 'ansi-blue',
        '35': 'ansi-magenta',
        '36': 'ansi-cyan',
        '37': 'ansi-white',
        '90': 'ansi-bright-black',
        '91': 'ansi-bright-red',
        '92': 'ansi-bright-green',
        '93': 'ansi-bright-yellow',
        '94': 'ansi-bright-blue',
        '95': 'ansi-bright-magenta',
        '96': 'ansi-bright-cyan',
        '97': 'ansi-bright-white',
    };

    // Replace ANSI codes with spans (after HTML escaping)
    result = result.replace(ansiRegex, (match, code) => {
        const colorClass = colorMap[code];
        return colorClass ? `<span class="${colorClass}">` : '</span>';
    });

    // Clean up any remaining ANSI codes
    result = result.replace(/\u001b\[[0-9;]*m/g, '');

    return result;
}

// Create log entry element
function createLogEntry(data) {
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    
    if (data.entry && data.entry.level) {
        entry.classList.add(`log-${data.entry.level}`);
    }
    
    // Use raw text if available, otherwise use message
    const text = data.raw || (data.entry && data.entry.message) || '';
    entry.innerHTML = parseANSI(text);
    
    return entry;
}

// Check if log matches current filters
function matchesFilters(data) {
    // Level filter
    if (currentLevelFilter !== 'all') {
        const logLevel = data.entry?.level || 'info';
        if (logLevel !== currentLevelFilter) {
            return false;
        }
    }
    
    // Search filter
    if (currentSearchQuery) {
        const text = data.raw || (data.entry && data.entry.message) || '';
        if (!text.toLowerCase().includes(currentSearchQuery.toLowerCase())) {
            return false;
        }
    }
    
    return true;
}

// Append log to container
function appendLog(data) {
    // Always store in allLogs for filtering
    allLogs.push(data);
    
    // Limit stored logs for memory management
    if (allLogs.length > MAX_LOGS_STORED) {
        allLogs = allLogs.slice(-MAX_LOGS_STORED);
    }
    
    if (isPaused) {
        logs.push(data);
        return;
    }
    
    // Only display if matches current filters
    if (matchesFilters(data)) {
        const entry = createLogEntry(data);
        logsContainer.appendChild(entry);
        
        // Limit displayed logs for performance
        const children = Array.from(logsContainer.children);
        if (children.length > MAX_LOGS_DISPLAYED) {
            const toRemove = children.length - MAX_LOGS_DISPLAYED;
            for (let i = 0; i < toRemove; i++) {
                logsContainer.removeChild(children[i]);
            }
        }
        
        // Auto-scroll if enabled
        if (autoScroll) {
            logsContainer.scrollTop = logsContainer.scrollHeight;
        }
    }
}

// Re-render logs with current filters
function applyFilters() {
    logsContainer.innerHTML = '';
    
    // Filter logs and only show the most recent MAX_LOGS_DISPLAYED
    const filteredLogs = allLogs.filter(matchesFilters);
    const logsToShow = filteredLogs.slice(-MAX_LOGS_DISPLAYED);
    
    logsToShow.forEach(data => {
        const entry = createLogEntry(data);
        logsContainer.appendChild(entry);
    });
    
    // Show info if we're limiting results
    if (filteredLogs.length > MAX_LOGS_DISPLAYED) {
        const infoDiv = document.createElement('div');
        infoDiv.className = 'log-entry';
        infoDiv.style.cssText = 'color: #888; font-style: italic; border-top: 1px solid #3e3e3e; padding-top: 10px; margin-top: 10px;';
        infoDiv.textContent = `... showing last ${MAX_LOGS_DISPLAYED} of ${filteredLogs.length} matching logs`;
        logsContainer.insertBefore(infoDiv, logsContainer.firstChild);
    }
    
    // Auto-scroll to bottom after filtering
    if (autoScroll) {
        logsContainer.scrollTop = logsContainer.scrollHeight;
    }
}

// Connection state
let reconnectAttempts = 0;
let maxReconnectAttempts = 10;
let reconnectInterval = 2000;

// Connect to WebSocket
function connect() {
    const wsUrl = `ws://${window.location.hostname}:${window.location.port}`;
    
    // Show connecting status
    statusIndicator.classList.remove('connected');
    statusText.textContent = 'Connecting...';
    retryInfo.style.display = 'none';
    
    ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
        console.log('Connected to Metro log server');
        statusIndicator.classList.add('connected');
        statusText.textContent = 'Connected';
        retryInfo.style.display = 'none';
        reconnectAttempts = 0; // Reset counter on successful connection
    };
    
    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            
            if (data.type === 'log') {
                appendLog(data);
            } else if (data.type === 'connected') {
                console.log(data.message);
            }
        } catch (error) {
            // Handle raw text messages
            appendLog({ raw: event.data });
        }
    };
    
    ws.onclose = (event) => {
        console.log('Disconnected from Metro log server');
        statusIndicator.classList.remove('connected');
        
        if (event.wasClean) {
            statusText.textContent = 'Disconnected';
            retryInfo.style.display = 'none';
        } else {
            // Connection lost unexpectedly
            handleReconnection();
        }
    };
    
    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        statusText.textContent = 'Connection Error';
        handleReconnection();
    };
}

// Handle reconnection with exponential backoff
function handleReconnection() {
    if (reconnectAttempts >= maxReconnectAttempts) {
        statusText.textContent = 'Connection Failed';
        retryInfo.textContent = 'Max retry attempts reached. Refresh to try again.';
        retryInfo.style.display = 'inline';
        return;
    }
    
    reconnectAttempts++;
    statusText.textContent = 'Reconnecting...';
    retryInfo.textContent = `Attempt ${reconnectAttempts}/${maxReconnectAttempts}`;
    retryInfo.style.display = 'inline';
    
    // Exponential backoff: 2s, 4s, 8s, 16s, max 30s
    const delay = Math.min(reconnectInterval * Math.pow(2, reconnectAttempts - 1), 30000);
    
    setTimeout(() => {
        if (ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
            connect();
        }
    }, delay);
}

// Filter handlers
levelFilter.addEventListener('change', () => {
    currentLevelFilter = levelFilter.value;
    applyFilters();
});

searchInput.addEventListener('input', () => {
    currentSearchQuery = searchInput.value;
    applyFilters();
});

// Button handlers
clearBtn.addEventListener('click', () => {
    logsContainer.innerHTML = '';
    logs = [];
    allLogs = [];
});

pauseBtn.addEventListener('click', () => {
    isPaused = !isPaused;
    pauseBtn.textContent = isPaused ? 'Resume' : 'Pause';
    
    if (!isPaused && logs.length > 0) {
        // Append buffered logs
        logs.forEach(log => appendLog(log));
        logs = [];
    }
});

exportBtn.addEventListener('click', () => {
    const visibleLogs = Array.from(logsContainer.children)
        .map(el => el.textContent)
        .join('\n');
    
    const blob = new Blob([visibleLogs], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `metro-logs-${new Date().toISOString()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
});

// Detect manual scrolling
logsContainer.addEventListener('scroll', () => {
    const isAtBottom = logsContainer.scrollHeight - logsContainer.clientHeight <= logsContainer.scrollTop + 1;
    autoScroll = isAtBottom;
});

// Start connection
connect();