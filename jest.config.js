// Jest in ESM mode (Nest 12 packages are ESM-only). Scripts run Jest with --experimental-vm-modules.
/** @type {import('jest').Config} */
export default {
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  // Source imports end in .js (ESM rule); map them back to the .ts files.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: { '^.+\\.ts$': ['ts-jest', { useESM: true }] },
  collectCoverageFrom: ['**/*.ts', '!**/*.spec.ts', '!main.ts', '!database/**'],
  coverageDirectory: '../coverage',
};
