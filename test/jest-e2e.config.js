// E2E tests start the compiled app (dist/main.js) and call it over HTTP; see test/app.e2e-spec.ts.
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
