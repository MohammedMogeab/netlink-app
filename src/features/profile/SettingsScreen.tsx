import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import Constants from 'expo-constants';
import { colors, spacing } from '../../theme';
import { Card, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import type { Language } from '../../shared/i18n';

/** App preferences (SRS FR-PRF-05). Dark-only by design, so no theme toggle. */
export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const isRTL = useIsRTL();

  const [push, setPush] = useState(true);
  const [lowBalance, setLowBalance] = useState(true);
  const [expiry, setExpiry] = useState(true);
  const [promotions, setPromotions] = useState(false);
  const [biometric, setBiometric] = useState(false);

  const toggleLanguage = () => {
    const next: Language = i18n.language.startsWith('ar') ? 'en' : 'ar';
    void i18n.changeLanguage(next);
  };

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('settings.title')} />

      <Text variant="micro" color="tertiary" style={styles.groupLabel}>
        {t('settings.alerts')}
      </Text>
      <Card style={styles.group}>
        <ToggleRow
          icon="notifications-outline"
          label={t('settings.pushNotifications')}
          value={push}
          onChange={setPush}
        />
        <Separator />
        {/* Sub-toggles are meaningless with push off, so they follow it. */}
        <ToggleRow
          icon="battery-half-outline"
          label={t('settings.lowBalance')}
          value={push && lowBalance}
          disabled={!push}
          onChange={setLowBalance}
        />
        <Separator />
        <ToggleRow
          icon="alarm-outline"
          label={t('settings.expiry')}
          value={push && expiry}
          disabled={!push}
          onChange={setExpiry}
        />
        <Separator />
        <ToggleRow
          icon="pricetag-outline"
          label={t('settings.promotions')}
          value={push && promotions}
          disabled={!push}
          onChange={setPromotions}
        />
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
        <ToggleRow
          icon="finger-print-outline"
          label={t('settings.biometric')}
          value={biometric}
          onChange={setBiometric}
        />
      </Card>

      <Text variant="micro" color="tertiary" align="center" style={styles.version}>
        {t('profile.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}
      </Text>
    </Screen>
  );
}

function ToggleRow({
  icon,
  label,
  value,
  onChange,
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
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
      <Text variant="body" style={styles.flex}>
        {label}
      </Text>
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
  disabled: { opacity: 0.45 },
  separator: { height: 1, backgroundColor: colors.border.subtle },
  version: { marginTop: spacing.xxl },
});
