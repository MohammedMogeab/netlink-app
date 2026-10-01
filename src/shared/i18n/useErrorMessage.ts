import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, errorMessageKey } from '../api';

/**
 * Turns anything thrown by the API layer into a branded, translated sentence.
 *
 * Server messages are deliberately not shown to users. They are English-first,
 * written for support staff, and would appear untranslated in an Arabic UI. The
 * server's `code` is the contract; the wording is ours.
 */
export function useErrorMessage(): (error: unknown) => string | null {
  const { t } = useTranslation();

  return useCallback(
    (error: unknown) => {
      if (!error) return null;
      if (error instanceof ApiError && error.code === 'ABORTED') return null;
      // i18next takes an array as a fallback chain, so an unmapped code still
      // produces a sentence rather than the raw key on screen.
      return t([errorMessageKey(error), 'errors.generic']);
    },
    [t],
  );
}
