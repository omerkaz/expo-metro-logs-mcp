import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

export class LogFileLocator {
  private readonly commonPaths: string[];

  constructor() {
    this.commonPaths = [
      path.join(os.homedir(), 'metro.log'),
      path.join(os.tmpdir(), 'metro.log'),
      './metro.log',
      './.expo/metro.log',
      // Windows-specific paths
      ...(process.platform === 'win32' ? [
        path.join(process.env.TEMP || '', 'metro.log'),
        path.join(process.env.USERPROFILE || '', 'metro.log')
      ] : [])
    ].filter(Boolean);
  }

  async findLogFile(): Promise<string | null> {
    for (const filePath of this.commonPaths) {
      if (await this.fileExists(filePath)) {
        return path.resolve(filePath);
      }
    }
    return null;
  }

  async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  getSetupInstructions(): string {
    const isWindows = process.platform === 'win32';
    
    return `
Metro is not currently outputting to a log file. Please run Metro with one of these commands:

${isWindows ? '### Windows PowerShell:' : '### macOS/Linux:'}
${isWindows 
  ? 'npx expo start 2>&1 | Tee-Object -FilePath "$HOME\\metro.log"' 
  : 'npx expo start 2>&1 | tee ~/metro.log'}

${isWindows ? '### Windows Command Prompt:' : '### Alternative (using script):'}
${isWindows
  ? 'npx expo start 2>&1 > "%USERPROFILE%\\metro.log" & type "%USERPROFILE%\\metro.log"'
  : 'script -f ~/metro.log npx expo start'}

Once Metro is running with logging, use the 'start_metro_logs' tool again.
`;
  }

  async promptForLocation(): Promise<string> {
    // In a real implementation, this would prompt the user
    // For now, return a default path with instructions
    console.error(this.getSetupInstructions());
    return path.join(os.homedir(), 'metro.log');
  }

  // Check if Metro is running on the default port
  async isMetroRunning(): Promise<boolean> {
    try {
      const response = await fetch('http://localhost:8081/status');
      return response.ok;
    } catch {
      return false;
    }
  }
}