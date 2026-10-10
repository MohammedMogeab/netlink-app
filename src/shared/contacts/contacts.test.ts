import * as Contacts from 'expo-contacts';

import { batched, hashPhone, readContacts, requestAccess } from './contacts';

/**
 * Reading the address book.
 *
 * ─── What is actually at risk here ───────────────────────────────────────
 *
 * Not "does it list contacts". Two things, and both fail silently:
 *
 *   1. The hash must be of the SAME string the server stored. One character
 *      out and nothing matches, the supplier is told none of their customers
 *      use NetLink, and no error appears anywhere.
 *
 *   2. A raw phone number must never leave the device. The PRD risk register
 *      lists contact-sync store review as able to block the WHOLE release —
 *      so this failing costs every other feature in the app, not just this
 *      one.
 */

jest.mock('expo-contacts', () => ({
  requestPermissionsAsync: jest.fn(),
  getContactsAsync: jest.fn(),
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied' },
  Fields: { Name: 'name', PhoneNumbers: 'phoneNumbers' },
}));

jest.mock('expo-crypto', () => ({
  // The real SHA-256, not a stub. The whole point of these tests is that the
  // digest matches what the server computes, and a fake digest would prove
  // nothing about that.
  digestStringAsync: jest.fn(async (_alg: string, data: string) =>
    require('crypto').createHash('sha256').update(data).digest('hex').toUpperCase(),
  ),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
}));

const mocked = Contacts as jest.Mocked<typeof Contacts>;

function addressBook(people: { id?: string; name?: string; numbers: string[] }[]) {
  mocked.getContactsAsync.mockResolvedValue({
    data: people.map((p, i) => ({
      id: p.id ?? `c${i}`,
      name: p.name,
      phoneNumbers: p.numbers.map((n) => ({ number: n })),
    })),
    hasNextPage: false,
    hasPreviousPage: false,
  } as unknown as Awaited<ReturnType<typeof Contacts.getContactsAsync>>);
}

beforeEach(() => jest.clearAllMocks());

// ─── The hash ────────────────────────────────────────────────────────────

/**
 * The exact digest the server will be comparing against.
 *
 * store.Supplier.MatchContacts decodes this hex and compares bytes against
 * users.phone_hash, which is SHA-256 of phone_e164. This is the fixed point
 * where the two codebases have to agree, so it is written out literally
 * rather than computed — a test that computes it the same way the code does
 * would pass however wrong both were.
 */
it('hashes a number to exactly what the server stores', async () => {
  // The literal digest, obtained independently of this code:
  //
  //     node -e "console.log(require('crypto')
  //       .createHash('sha256').update('+967771234567').digest('hex'))"
  //
  // Written out rather than computed in the test. A test that recomputes it
  // the same way the code does would pass however wrong both were, and the
  // thing being pinned is agreement with a DIFFERENT codebase.
  const expected =
    '4e805ebaf20a08dbebd69eb5d9c7affcafbed732c3cf33467095c33574d6d36a';

  const got = await hashPhone('+967771234567');

  expect(got).toBe(expected);

  // Lowercase hex, always. expo-crypto returns uppercase and the server
  // lowercases what it receives before comparing, so a case mismatch here is
  // a feature that silently finds nobody.
  expect(got).toMatch(/^[0-9a-f]{64}$/);
});

it('the same number written differently hashes the same', async () => {
  addressBook([
    { name: 'Ahmed', numbers: ['0771234567'] },
    { name: 'Ahmed (work)', numbers: ['+967 771 234 567'] },
    { name: 'Ahmed (intl)', numbers: ['00967771234567'] },
  ]);

  const got = await readContacts();

  // Three spellings, one number — so one hash, asked about once.
  expect(got).toHaveLength(1);
  expect(got[0]?.phoneE164).toBe('+967771234567');
});

// ─── What leaves the device ──────────────────────────────────────────────

/**
 * The one that would cost the whole release.
 *
 * Nothing readable as a phone number may appear in what gets uploaded. The
 * hook sends `phoneHash` and nothing else; this proves the hash itself does
 * not contain the number, which sounds obvious and is exactly the kind of
 * thing a "clever" encoding change would break.
 */
