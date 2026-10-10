import { i18n } from '../i18n';
import type { Money } from '../../types';

/**
 * Yemen reads Western digits (0–9) even in Arabic copy, so dates use the
 * `-u-nu-latn` numbering override rather than Eastern Arabic numerals.
 */
function activeLocale(): string {
  return i18n.language?.startsWith('ar') ? 'ar-YE-u-nu-latn' : 'en-GB';
}

/**
 * Formats minor units into a display string. Never do arithmetic on the result.
 *
 * Rounded to whole rial: the subunit exists on the wire so totals stay exact,
 * but nobody in Yemen quotes fractions of a rial.
 */
export function formatMoney({ amount }: Money): string {
  return `${Math.round(amount / 100).toLocaleString('en-US')} YER`;
}

/** Renders MB as GB when large enough, matching how packages are marketed. */
export function formatData(mb: number): { value: string; unit: string } {
  if (mb >= 1024) {
    const gb = mb / 1024;
    const value = gb >= 10 ? gb.toFixed(0) : gb.toFixed(1).replace(/\.0$/, '');
    return { value, unit: 'GB' };
  }
  return { value: String(Math.round(mb)), unit: 'MB' };
}

export function formatDataLabel(mb: number): string {
  const { value, unit } = formatData(mb);
  return `${value} ${unit}`;
}

export function formatDate(iso: string, locale = 'en-GB'): string {
  return new Date(iso).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTime(iso: string, locale = 'en-GB'): string {
  return new Date(iso).toLocaleTimeString(locale, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Compact elapsed time — "8m", "1h 24m", "3h". Used for session length. */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);

  if (hours === 0) return `${minutes}m`;
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

/** Groups an access code into threes so it can be read aloud and typed easily. */
export function formatAccessCode(code: string): string {
  return code.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
}

export function greetingKey(date = new Date()): 'greetingMorning' | 'greetingAfternoon' | 'greetingEvening' {
  const hour = date.getHours();
  if (hour < 12) return 'greetingMorning';
  if (hour < 18) return 'greetingAfternoon';
  return 'greetingEvening';
}

/**
 * Yemen numbers normalised to E.164 (FR-CON-09).
 *
 * ─── Why this has to be exact ────────────────────────────────────────────
 *
 * The server stores phone_e164 and hashes THAT for contact matching. If this
 * produces a different string by one character, the hashes do not match, the
 * supplier is told none of their contacts use NetLink, and nothing reports an
 * error — the feature simply looks empty. So every shape a number can be
 * written in has to land on the same output.
 *
 * The forms a real address book contains:
 *
 *     +967 771 234 567     international, spaced
 *     00967771234567       international, old-style prefix
 *     967771234567         country code, no plus
 *     0771234567           national, trunk zero
 *     771234567            bare
 *
 * The 00 case was missing and is the one that matters most here: a contact
 * saved by dialling internationally keeps it, and stripping only a single
 * leading zero left "0967..." which failed the length check and was silently
 * dropped.
 */
export function toE164Yemen(input: string): string | null {
  let digits = input.replace(/\D/g, '');

  // International prefixes, longest first. 00 before 0, or "00967..." loses
  // one zero and then no longer looks like anything.
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('967')) digits = digits.slice(3);
  else if (digits.startsWith('0')) digits = digits.slice(1);

  // A Yemeni mobile number is nine digits and never starts with a zero.
  if (digits.length !== 9 || digits.startsWith('0')) return null;

  return `+967${digits}`;
}
