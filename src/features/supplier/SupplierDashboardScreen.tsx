import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button, Card, IconChip, Logo, Screen, StatusPill, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useDistributions, useInventory, useWallet } from '../../shared/data';
import { formatDataLabel, formatMoney, formatTime } from '../../shared/utils/format';

export function SupplierDashboardScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();

  const { data: distributions = [] } = useDistributions();
  const { data: inventory = [] } = useInventory();
  const { data: wallet } = useWallet();

  const walletBalance = wallet?.balance ?? { amount: 0, currency: 'YER' as const };
  const todaySales = distributions.length;
  const revenue = distributions.reduce((sum, d) => sum + d.retail.amount, 0);
  const cost = distributions.reduce((sum, d) => sum + d.cost.amount, 0);
  const profit = revenue - cost;

  return (
    <Screen scroll tabBarInset>
      <View style={[styles.topBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Logo size={32} />
        <StatusPill label={t('supplier.dashboard')} tone="brand" icon="briefcase" />
      </View>

      <Card style={styles.walletCard} padded={false}>
        <LinearGradient
          colors={['rgba(255,107,44,0.30)', 'rgba(240,64,14,0.06)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.walletInner}>
          <Text variant="caption" color="secondary">
            {t('supplier.walletBalance')}
          </Text>
          <Text variant="display" align="center">
            {formatMoney(walletBalance)}
          </Text>
          <Button
            label={t('supplier.topUp')}
            icon={<Ionicons name="add-circle-outline" size={20} color={colors.text.onBrand} />}
            onPress={() => navigation.navigate('TopUpWallet')}
            style={styles.topUp}
          />
        </View>
      </Card>

      <View style={[styles.statRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <StatCard
          icon="cart"
          label={t('supplier.todaySales')}
          value={String(todaySales)}
          tone="brand"
        />
        <StatCard
          icon="trending-up"
          label={t('supplier.todayProfit')}
          value={formatMoney({ amount: profit, currency: 'YER' })}
          tone="success"
        />
      </View>

      <View style={styles.actions}>
        <Button
          label={t('supplier.sendVoucher')}
          icon={<Ionicons name="send" size={20} color={colors.text.onBrand} />}
          onPress={() => navigation.navigate('SendVoucher')}
        />
        <Button
          label={t('supplier.buyInventory')}
          variant="secondary"
          icon={<Ionicons name="cube-outline" size={20} color={colors.text.primary} />}
          onPress={() => navigation.navigate('BuyInventory')}
        />
      </View>

      <View style={[styles.shortcuts, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Shortcut
          icon="people-outline"
          label={t('supplier.customers')}
          onPress={() => navigation.navigate('SupplierCustomers')}
        />
        <Shortcut
          icon="bar-chart-outline"
          label={t('supplier.reports')}
          onPress={() => navigation.navigate('SupplierReports')}
        />
        <Shortcut
          icon="person-add-outline"
          label={t('supplier.contacts')}
          onPress={() => navigation.navigate('SupplierContacts')}
        />
      </View>

      <Text variant="h3" style={styles.sectionTitle}>
        {t('supplier.inventory')}
      </Text>
      <View style={styles.list}>
        {inventory.map((item) => (
          <Card key={item.packageId}>
            <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <IconChip name="cube" tone={item.count < 10 ? 'warning' : 'brand'} solid />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{formatDataLabel(item.dataMb)}</Text>
                <Text variant="micro" color="tertiary">
                  {t('supplier.cost')} {formatMoney(item.wholesalePrice)} · {t('supplier.retail')}{' '}
                  {formatMoney(item.retailPrice)}
                </Text>
              </View>
              <View style={styles.countBox}>
                <Text variant="h3">{item.count}</Text>
                {item.count < 10 ? (
                  <StatusPill label={t('supplier.lowStock')} tone="warning" icon="alert-circle" />
                ) : null}
              </View>
            </View>
          </Card>
        ))}
      </View>

      <View style={[styles.sectionHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Text variant="h3">{t('supplier.salesHistory')}</Text>
        <Pressable onPress={() => navigation.navigate('SalesHistory')} hitSlop={8}>
          <Text variant="captionStrong" color="brand">
            {t('common.seeAll')}
          </Text>
        </Pressable>
      </View>
      <View style={styles.list}>
        {distributions.map((d) => (
          <Card key={d.id}>
            <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <IconChip
                name={d.channel === 'whatsapp' ? 'logo-whatsapp' : 'chatbubble'}
                tone={d.channel === 'whatsapp' ? 'success' : 'info'}
                solid
              />
              <View style={styles.flex}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {d.recipientName ?? d.recipientPhone}
                </Text>
                <Text variant="micro" color="tertiary">
                  {d.packageName} · {formatTime(d.sentAt)}
                </Text>
              </View>
              <View style={styles.countBox}>
                <Text variant="bodyStrong" color="success">
                  +{formatMoney({ amount: d.retail.amount - d.cost.amount, currency: 'YER' })}
                </Text>
                <StatusPill
                  label={d.redeemed ? t('supplier.redeemed') : t('supplier.sent')}
                  tone={d.redeemed ? 'success' : 'neutral'}
                  icon={d.redeemed ? 'checkmark-circle' : 'paper-plane'}
                />
              </View>
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

function Shortcut({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Card onPress={onPress} style={styles.shortcut} padded={false}>
      <View style={styles.shortcutInner}>
        <Ionicons name={icon} size={24} color={colors.text.primary} />
        <Text variant="micro" align="center" numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Card>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  tone: 'brand' | 'success';
}) {
  return (
    <Card style={styles.statCard}>
      <IconChip name={icon} tone={tone} size={36} />
      <Text variant="h2">{value}</Text>
      <Text variant="micro" color="tertiary">
        {label}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  walletCard: { marginTop: spacing.sm, overflow: 'hidden' },
  walletInner: { alignItems: 'center', gap: spacing.xxs, padding: spacing.lg },
  topUp: { marginTop: spacing.md, alignSelf: 'stretch' },
  statRow: { gap: spacing.xs, marginTop: spacing.md },
  statCard: { flex: 1, gap: spacing.xxs, alignItems: 'flex-start' },
  actions: { gap: spacing.sm, marginTop: spacing.lg },
  sectionTitle: { marginTop: spacing.xxl, marginBottom: spacing.sm },
  sectionHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xxl,
    marginBottom: spacing.sm,
  },
  shortcuts: { gap: spacing.xs, marginTop: spacing.sm },
  shortcut: { flex: 1, borderRadius: radius.lg },
  shortcutInner: { alignItems: 'center', gap: spacing.xxs, paddingVertical: spacing.md },
  list: { gap: spacing.xs },
  row: { alignItems: 'center', gap: spacing.sm },
  countBox: { alignItems: 'flex-end', gap: spacing.xxs },
});