it('a hash contains no trace of the number', async () => {
  addressBook([{ name: 'Ahmed', numbers: ['+967771234567'] }]);

  const [contact] = await readContacts();

  expect(contact?.phoneHash).not.toContain('771234567');
  expect(contact?.phoneHash).not.toContain('967');
  expect(contact?.phoneHash).not.toContain('+');
});

/**
 * Only two fields are read.
 *
 * expo-contacts returns everything it has unless told otherwise. Asking for
 * name and phone numbers means emails, addresses, birthdays and photos are
 * never in this process at all — a much stronger statement to a reviewer
 * than "we read everything and use two".
 */
it('asks the phone for names and numbers only', async () => {
  addressBook([{ name: 'Ahmed', numbers: ['+967771234567'] }]);

  await readContacts();

  expect(mocked.getContactsAsync).toHaveBeenCalledWith({
    fields: ['name', 'phoneNumbers'],
  });
});

// ─── Which contacts make it through ──────────────────────────────────────

it('keeps every number a person has, because any of them could be the one', async () => {
  addressBook([{ name: 'Ahmed', numbers: ['0771234567', '0781234567'] }]);

  const got = await readContacts();

  expect(got).toHaveLength(2);
});

it('skips a number it cannot parse rather than guessing', async () => {
  addressBook([
    { name: 'Ahmed', numbers: ['0771234567'] },
    { name: 'A landline abroad', numbers: ['+1 202 555 0123'] },
    { name: 'Nonsense', numbers: ['not a number'] },
    { name: 'Too short', numbers: ['12345'] },
  ]);

  const got = await readContacts();

  // Only the Yemeni mobile. A near-miss guess could hash to a DIFFERENT real
  // customer, and the supplier would see somebody else's name against their
  // contact.
  expect(got).toHaveLength(1);
  expect(got[0]?.phoneE164).toBe('+967771234567');
});

it('falls back to the number when a contact has no name', async () => {
  addressBook([{ name: undefined, numbers: ['0771234567'] }]);

  const got = await readContacts();
  expect(got[0]?.name).toBe('+967771234567');
});

// ─── Permission ──────────────────────────────────────────────────────────

it('reports granted, denied and blocked apart', async () => {
  mocked.requestPermissionsAsync.mockResolvedValue({
    status: 'granted', canAskAgain: true,
  } as never);
  expect(await requestAccess()).toBe('granted');

  mocked.requestPermissionsAsync.mockResolvedValue({
    status: 'denied', canAskAgain: true,
  } as never);
  expect(await requestAccess()).toBe('denied');

  // Denied with no second chance. The screen has to send them to the phone's
  // settings rather than offer a button that can no longer do anything.
  mocked.requestPermissionsAsync.mockResolvedValue({
    status: 'denied', canAskAgain: false,
  } as never);
  expect(await requestAccess()).toBe('unavailable');
});

it('never reads anything before permission is asked for', async () => {
  mocked.requestPermissionsAsync.mockResolvedValue({
    status: 'denied', canAskAgain: true,
  } as never);

  await requestAccess();

  expect(mocked.getContactsAsync).not.toHaveBeenCalled();
});

// ─── Batching ────────────────────────────────────────────────────────────

/**
 * The server refuses more than 500 hashes in one request, because an
 * unbounded list is an unbounded query and the obvious abuse is uploading a
 * dictionary of every Yemeni mobile number.
 *
 * A large address book is split rather than refused.
 */
it('splits a large address book into requests the server will accept', () => {
  const many = Array.from({ length: 1201 }, (_, i) => i);
  const groups = batched(many);

  expect(groups).toHaveLength(3);
  expect(groups[0]).toHaveLength(500);
  expect(groups[2]).toHaveLength(201);
  expect(groups.flat()).toHaveLength(1201);
});

it('a small address book is one request', () => {
  expect(batched([1, 2, 3])).toHaveLength(1);
});

it('an empty address book is no requests at all', () => {
  expect(batched([])).toHaveLength(0);
});
