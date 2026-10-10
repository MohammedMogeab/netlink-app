/**
 * Tests for the phone app.
 *
 * ─── Why there were none ─────────────────────────────────────────────────
 *
 * Until now `npm run typecheck` was the entire safety net: it proves the types
 * line up and says nothing about whether any screen behaves. The backend has
 * real-database tests and mutation testing; the app had a compiler.
 *
 * That gap is not theoretical. Two bugs shipped through it:
 *
 *   - useAuth treated a failed GET /me as "your session is invalid" and called
 *     signOut(), so the app signed the customer out on every single launch.
 *   - every list screen read `query.data ?? []`, so a dead endpoint rendered
 *     as an empty list — "No transactions", a zero bell, "nothing else is
 *     signed in" — and thirty-six missing endpoints went unreported for
 *     months because there was nothing to see.
 *
 * Both were found by reading code. Both are now tests.
 *
 * ─── jest-expo ───────────────────────────────────────────────────────────
 *
 * The preset version tracks the Expo SDK, so jest-expo ~57 against expo ~57.
 * A mismatch there breaks in ways that look like application bugs.
 */
module.exports = {
  preset: 'jest-expo',

  setupFilesAfterEach: undefined,
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],

  // Only our own code. node_modules is transformed by the preset's own
  // transformIgnorePatterns, which is the part that is painful to get right
  // by hand and the main reason to use the preset at all.
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],

  // The app is Arabic-first and the tests read better in one language, so
  // they assert on testID and on role, not on visible Arabic text. A test that
  // matches a translated string breaks the day somebody improves the wording.
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts'],
};
