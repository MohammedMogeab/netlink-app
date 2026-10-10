import * as Contacts from 'expo-contacts';
import * as Crypto from 'expo-crypto';

import { toE164Yemen } from '../utils/format';

/**
 * Reading the supplier's address book, without it ever leaving the phone.
 *
 * ─── The rule, and why it is not negotiable ──────────────────────────────
 *
 * Raw numbers never go to the server. The app hashes each one and sends only
 * the digest; `POST /v1/supplier/contacts/match` takes hashes and nothing
 * else, and users.phone_hash has carried a comment naming this exact use
 * since migration 0002.
 *
 * That is not only privacy hygiene. The PRD risk register lists contact-sync
 * store review as able to block the WHOLE release, not just this feature — so
 * an implementation that uploaded numbers would be a reason for a reviewer to
 * reject the app, and the cost would be every other feature in it.
 *
 * ─── The rules this keeps (SRS FR-CON-01..10) ────────────────────────────
 *
 *   · permission is asked for only when the supplier taps the button, never
 *     at launch and never during onboarding
 *   · only name and phone number are read — the query asks for those two
 *     fields and nothing else, so emails, addresses and photos are not even
 *     fetched into memory
 *   · the feature stays fully usable without permission, by typing a number
 *   · nothing is stored: the hashes are built, sent, and dropped
 *
 * ─── The failure worth being afraid of ───────────────────────────────────
 *
 * The hash has to be of the SAME string the server stored. One character out
 * and no contact matches, the supplier is told none of their customers use
 * NetLink, and nothing reports an error — the screen is simply empty. That is
 * why toE164Yemen is shared with the sign-up screen rather than reimplemented
 * here, and why it has its own tests.
 */

export type ContactsPermission = 'granted' | 'denied' | 'unavailable';

/** One entry from the address book, after normalising. */
export interface DeviceContact {
  /** expo-contacts' own id. Used as a React key and nothing else. */
  id: string;
  name: string;
  /** Normalised. Contacts whose number could not be parsed are not here. */
  phoneE164: string;
  /** SHA-256 of phoneE164, lowercase hex. The only thing that is uploaded. */
  phoneHash: string;
}

/**
 * A device contact plus what the server said about it.
 *
 * displayName is the address-book name unless that customer allowed being
 * named, which most will not have — so the supplier sees the name THEY saved,
 * which is the one they recognise.
 */
export interface MatchedContact extends DeviceContact {
  isNetLinkUser: boolean;
  displayName: string;
}

/**
 * Ask for the address book.
 *
 * Called from a button press and nowhere else. Expo's own prompt is what the
 * customer sees; the screen explains why BEFORE this runs, because a system
 * dialog with no context is the one people deny.
 */
export async function requestAccess(): Promise<ContactsPermission> {
  try {
    const { status, canAskAgain } = await Contacts.requestPermissionsAsync();
    if (status === Contacts.PermissionStatus.GRANTED) return 'granted';

    // Denied with no way to ask again means the only route is the phone's own
    // settings app. The screen says so rather than offering a button that
    // will now do nothing.
    return canAskAgain ? 'denied' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/**
 * Read the address book and hash every number in it.
 *
 * ─── Why the fields are listed ───────────────────────────────────────────
 *
 * expo-contacts returns everything it has unless told otherwise. Asking for
 * two fields means emails, postal addresses, birthdays and photos are never
 * read into this process at all — which is a much stronger statement to a
 * store reviewer than "we read everything and only use two".
 *
 * ─── One contact, several numbers ────────────────────────────────────────
 *
 * A person with a home and a mobile number produces two entries. That is
 * correct: either could be the one registered with NetLink, and collapsing
 * them would mean guessing which.
 *
 * Duplicates across contacts are removed by hash, so the same number saved
 * twice is asked about once.
 */
export async function readContacts(): Promise<DeviceContact[]> {
  const { data } = await Contacts.getContactsAsync({
    fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
  });

  const out: DeviceContact[] = [];
  const seen = new Set<string>();

  for (const person of data) {
    for (const number of person.phoneNumbers ?? []) {
      const raw = number.number;
      if (!raw) continue;

      // Unparseable numbers are SKIPPED, never guessed at. A near-miss guess
      // could hash to a different real customer, and the supplier would be
      // shown somebody else's name against their contact.
      const e164 = toE164Yemen(raw);
      if (!e164) continue;

      const phoneHash = await hashPhone(e164);
      if (seen.has(phoneHash)) continue;
      seen.add(phoneHash);

      out.push({
        id: `${person.id ?? e164}:${phoneHash.slice(0, 8)}`,
        name: person.name?.trim() || e164,
        phoneE164: e164,
        phoneHash,
      });
    }
  }

  // By name, because the supplier is looking for a person. The server's own
  // customer list is ordered by spend; this one is an address book.
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * SHA-256 of the E.164 number, lowercase hex.
 *
 * Exactly what the server computes over users.phone_e164 — see
 * store.Supplier.MatchContacts, which decodes this hex and compares bytes.
 * The two have to agree character for character or nothing ever matches.
 */
export async function hashPhone(e164: string): Promise<string> {
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    e164,
    { encoding: Crypto.CryptoEncoding.HEX },
  );
  return digest.toLowerCase();
}

/**
 * How many hashes to send in one request.
 *
 * The server refuses more than 500 — an unbounded list is an unbounded query,
 * and the obvious abuse is uploading a dictionary of every Yemeni mobile
 * number to learn which are registered. A real address book is usually under
 * this; a large one is sent in several requests rather than refused.
 */
export const MATCH_BATCH = 500;

export function batched<T>(items: T[], size = MATCH_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
