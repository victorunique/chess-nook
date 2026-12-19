/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  packageManager: 'npm',
  testRunner: 'vitest',
  coverageAnalysis: 'perTest',
  mutate: [
    'src/domain/**/*.ts',
    'src/adapters/engine/uciParser.ts',
    'src/adapters/engine/profiles.ts',
    '!src/domain/types.ts',
  ],
  vitest: {
    configFile: 'vitest.config.ts',
  },
  thresholds: {
    high: 90,
    low: 85,
    break: 85,
  },
  reporters: ['clear-text', 'progress', 'json'],
  jsonReporter: {
    fileName: 'reports/mutation.json',
  },
};
