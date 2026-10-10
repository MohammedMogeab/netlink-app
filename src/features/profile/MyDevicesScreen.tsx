import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { colors, spacing } from '../../theme';
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  IconChip,
  Screen,
  ScreenHeader,
  StatusPill,
  Text,
} from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useDevices, useSignOutDevice } from '../../shared/data';
import { formatDate, formatTime } from '../../shared/utils/format';
import type { DeviceSession } from '../../types';

const PLATFORM_ICON = {
  android: 'phone-portrait-outline',
  ios: 'phone-portrait-outline',
  web: 'desktop-outline',
} as const;

/**
 * Signed-in devices (SRS FR-PRF-04), backed by the Active Sessions API.
 *
 * Worth surfacing even though a card allows one session at a time — that limit
 * is exactly why someone needs to see what else is signed in.
 */
export function MyDevicesScreen() {
  const { t } = useTranslation();
  const isRTL = useIsRTL();
  const query = useDevices();
  const devices = query.data ?? [];
  const signOutDevice = useSignOutDevice();
  const [pending, setPending] = useState<DeviceSession | null>(null);

  const confirmSignOut = () => {
    if (!pending) return;
    signOutDevice.mutate(pending.id, { onSettled: () => setPending(null) });
  };

  // A failed read here used to show an empty list, which on this screen reads
  // as "nothing else is signed in" — the single most reassuring thing it
  // could say, and the one it had no basis for.
  if (query.isError) {
    return (
      <Screen scroll edges={['top']}>
        <ScreenHeader title={t('profile.myDevices')} />
        <ErrorState onRetry={() => void query.refetch()} retrying={query.isFetching} />
      </Screen>
    );
  }

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('profile.myDevices')} />

      <Card style={styles.notice}>
        <View style={[styles.noticeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="information-circle" size={20} color={colors.status.info} />
          <Text variant="caption" color="secondary" style={styles.flex}>
            {t('devices.oneSessionNote')}
          </Text>
        </View>
      </Card>

      <View style={styles.list}>
        {devices.map((device) => (
          <Card key={device.id}>
            <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <IconChip
                name={PLATFORM_ICON[device.platform]}
                tone={device.isCurrent ? 'success' : 'neutral'}
                solid={device.isCurrent}
              />

              <View style={styles.text}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {device.deviceName}
                </Text>
                <Text variant="micro" color="tertiary">
                  {t('devices.lastActive', {
                    when: device.isCurrent
                      ? formatTime(device.lastActiveAt)
                      : formatDate(device.lastActiveAt),
                  })}
                </Text>
              </View>

              {device.isCurrent ? (
                <StatusPill
                  label={t('devices.thisDevice')}
                  tone="success"
                  icon="checkmark-circle"
                />
              ) : (
                <Button
                  label={t('devices.signOutDevice')}
                  variant="secondary"
                  fullWidth={false}
                  onPress={() => setPending(device)}
                  style={styles.signOut}
                />
              )}
            </View>
          </Card>
        ))}
      </View>

      <ConfirmDialog
        visible={pending != null}
        icon="log-out-outline"
        destructive
        title={pending?.deviceName ?? ''}
        message={t('devices.oneSessionNote')}
        confirmLabel={t('devices.signOutDevice')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setPending(null)}
        onConfirm={confirmSignOut}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  notice: { marginTop: spacing.md, backgroundColor: colors.tint.info },
  noticeRow: { alignItems: 'center', gap: spacing.sm },
  list: { gap: spacing.xs, marginTop: spacing.md },
  row: { alignItems: 'center', gap: spacing.sm },
  text: { flex: 1, gap: 2 },
  signOut: { height: 40, paddingHorizontal: spacing.sm },
});
