import { defineConfig } from 'vitest/config';

// AI-Pilot [AAP-817]: pick up validation scenarios and colocated tests
export default defineConfig({
  test: {
    include: ['../tests/validation-scenarios/**/*.test.ts', 'app/**/*.test.{ts,tsx}', 'lib/**/*.test.{ts,tsx}'],
    passWithNoTests: true,
  },
});
