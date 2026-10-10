import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import Constants from 'expo-constants';
import { colors, spacing } from '../../theme';
import { Card, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import type { Language } from '../../shared/i18n';
import { useSettings } from '../../shared/store/settings';
import { useProfile, useUpdateProfile } from '../../shared/data/useMe';
import type { AlertPreferences } from '../../types';
import { authenticate, capability, type BiometricCapability } from '../../shared/auth/biometric';

/**
 * App preferences (SRS FR-PRF-05). Dark-only by design, so no theme toggle.
 *
 * ─── What this screen used to be ─────────────────────────────────────────
 *
 * Five toggles, every one of them `useState`. Nothing was saved and nothing
 * read them: flip a switch, close the app, and it was back where it started.
 * The screen looked finished and did nothing, which is the same failure as
 * `query.data ?? []` elsewhere in this app and goes unreported for the same
 * reason — there is nothing to see.
 *
 * The biometric one mattered most, because it is a claim about security. A
 * customer turning it on believed their prepaid credit was behind a
 * fingerprint. It was behind nothing.
 *
 * ─── Why there is no push toggle any more ────────────────────────────────
 *
 * There was one, and three sub-toggles under it. This app has no push
 * notifications at all — no expo-notifications, nothing that produces the
 * `pushToken` the API contract mentions. A master switch for a channel that
 * does not exist is a promise we have no way to keep.
 *
 * The two alerts that remain are real: the server writes low-balance and
 * expiry notifications to the bell, and these decide whether it does.
 */
export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const isRTL = useIsRTL();

  const settings = useSettings();
  const profile = useProfile();
  const saveAlerts = useUpdateProfile();

  const [bio, setBio] = useState<BiometricCapability | null>(null);
  const [busy, setBusy] = useState(false);

  // The server's answer wins once it arrives. The device copy is what the
  // screen renders before then, and on a cached profile from a build that
  // predates the field — which would otherwise render three switches as off.
  const alerts: AlertPreferences = profile.data?.alerts ?? {
    lowBalance: settings.lowBalanceAlerts,
    expiry: settings.expiryAlerts,
    promotions: settings.promotionAlerts,
  };

  // Asked once, on mount. The answer can change — somebody can enrol a finger
  // in system settings while this screen is open — but re-checking on every
  // render would poll a native module for a value that moves once a year.
  useEffect(() => {
    let cancelled = false;
    void capability().then((c) => {
      if (!cancelled) setBio(c);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Alerts live on the SERVER, not on this device.
   *
   * They decide what notice.sweep writes to the bell, so the server is the
   * only place they can be true. Keeping them device-local was the shape of
   * the original bug one step further along: the switch saved, survived a
   * restart, and the thing doing the notifying still could not see it.
   *
   * Rendered from the profile with the device values as a fallback, so the
   * screen still shows something sensible before the profile has loaded and
   * on a build whose cached profile predates this field.
   */
  const setAlert = (key: keyof AlertPreferences, value: boolean) => {
    // Written through so the switch moves immediately. react-query rolls this
    // back by refetching if the request fails, and the error line above says
    // so rather than leaving a switch that silently lies.
    settings.set(deviceKeyFor(key), value);
    saveAlerts.mutate({ alerts: { [key]: value } });
  };

  /**
   * Saved as well as applied.
   *
   * Without the save this lasted until the app was closed: initI18n detects
   * the device language on every launch, so a customer who chose Arabic on an
   * English phone was overruled every single time they opened the app.
   */
  const toggleLanguage = () => {
    const next: Language = i18n.language.startsWith('ar') ? 'en' : 'ar';
    void i18n.changeLanguage(next);
    settings.set('language', next);
  };

  /**
   * Turning the lock on asks for the fingerprint first.
   *
   * It proves the sensor works before anything depends on it, and it stops
   * somebody enabling the lock on a handset they have borrowed — which would
   * lock the owner out of their own app.
   *
   * Turning it OFF deliberately does not ask. Requiring a fingerprint to
   * remove a lock you cannot satisfy is how a customer ends up stuck, and the
   * phone's own lock screen is already between a stranger and this setting.
   */
  const toggleBiometric = async (next: boolean) => {
    if (!next) {
      settings.set('biometricLock', false);
      return;
    }

    setBusy(true);
    try {
      const outcome = await authenticate(t('biometric.enablePrompt'));
      if (outcome.ok) {
        settings.set('biometricLock', true);
        return;
      }
      if (outcome.reason === 'unavailable') {
        Alert.alert(t('biometric.unavailableTitle'), t('biometric.unavailableBody'));
      }
      // A cancellation is not an error and gets no alert. They changed their
      // mind; the switch simply stays where it was.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('settings.title')} />

      <Text variant="micro" color="tertiary" style={styles.groupLabel}>
        {t('settings.alerts')}
      </Text>
      <Card style={styles.group}>
        <ToggleRow
          icon="battery-half-outline"
          label={t('settings.lowBalance')}
          hint={t('settings.lowBalanceHint')}
          value={alerts.lowBalance}
          disabled={saveAlerts.isPending}
          onChange={(v) => setAlert('lowBalance', v)}
        />
        <Separator />
        <ToggleRow
          icon="alarm-outline"
          label={t('settings.expiry')}
          hint={t('settings.expiryHint')}
          value={alerts.expiry}
          disabled={saveAlerts.isPending}
          onChange={(v) => setAlert('expiry', v)}
        />
        <Separator />
        <ToggleRow
          icon="pricetag-outline"
          label={t('settings.promotions')}
          value={alerts.promotions}
          disabled={saveAlerts.isPending}
          onChange={(v) => setAlert('promotions', v)}
        />
        {saveAlerts.isError && (
          <Text variant="micro" color="danger" style={styles.hint}>
            {t('settings.alertsNotSaved')}
          </Text>
        )}
      </Card>

      <Text variant="micro" color="tertiary" style={styles.groupLabel}>
        {t('settings.preferences')}
      </Text>
      <Card style={styles.group}>
        <Card onPress={toggleLanguage} padded={false} style={styles.plain}>
          <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="language-outline" size={20} color={colors.text.secondary} />
            <Text variant="body" style={styles.flex}>
              {t('profile.language')}
            </Text>
            <Text variant="caption" color="tertiary">
              {i18n.language.startsWith('ar') ? 'العربية' : 'English'}
            </Text>
            <Ionicons
              name={isRTL ? 'chevron-back' : 'chevron-forward'}
              size={18}
              color={colors.text.tertiary}
            />
          </View>
        </Card>
      </Card>

      <Text variant="micro" color="tertiary" style={styles.groupLabel}>
        {t('settings.security')}
      </Text>
      <Card style={styles.group}>
        {/* Disabled with a reason rather than hidden. "Add a fingerprint in
            your phone's settings first" is something the customer can act on;
            a missing row teaches them nothing, and a switch that silently
            refuses to move teaches them the app is broken. */}
        <ToggleRow
          icon="finger-print-outline"
          label={t('settings.biometric')}
          hint={biometricHint(bio, t)}
          value={settings.biometricLock}
          disabled={busy || bio === null || !bio.usable}
          onChange={(v) => void toggleBiometric(v)}
        />
      </Card>

      <Text variant="micro" color="tertiary" align="center" style={styles.version}>
        {t('profile.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}
      </Text>
    </Screen>
  );
}

// The device copy uses its own names, because it predates the server field
// and renaming a stored key would silently reset everybody's preferences.
function deviceKeyFor(key: keyof AlertPreferences) {
  switch (key) {
    case 'lowBalance':
      return 'lowBalanceAlerts' as const;
    case 'expiry':
      return 'expiryAlerts' as const;
    default:
      return 'promotionAlerts' as const;
  }
}

function biometricHint(
  bio: BiometricCapability | null,
  t: (key: string) => string,
): string | undefined {
  if (bio === null) return undefined;
  if (!bio.hasHardware) return t('biometric.noHardware');
  if (!bio.isEnrolled) return t('biometric.notEnrolled');
  return t('biometric.lockHint');
}

function ToggleRow({
  icon,
  label,
  hint,
  value,
  onChange,
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  hint?: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const isRTL = useIsRTL();
  return (
    <View
      style={[
        styles.row,
        { flexDirection: isRTL ? 'row-reverse' : 'row' },
        disabled && styles.disabled,
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.text.secondary} />
      <View style={styles.flex}>
        <Text variant="body">{label}</Text>
        {hint ? (
          <Text variant="micro" color="tertiary" style={styles.hint}>
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: colors.bg.elevated, true: colors.brand.flame }}
        thumbColor={colors.text.primary}
      />
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  groupLabel: { marginTop: spacing.lg, marginBottom: spacing.xs, marginStart: spacing.xxs },
  group: { paddingVertical: spacing.xxs },
  plain: { borderWidth: 0, backgroundColor: 'transparent', borderRadius: 0 },
  row: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  hint: { marginTop: 2 },
  disabled: { opacity: 0.45 },
  separator: { height: 1, backgroundColor: colors.border.subtle },
  version: { marginTop: spacing.xxl },
});
