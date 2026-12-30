import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// AI-Pilot [AAP-817, AAP-829]: validation scenarios, colocated tests, screen tests and the @/ alias
export default defineConfig({
  resolve: { alias: { '@': dirname(fileURLToPath(import.meta.url)) } },
  test: {
    include: ['../tests/validation-scenarios/**/*.test.ts', 'app/**/*.test.{ts,tsx}', 'lib/**/*.test.{ts,tsx}', 'screens/**/*.test.tsx'],
    passWithNoTests: true,
  },
});
