import { MetroLogParser } from '../src/parsers/MetroLogParser.js';

describe('MetroLogParser', () => {
  let parser: MetroLogParser;

  beforeEach(() => {
    parser = new MetroLogParser();
  });

  describe('stripAnsiCodes', () => {
    it('should remove ANSI escape codes from text', () => {
      // Test with color codes
      const input = '\x1b[31mError message\x1b[0m';
      const result = parser.parseLine(input);
      
      expect(result?.message).toBe('Error message');
      expect(result?.cleanMessage).toBe('Error message');
    });

    it('should handle multiple ANSI codes', () => {
      const input = '\x1b[1m\x1b[33mWarning:\x1b[0m Something happened';
      const result = parser.parseLine(input);
      
      expect(result?.message).toBe('Warning: Something happened');
    });
  });

  describe('log level detection', () => {
    it('should detect error level', () => {
      const result = parser.parseLine('ERROR: Something went wrong');
      expect(result?.level).toBe('error');
    });

    it('should detect warning level', () => {
      const result = parser.parseLine('WARN: Deprecated function used');
      expect(result?.level).toBe('warn');
    });

    it('should detect info level by default', () => {
      const result = parser.parseLine('Bundle ready in 200ms');
      expect(result?.level).toBe('info');
    });

    it('should detect debug level', () => {
      const result = parser.parseLine('DEBUG: Processing file...');
      expect(result?.level).toBe('debug');
    });
  });

  describe('build progress detection', () => {
    it('should parse build progress from Metro output', () => {
      const input = 'Bundling: 75.5% (450/600)';
      const result = parser.parseLine(input);
      
      expect(result?.metadata?.buildProgress).toBe(75.5);
    });

    it('should handle progress without decimals', () => {
      const input = 'Progress: 50% (100/200)';
      const result = parser.parseLine(input);
      
      expect(result?.metadata?.buildProgress).toBe(50);
    });
  });

  describe('error stack detection', () => {
    it('should detect error with stack trace', () => {
      const errorLine = 'TypeError: Cannot read property of undefined';
      const stackLine = '  at Object.<anonymous> (/path/to/file.js:10:5)';
      
      const result1 = parser.parseLine(errorLine);
      expect(result1?.level).toBe('error');
      
      const result2 = parser.parseLine(stackLine);
      expect(result2?.metadata?.errorStack).toBe(stackLine.trim());
    });
  });

  describe('edge cases', () => {
    it('should skip empty lines', () => {
      const result = parser.parseLine('');
      expect(result).toBeNull();
    });

    it('should skip whitespace-only lines', () => {
      const result = parser.parseLine('   \t   ');
      expect(result).toBeNull();
    });

    it('should handle very long lines', () => {
      const longMessage = 'A'.repeat(1000);
      const result = parser.parseLine(longMessage);
      
      expect(result?.message).toBe(longMessage);
    });
  });
});