import { getLocales } from 'expo-localization';

import { detectLanguage } from './index';

/**
 * Which language the app opens in.
 *
 * ─── The rule ────────────────────────────────────────────────────────────
 *
 * Follow the phone, unless the customer has said otherwise.
 *
 * A handset in the USA opens in English. One in Yemen or the Gulf opens in
 * Arabic. Nobody has to find a setting, which matters because almost nobody
 * will: this is the language the overwhelming majority of customers will ever
 * see.
 *
 * ─── What was broken ─────────────────────────────────────────────────────
 *
 * The detection itself was right. What was missing was the other half — a
 * chosen language was never saved, so initI18n re-detected on every launch
 * and overruled anybody who disagreed with it. Choosing Arabic on an English
 * phone lasted exactly as long as the app stayed open.
 *
 * That half is covered in settings.test.ts, which proves a preference
 * survives a restart. This covers the detection.
 */

// Mocked once, in jest.setup.js, as a jest.fn — so this only has to say what
// it should return. Re-mocking here would be registered second and lose.
const mockedLocales = getLocales as jest.MockedFunction<typeof getLocales>;

function phoneSetTo(locale: Partial<ReturnType<typeof getLocales>[number]>) {
  mockedLocales.mockReturnValue([locale as ReturnType<typeof getLocales>[number]]);
}

beforeEach(() => jest.clearAllMocks());

it('an Arabic phone opens the app in Arabic', () => {
  phoneSetTo({ languageCode: 'ar', languageTag: 'ar-YE' });
  expect(detectLanguage()).toBe('ar');
});

it('a phone in the USA opens the app in English', () => {
  phoneSetTo({ languageCode: 'en', languageTag: 'en-US' });
  expect(detectLanguage()).toBe('en');
});

/**
 * The reason this is startsWith and not equality.
 *
 * languageCode is documented as the bare ISO 639 code, so 'ar' is what should
 * arrive. But a regional tag reaching here would fall through to English for
 * an Arabic speaker, and that is the wrong way round to be wrong in a market
 * that is Arabic-first — an English app is useless to someone who reads only
 * Arabic, while the reverse is merely annoying.
 */
it.each(['ar', 'ar-YE', 'ar-SA', 'ar-EG', 'AR'])(
  'treats %s as Arabic',
  (code) => {
    phoneSetTo({ languageCode: code, languageTag: code });
    expect(detectLanguage()).toBe('ar');
  },
);

it.each(['en', 'en-GB', 'fr', 'tr', 'ur'])(
  'treats %s as English, because those are the only two languages there are',
  (code) => {
    phoneSetTo({ languageCode: code, languageTag: code });
    expect(detectLanguage()).toBe('en');
  },
);

it('falls back to the tag when the phone reports no language code', () => {
  // Seen on some Android builds: languageCode missing, languageTag present.
  phoneSetTo({ languageCode: null, languageTag: 'ar-YE' });
  expect(detectLanguage()).toBe('ar');
});

it('a phone that reports nothing at all gets English, not a crash', () => {
  // The type says getLocales never returns an empty list. The runtime does
  // not promise that, which is why detectLanguage optional-chains the first
  // element — so the cast is here to test the case the types rule out rather
  // than to paper over one they allow.
  mockedLocales.mockReturnValue([] as unknown as ReturnType<typeof getLocales>);
  expect(detectLanguage()).toBe('en');
});
