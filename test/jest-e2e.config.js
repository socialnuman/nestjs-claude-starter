// E2E tests boot the real AppModule against the databases configured in .env.
/** @type {import('jest').Config} */
export default {
  rootDir: '.',
  testRegex: '.e2e-spec.ts$',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: { '^.+\\.ts$': ['ts-jest', { useESM: true }] },
  testTimeout: 30000,
};
