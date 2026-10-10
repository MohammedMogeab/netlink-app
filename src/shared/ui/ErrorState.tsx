import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button } from './Button';
import { Text } from './Text';

export interface ErrorStateProps {
  /** Shown instead of the generic line when the server said something useful. */
  message?: string;
  onRetry?: () => void;
  /** True while a retry is in flight, so the button cannot be tapped twice. */
  retrying?: boolean;
}

/**
 * A read that failed, said plainly.
 *
 * This exists because every list in the app was written as
 * `query.data ?? []`, which renders a failure as an empty list. For most of
 * this app's life the endpoints behind those lists did not exist at all, so
 * Activity said "no transactions", the bell said zero, and Support showed no
 * questions — all of them indistinguishable from the truth, and none of them
 * ever reported as broken.
 *
 * An empty state is a statement about the customer's data. An error state is
 * a statement about us. Showing the first when the second is true is the most
 * expensive kind of wrong, because nobody goes looking for it.
 *
 * Deliberately not styled like EmptyState: a muted icon rather than the brand
 * ring, so the two cannot be confused at a glance on a screenshot.
 */
export function ErrorState({ message, onRetry, retrying }: ErrorStateProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.wrap} testID="error-state">
      <View style={styles.iconRing}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors.status.warning} />
      </View>

      <Text variant="h3" align="center">
        {t('common.couldNotLoad')}
      </Text>

      <Text variant="caption" color="secondary" align="center" style={styles.message}>
        {message ?? t('common.couldNotLoadHint')}
      </Text>

      {onRetry ? (
        <Button
          label={t('common.tryAgain')}
          onPress={onRetry}
          loading={retrying}
          fullWidth={false}
          variant="secondary"
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.huge,
    gap: spacing.sm,
  },
  iconRing: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.warning,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  message: { maxWidth: 280 },
  action: { marginTop: spacing.md },
});
