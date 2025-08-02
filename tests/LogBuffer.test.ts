import { LogBuffer } from '../src/storage/LogBuffer.js';
import { LogEntry } from '../src/types.js';

describe('LogBuffer', () => {
  let buffer: LogBuffer;

  beforeEach(() => {
    buffer = new LogBuffer(5); // Small buffer for testing
  });

  describe('add', () => {
    it('should add logs to buffer', () => {
      const log: LogEntry = {
        id: '1',
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'Test log',
        source: 'metro'
      };

      buffer.add(log);
      const recent = buffer.getRecent(1);
      
      expect(recent).toHaveLength(1);
      expect(recent[0].message).toBe('Test log');
    });

    it('should handle circular buffer overflow', () => {
      // Add 7 logs to a buffer of size 5
      for (let i = 0; i < 7; i++) {
        buffer.add({
          id: `${i}`,
          timestamp: new Date().toISOString(),
          level: 'info',
          message: `Log ${i}`,
          source: 'metro'
        });
      }

      const recent = buffer.getRecent(10);
      expect(recent).toHaveLength(5); // Should only have 5 logs
      expect(recent[0].message).toBe('Log 6'); // Most recent
      expect(recent[4].message).toBe('Log 2'); // Oldest remaining
    });
  });

  describe('getRecent', () => {
    it('should return logs in reverse chronological order', () => {
      for (let i = 0; i < 3; i++) {
        buffer.add({
          id: `${i}`,
          timestamp: new Date(Date.now() + i * 1000).toISOString(),
          level: 'info',
          message: `Log ${i}`,
          source: 'metro'
        });
      }

      const recent = buffer.getRecent(3);
      expect(recent[0].message).toBe('Log 2'); // Most recent first
      expect(recent[1].message).toBe('Log 1');
      expect(recent[2].message).toBe('Log 0');
    });

    it('should respect limit parameter', () => {
      for (let i = 0; i < 5; i++) {
        buffer.add({
          id: `${i}`,
          timestamp: new Date().toISOString(),
          level: 'info',
          message: `Log ${i}`,
          source: 'metro'
        });
      }

      const recent = buffer.getRecent(2);
      expect(recent).toHaveLength(2);
    });
  });

  describe('clear', () => {
    it('should clear all logs from buffer', () => {
      buffer.add({
        id: '1',
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'Test log',
        source: 'metro'
      });

      buffer.clear();
      const recent = buffer.getRecent(10);
      
      expect(recent).toHaveLength(0);
    });
  });

  describe('getStats', () => {
    it('should return correct statistics', () => {
      buffer.add({
        id: '1',
        timestamp: new Date().toISOString(),
        level: 'error',
        message: 'Error log',
        source: 'metro'
      });

      buffer.add({
        id: '2',
        timestamp: new Date().toISOString(),
        level: 'warn',
        message: 'Warning log',
        source: 'metro'
      });

      buffer.add({
        id: '3',
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'Info log',
        source: 'metro'
      });

      const stats = buffer.getStats();
      
      expect(stats.total).toBe(3);
      expect(stats.byLevel.error).toBe(1);
      expect(stats.byLevel.warn).toBe(1);
      expect(stats.byLevel.info).toBe(1);
      expect(stats.byLevel.debug).toBe(0);
    });
  });

  describe('getLastBuildStatus', () => {
    it('should detect successful build', () => {
      buffer.add({
        id: '1',
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'Bundle ready in 500ms',
        source: 'metro'
      });

      expect(buffer.getLastBuildStatus()).toBe('success');
    });

    it('should detect failed build', () => {
      buffer.add({
        id: '1',
        timestamp: new Date().toISOString(),
        level: 'error',
        message: 'Build failed with errors',
        source: 'metro'
      });

      expect(buffer.getLastBuildStatus()).toBe('failed');
    });

    it('should detect building status', () => {
      buffer.add({
        id: '1',
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'Building JavaScript bundle',
        source: 'metro'
      });

      expect(buffer.getLastBuildStatus()).toBe('building');
    });

    it('should return idle when no relevant logs', () => {
      buffer.add({
        id: '1',
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'Random log message',
        source: 'metro'
      });

      expect(buffer.getLastBuildStatus()).toBe('idle');
    });
  });
});