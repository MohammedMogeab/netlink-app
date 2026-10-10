import { toE164Yemen } from './format';

/**
 * Turning whatever is in a phone's address book into the one string the
 * server stored.
 *
 * ─── Why this is the test that matters for contact sync ──────────────────
 *
 * The server hashes users.phone_e164. The app hashes what this returns. If
 * the two disagree by a single character the hashes do not match, the
 * supplier is told that none of their contacts use NetLink, and NOTHING
 * reports an error — the screen is simply empty.
 *
 * That is the same failure mode as `query.data ?? []`: a wrong answer wearing
 * the clothes of an empty one. It is worth being strict about here, because
 * this is the only place it can be caught.
 */

describe('the shapes a real address book contains', () => {
  // All of these are the same Yemeni mobile number.
  const same = [
    '+967771234567',
    '+967 771 234 567',
    '+967-771-234-567',
    '00967771234567',
    '967771234567',
    '0771234567',
    '771234567',
    '(0) 771 234 567',
  ];

  it.each(same)('%s is +967771234567', (input) => {
    expect(toE164Yemen(input)).toBe('+967771234567');
  });
});

/**
 * The 00 prefix is called out because it was the one that was broken.
 *
 * The old version stripped a single leading zero, so "00967771234567" became
 * "0967771234567", failed the nine-digit check, and was dropped. A contact
 * saved by dialling internationally — which is most of a diaspora customer's
 * address book — matched nothing.
 */
it('handles the international prefix that used to be dropped', () => {
  expect(toE164Yemen('00967771234567')).toBe('+967771234567');
  expect(toE164Yemen('00 967 771 234 567')).toBe('+967771234567');
});

describe('what is refused', () => {
  it.each([
    ['', 'nothing'],
    ['abc', 'letters'],
    ['77123456', 'eight digits, one short'],
    ['7712345678', 'ten digits, one too many'],
    ['+1 202 555 0123', 'a number that is not Yemeni'],
    ['0', 'a lone zero'],
  ])('%s is refused (%s)', (input) => {
    expect(toE164Yemen(input)).toBeNull();
  });
});

/**
 * Refusing is the right failure.
 *
 * A number this cannot parse is skipped rather than guessed at. Guessing
 * would send a hash of something that is not the customer's number, which
 * matches nobody and costs a request — but worse, a near-miss guess could in
 * principle match a DIFFERENT customer, and the supplier would be shown
 * somebody else's name against their contact.
 */
it('never invents a number it could not parse', () => {
  // Nine digits is the rule. Eight with a plausible prefix must not be padded
  // into something that looks right.
  expect(toE164Yemen('+96777123456')).toBeNull();
  expect(toE164Yemen('09671234567')).toBeNull();
});

it('is stable: normalising twice changes nothing', () => {
  const once = toE164Yemen('0771234567');
  expect(once).not.toBeNull();
  expect(toE164Yemen(once as string)).toBe(once);
});
