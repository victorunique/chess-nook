import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['tests/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      include: ['src/domain/**/*.ts', 'src/adapters/engine/uciParser.ts', 'src/adapters/engine/profiles.ts'],
      exclude: ['src/**/*.d.ts', 'src/**/engineManifest.generated.ts'],
      thresholds: {
        lines: 90,
        branches: 90,
        functions: 90,
        statements: 90,
      },
    },
  },
});
