import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button, Card, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useActivePlan, useNetworkSession } from '../../shared/data';
import { formatDataLabel, formatDuration } from '../../shared/utils/format';
import type { ConnectionState } from '../../types';

const STATE_META: Record<
  ConnectionState,
  {
    icon: keyof typeof Ionicons.glyphMap;
    tone: 'success' | 'warning' | 'neutral';
    titleKey: string;
    bodyKey: string;
  }
> = {
  connected: {
    icon: 'checkmark-circle',
    tone: 'success',
    titleKey: 'statusConnected',
    bodyKey: 'statusConnectedBody',
  },
  netlink_unauthenticated: {
    icon: 'alert-circle',
    tone: 'warning',
    titleKey: 'statusNotAuthenticated',
    bodyKey: 'statusNotAuthenticatedBody',
  },
  other_network: {
    icon: 'wifi-outline',
    tone: 'neutral',
    titleKey: 'statusOffline',
    bodyKey: 'statusOfflineBody',
  },
  offline: {
    icon: 'cloud-offline-outline',
    tone: 'neutral',
    titleKey: 'statusOffline',
    bodyKey: 'statusOfflineBody',
  },
};

/**
 * Connection status.
 *
 * Deliberately not a directory of venues: NetLink is one central network and
 * the user never picks a hotspot — they connect to whatever signal is in range.
 * What matters is which network is serving them and what this session has cost.
 */
export function ConnectScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();

  // Session-scoped figures, from RADIUS interim accounting. They reset on
  // every reconnect — this is not a running total for the card.
  const { session } = useNetworkSession();
  const { accessCode } = useActivePlan();

  /**
   * A live RADIUS session is proof of an authenticated connection, so it is the
   * signal rather than anything the device reports. Telling "on a NetLink SSID
   * but not logged in" apart from "no connectivity" still needs the walled-
   * garden probe; until that is wired, holding a card means we assume the
   * former, which is the state the user can act on.
   */
  const state: ConnectionState = session
    ? 'connected'
    : accessCode
      ? 'netlink_unauthenticated'
      : 'offline';

  const meta = STATE_META[state];
  const isConnected = state === 'connected';

  const copyAndOpen = async () => {
    if (!accessCode) return;
    await Clipboard.setStringAsync(accessCode.code);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Captive portals answer on the gateway; this nudges the OS to open it.
    void Linking.openURL('http://neverssl.com');
  };

  return (
    <Screen scroll tabBarInset edges={['top']}>
      <ScreenHeader title={t('connect.title')} showBack={false} />

      <Card style={styles.statusCard} padded={false}>
        <LinearGradient
          colors={
            meta.tone === 'success'
              ? ['rgba(34,197,94,0.22)', 'transparent']
              : ['rgba(255,107,44,0.22)', 'transparent']
          }
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.statusInner}>
          <View
            style={[
              styles.statusIcon,
              { backgroundColor: meta.tone === 'success' ? colors.tint.success : colors.tint.brand },
            ]}
          >
            <Ionicons
              name={meta.icon}
              size={40}
              color={meta.tone === 'success' ? colors.status.success : colors.brand.flame}
            />
          </View>

          <Text variant="h2" align="center">
            {t(`connect.${meta.titleKey}`)}
          </Text>
          <Text variant="caption" color="secondary" align="center" style={styles.statusBody}>
            {t(`connect.${meta.bodyKey}`, { location: session?.networkName ?? '' })}
          </Text>

          {state === 'netlink_unauthenticated' ? (
            <Button
              label={t('connect.openLogin')}
              icon={<Ionicons name="log-in-outline" size={20} color={colors.text.onBrand} />}
              onPress={copyAndOpen}
              style={styles.statusAction}
            />
          ) : null}
        </View>
      </Card>

      {/*
        Said BEFORE the data is used, not after.

        Operators charge NetLink different prices per gigabyte, and a card's
        balance is measured at the standard one — so somewhere twice as
        expensive spends twice as much of it. That is fair, and it is only
        fair if the customer can see it while they can still act on it. A
        weighting discovered afterwards is indistinguishable from being
        cheated, and in this market that is the whole of the trust.

        Shown only where it is true. At every operator charging the standard
        rate or less, costsMore is false and nothing appears at all.
      */}
      {isConnected && session?.costsMore ? (
        <Card style={styles.costCard}>
          <View style={[styles.networkRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="alert-circle" size={18} color={colors.status.warning} />
            <Text variant="captionStrong" style={styles.flex}>
              {t('connect.costsMoreTitle')}
            </Text>
          </View>

          <Text variant="caption" color="secondary" style={styles.costBody}>
            {t('connect.costsMoreBody', {
              network: session.networkName,
              times: session.costMultiplier.toFixed(1),
            })}
          </Text>

          {session.dataLeftHereMb !== null ? (
            <Text variant="captionStrong" style={styles.costAmount}>
              {t('connect.costsMoreLeft', {
                amount: formatDataLabel(session.dataLeftHereMb),
              })}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {isConnected && session ? (
        <Card style={styles.sessionCard}>
          <View style={[styles.networkRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="wifi" size={18} color={colors.status.success} />
            <Text variant="caption" color="secondary" style={styles.flex}>
              {t('connect.currentNetwork')}
            </Text>
            <Text variant="captionStrong" numberOfLines={1}>
              {session.networkName}
            </Text>
          </View>

          <View style={styles.separator} />

          <View style={[styles.statsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <SessionStat
              icon="cloud-download-outline"
              label={t('connect.sessionUsed')}
              value={formatDataLabel(session.bytesUsed / (1024 * 1024))}
            />
            <View style={styles.divider} />
            <SessionStat
              icon="time-outline"
              label={t('connect.sessionTime')}
              value={formatDuration(session.seconds)}
            />
          </View>
        </Card>
      ) : null}

      <Pressable
        onPress={() => navigation.navigate('AccessCode')}
        style={[styles.codeShortcut, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
        accessibilityRole="button"
      >
        <Ionicons name="key" size={20} color={colors.brand.flame} />
        <Text variant="captionStrong" style={styles.flex}>
          {t('voucher.yourCode')}
        </Text>
        <Ionicons
          name={isRTL ? 'chevron-back' : 'chevron-forward'}
          size={18}
          color={colors.text.tertiary}
        />
      </Pressable>
    </Screen>
  );
}

function SessionStat({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={20} color={colors.text.tertiary} />
      <Text variant="h3">{value}</Text>
      <Text variant="micro" color="tertiary" align="center">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  statusCard: { marginTop: spacing.md, overflow: 'hidden' },
  statusInner: { alignItems: 'center', gap: spacing.xs, padding: spacing.xl },
  statusIcon: {
    width: 88,
    height: 88,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  statusBody: { maxWidth: 280 },
  statusAction: { marginTop: spacing.md, alignSelf: 'stretch' },
  costCard: {
    marginTop: spacing.md,
    gap: spacing.xs,
    // A warning, not an error. The customer has done nothing wrong and
    // nothing is broken — this is a fact about where they are standing.
    borderColor: colors.status.warning,
    borderWidth: 1,
  },
  costBody: {
    lineHeight: 20,
  },
  costAmount: {
    marginTop: spacing.xs,
  },
  sessionCard: { marginTop: spacing.sm, gap: spacing.sm },
  networkRow: { alignItems: 'center', gap: spacing.xs },
  separator: { height: 1, backgroundColor: colors.border.subtle },
  statsRow: { alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: spacing.xxs, paddingVertical: spacing.xs },
  divider: { width: 1, height: 44, backgroundColor: colors.border.subtle },
  codeShortcut: {
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
});
