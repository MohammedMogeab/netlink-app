import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, spacing } from '../../theme';
import { Button, Card, IconChip, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useDistributions, useWallet } from '../../shared/data';
import { formatMoney, formatTime } from '../../shared/utils/format';

export function SupplierWalletScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();

  const { data: distributions = [] } = useDistributions();
  const { data: wallet } = useWallet();
  const walletBalance = wallet?.balance ?? { amount: 0, currency: 'YER' as const };

  return (
    <Screen scroll tabBarInset edges={['top']}>
      <ScreenHeader title={t('supplier.wallet')} showBack={false} />

      <Card style={styles.card} padded={false}>
        <LinearGradient
          colors={['rgba(255,107,44,0.30)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.inner}>
          <Text variant="caption" color="secondary">
            {t('supplier.walletBalance')}
          </Text>
          <Text variant="display">{formatMoney(walletBalance)}</Text>
          <Text variant="micro" color="tertiary">
            {t('common.lastUpdated', { time: formatTime(new Date().toISOString()) })}
          </Text>
          <Button
            label={t('supplier.topUp')}
            icon={<Ionicons name="add-circle-outline" size={20} color={colors.text.onBrand} />}
            onPress={() => navigation.navigate('TopUpWallet')}
            style={styles.topUp}
          />
        </View>
      </Card>

      <Text variant="h3" style={styles.sectionTitle}>
        {t('activity.transactions')}
      </Text>

      <View style={styles.list}>
        {distributions.map((d) => (
          <Card key={d.id}>
            <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <IconChip name="remove-circle" tone="danger" solid />
              <View style={styles.flex}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {d.packageName}
                </Text>
                <Text variant="micro" color="tertiary">
                  {d.recipientName ?? d.recipientPhone} · {formatTime(d.sentAt)}
                </Text>
              </View>
              <Text variant="bodyStrong" color="danger">
                -{formatMoney(d.cost)}
              </Text>
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { marginTop: spacing.md, overflow: 'hidden' },
  inner: { alignItems: 'center', gap: spacing.xxs, padding: spacing.xl },
  topUp: { marginTop: spacing.md, alignSelf: 'stretch' },
  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.sm },
  list: { gap: spacing.xs },
  row: { alignItems: 'center', gap: spacing.sm },
});
