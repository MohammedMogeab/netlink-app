// https://docs.expo.dev/guides/using-eslint/
//
// `npm run lint` existed in package.json long before any of this did. It ran,
// failed with "ESLint couldn't find an eslint.config.* file", and nobody
// noticed — because nothing called it. CI ran `npm run typecheck` and stopped.
//
// Everything below is about WHERE code runs. Expo's config assumes a React
// Native app, and three parts of this repository are not one: the Jest setup,
// the mock server, and the build-time config plugins all run in Node.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,

  {
    ignores: ['dist/*', 'android/*', 'ios/*', 'node_modules/*'],
  },

  // Tests and the Jest setup. `jest` is injected by the runner, so eslint has
  // to be told it exists rather than being made to ignore the files — an
  // ignored test file is a test file nothing checks.
  {
    files: ['**/*.test.{ts,tsx}', 'jest.setup.js', 'jest.config.js'],
    languageOptions: {
      globals: {
        jest: 'readonly',
        describe: 'readonly',
        it: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        require: 'readonly',
        module: 'writable',
        console: 'readonly',
      },
    },
  },

  // Node, not React Native: the mock server, the build-time config plugins and
  // the dev scripts. Buffer and process are real here and absent on a phone.
  {
    files: ['mock-server/**/*.{js,mjs}', 'plugins/**/*.js', 'scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        process: 'readonly',
        console: 'readonly',
        require: 'readonly',
        module: 'writable',
        __dirname: 'readonly',
      },
    },
    rules: {
      // withReleaseSigningConfig is a Gradle transform, not a React hook. The
      // rule matches on the name and there is no React in this directory at
      // all, so the finding is about spelling rather than about behaviour.
      'react-hooks/rules-of-hooks': 'off',
    },
  },
]);
