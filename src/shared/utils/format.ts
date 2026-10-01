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

/** Yemen numbers normalised to E.164 (FR-CON-09). */
export function toE164Yemen(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const national = digits.replace(/^967/, '').replace(/^0/, '');
  if (national.length !== 9) return null;
  return `+967${national}`;
}
