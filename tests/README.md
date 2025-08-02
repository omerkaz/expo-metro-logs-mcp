# MCP Expo Debug Server Tests

## Running Tests

```bash
# Install dependencies first
npm install

# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

## Test Structure

- `LogBuffer.test.ts` - Tests for the circular log buffer implementation
- `MetroLogParser.test.ts` - Tests for Metro log parsing and ANSI stripping

## Writing Tests

Tests are written using Jest with TypeScript support. The project uses ES modules, so imports should include the `.js` extension even for TypeScript files.

Example test structure:
```typescript
import { MyClass } from '../src/myModule.js';

describe('MyClass', () => {
  it('should do something', () => {
    // Test implementation
  });
});
```