import { defineConfig } from 'vitest/config';

// Unit tests only cover source files (tsc --build also emits compiled copies under dist/).
export default defineConfig({
  test: { include: ['src/**/*.test.ts'] },
});
