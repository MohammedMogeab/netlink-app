import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { colors, radius, spacing } from '../../theme';
import { Button, Text } from '../../shared/ui';
import { useLogout } from '../../shared/data/useAuth';

/**
 * What covers the app while the biometric lock is on.
 *
 * ─── Why it covers rather than navigates ─────────────────────────────────
 *
 * Rendered over everything, above the navigator. A lock implemented as a
 * screen you navigate TO can be navigated away from — by a deep link, by the
 * Android back button, by a stale navigation action still in flight. This
 * cannot: while `locked` is true there is nothing else on screen.
 *
 * ─── Why signing out is always offered ───────────────────────────────────
 *
 * The sensor can stop working. A finger can be removed in system settings, a
 * screen can crack, a sensor can lock out after too many attempts. Without a
 * way past this, a customer is left holding a phone that will not open an app
 * containing a code they paid for — and the answer "reinstall it" loses the
 * cached session as well.
 *
 * So the way out is always there, and it is honest about what it costs:
 * signing out means signing back in, which needs a network.
 */
export function LockScreen({
  onRetry,
  checking,
  unavailable,
}: {
  onRetry: () => void;
  checking: boolean;
  unavailable: boolean;
}) {
  const { t } = useTranslation();
  const logout = useLogout();

  return (
    <View style={styles.wrap}>
      <View style={styles.ring}>
        <Ionicons
          name={unavailable ? 'lock-closed-outline' : 'finger-print'}
          size={44}
          color={colors.brand.flame}
        />
      </View>

      <Text variant="h2" align="center">
        {t('biometric.lockedTitle')}
      </Text>

      <Text variant="caption" color="secondary" align="center" style={styles.body}>
        {unavailable ? t('biometric.unavailableBody') : t('biometric.lockedBody')}
      </Text>

      {!unavailable && (
        <Button
          label={t('biometric.unlock')}
          onPress={onRetry}
          loading={checking}
          style={styles.action}
        />
      )}

      {/* Always available, including while a prompt is up. A customer who
          cannot get past the sensor must not also be unable to reach this. */}
      <Button
        label={t('biometric.signOutInstead')}
        variant="ghost"
        onPress={() => logout.mutate()}
        loading={logout.isPending}
        style={styles.secondary}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.bg.base,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  ring: {
    width: 96,
    height: 96,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  body: { maxWidth: 300 },
  action: { marginTop: spacing.xl, minWidth: 220 },
  secondary: { marginTop: spacing.xs },
});
