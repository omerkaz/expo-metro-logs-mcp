import express from 'express';
import http from 'http';
import WebSocket, { WebSocketServer } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import { EventEmitter } from 'events';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class LogViewerServer extends EventEmitter {
  private app: express.Application;
  private server: http.Server;
  private wss: WebSocketServer;
  private port: number;
  private clients: Set<WebSocket> = new Set();

  constructor(port: number = 8090) {
    super();
    this.port = port;
    this.app = express();
    this.server = http.createServer(this.app);
    this.wss = new WebSocketServer({ server: this.server });

    this.setupRoutes();
    this.setupWebSocket();
  }

  private setupRoutes(): void {
    // Serve static files from public directory
    this.app.use(express.static(path.join(__dirname, 'public')));

    // Health check endpoint
    this.app.get('/health', (req, res) => {
      res.json({ status: 'ok', clients: this.clients.size });
    });
  }

  private setupWebSocket(): void {
    this.wss.on('connection', (ws: WebSocket) => {
      console.log('New WebSocket client connected');
      this.clients.add(ws);

      // Send welcome message
      ws.send(JSON.stringify({
        type: 'connected',
        message: 'Connected to Metro log viewer'
      }));

      // Handle client disconnect
      ws.on('close', () => {
        console.log('WebSocket client disconnected');
        this.clients.delete(ws);
      });

      // Handle errors
      ws.on('error', (error) => {
        console.error('WebSocket error:', error);
        this.clients.delete(ws);
      });

      // Keep connection alive
      const pingInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        } else {
          clearInterval(pingInterval);
        }
      }, 30000);
    });
  }

  broadcast(data: any): void {
    const message = typeof data === 'string' ? data : JSON.stringify(data);
    
    this.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  sendLog(logData: { raw: string; entry: any }): void {
    this.broadcast({
      type: 'log',
      raw: logData.raw,
      entry: logData.entry,
      timestamp: new Date().toISOString()
    });
  }

  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.server.listen(this.port, () => {
          console.log(`Log viewer server running at http://localhost:${this.port}`);
          this.emit('started', this.port);
          resolve();
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  stop(): void {
    this.clients.forEach(client => {
      client.close();
    });
    this.clients.clear();
    
    this.server.close(() => {
      console.log('Log viewer server stopped');
      this.emit('stopped');
    });
  }

  getUrl(): string {
    return `http://localhost:${this.port}`;
  }

  isListening(): boolean {
    return this.server.listening;
  }
}