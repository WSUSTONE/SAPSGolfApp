/**
 * Integration tests against a local Supabase (see integration/README.md).
 * Not part of `npm test`: run with `npm run test:integration`.
 * @type {import('ts-jest').JestConfigWithTsJest}
 */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/integration/**/*.int.test.ts'],
  // One season story at a time: files share the database.
  maxWorkers: 1,
  testTimeout: 120000,
};
