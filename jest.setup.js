/**
 * What every test needs before it can render a screen.
 *
 * Kept to the minimum. A setup file that mocks half the app makes tests pass
 * against something that is not the app — which is the failure mode worth
 * avoiding here, because the bugs these tests exist to catch were all
 * "the real thing behaves differently from what we assumed".
 */

// expo-localization, which i18n's language detection calls at init.
// No JavaScript implementation off-device; Arabic is the app's default, so
// that is what the tests see.
// jest.fn, not a plain arrow. A test about which language the app opens in
// has to be able to say what the phone is set to, and a mock registered here
// as a fixed function cannot be redirected from a test file.
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'ar', languageTag: 'ar-YE' }]),
}));

// i18next for real, not mocked to echo the key.
//
// A mock returning "activity.empty" for everything would let a test pass
// while the screen showed a translation key to a customer. i18next is pure
// JavaScript and runs fine here.
//
// initI18n() has to be CALLED. Importing the module only defines it, and the
// difference is invisible: react-i18next falls back to returning the key and
// warns once, so tests that do not assert on text still pass while every
// string is wrong.
require('./src/shared/i18n').initI18n('ar');

// AsyncStorage has no JavaScript implementation off-device either. The
// package ships its own mock and that is the one to use: a hand-written map
// would drift from the real API the moment the library adds a method.
jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Reanimated, stubbed to the four things this app uses.
//
// NOT `require('react-native-reanimated/mock')`. That line is from Reanimated
// 2; on 4 it pulls in react-native-worklets' native initializers, which have
// no JavaScript implementation off-device and throw at import time.
//
// The stub is deliberately tiny, and the list is checked: the app imports
// Animated, useAnimatedStyle, useSharedValue and withTiming, and nothing
// else. An animation that does not animate is the correct behaviour in a test
// — what is under test is which component renders, never how it moved.
//
// If a screen starts using something else from here, it fails loudly as
// undefined rather than silently doing nothing.
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: {
      View,
      Text: require('react-native').Text,
      // Animation off, component through. The wrapped component renders
      // exactly as itself, which is what a test wants to find.
      createAnimatedComponent: (c) => c,
    },
    useAnimatedStyle: (fn) => fn(),
    useSharedValue: (initial) => ({ value: initial }),
    withTiming: (to) => to,
    withSpring: (to) => to,
    Easing: { bezier: () => () => 0, linear: () => 0 },
  };
});

// Expo's secure store, which has no JavaScript implementation off-device.
// An in-memory map is the honest stand-in: it is a key-value store, and the
// thing tests care about is whether we read and write the right keys.
jest.mock('expo-secure-store', () => {
  const store = new Map();
  return {
    getItemAsync: jest.fn(async (k) => (store.has(k) ? store.get(k) : null)),
    setItemAsync: jest.fn(async (k, v) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k) => void store.delete(k)),
    __reset: () => store.clear(),
  };
});

// Silence the "not wrapped in act" noise that React Query's background
// refetches produce. Real failures still print; this only drops the one
// warning that is a property of the test environment rather than the code.
const realError = console.error;
console.error = (...args) => {
  if (typeof args[0] === 'string' && args[0].includes('not wrapped in act')) return;
  realError(...args);
};
