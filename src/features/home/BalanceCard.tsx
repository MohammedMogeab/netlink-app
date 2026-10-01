import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { ProgressRing, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { formatData, formatDataLabel, formatDate } from '../../shared/utils/format';
import type { Plan } from '../../types';

export interface BalanceCardProps {
  plan: Plan;
  onPressCode: () => void;
  /** Number of plans held, for the carousel dots. */
  planCount?: number;
  activeIndex?: number;
  /** Square off the bottom corners so an action slab can sit flush beneath. */
  flushBottom?: boolean;
}

export function BalanceCard({
  plan,
  onPressCode,
  planCount = 1,
  activeIndex = 0,
  flushBottom = false,
}: BalanceCardProps) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();

  const remaining = formatData(plan.dataRemainingMb);
  const ratio = plan.dataTotalMb > 0 ? plan.dataRemainingMb / plan.dataTotalMb : 0;
  const percent = Math.round(ratio * 100);
  const tone = ratio < 0.15 ? 'danger' : ratio < 0.3 ? 'warning' : 'brand';

  return (
    <View style={[styles.card, flushBottom && styles.cardFlush]}>
      {/* Warm bloom rising from the Buy Package slab beneath the card. */}
      <LinearGradient
        colors={[
          'transparent',
          'rgba(255,107,44,0.06)',
          'rgba(255,107,44,0.22)',
          'rgba(240,64,14,0.45)',
        ]}
        locations={[0.3, 0.6, 0.85, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.topRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={[styles.label, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="wifi" size={20} color={colors.text.primary} />
          <Text variant="body">{t('home.internetBalance')}</Text>
        </View>
        <Ionicons name="cellular" size={20} color={colors.text.primary} />
      </View>

      <View style={styles.hero}>
        <Text variant="display" align="center" style={styles.heroValue}>
          {remaining.value}
          <Text variant="h1"> {remaining.unit}</Text>
        </Text>
        <Text variant="body" color="secondary" align="center">
          {t('home.remaining', { total: formatDataLabel(plan.dataTotalMb) })}
        </Text>
      </View>

      <View style={[styles.metaRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <ProgressRing progress={ratio} label={`${percent}%`} size={72} tone={tone} />

        <View style={styles.divider} />

        <View style={styles.validity}>
          <Text variant="caption" color="secondary">
            {t('home.validUntil')}
          </Text>
          <Text variant="bodyStrong">{formatDate(plan.validUntil)}</Text>
        </View>

        <View style={styles.divider} />

        <Pressable
          onPress={onPressCode}
          accessibilityRole="button"
          accessibilityLabel={t('home.myCode')}
          style={styles.codeButton}
        >
          <View style={styles.codeIcon}>
            <Ionicons name="key" size={22} color={colors.text.primary} />
          </View>
          <Text variant="caption" color="secondary">
            {t('home.myCode')}
          </Text>
        </Pressable>
      </View>

      {planCount > 1 ? (
        <View style={styles.dots}>
          {Array.from({ length: planCount }).map((_, i) => (
            <View key={i} style={[styles.dot, i === activeIndex && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.xl,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    overflow: 'hidden',
    gap: spacing.md,
  },
  cardFlush: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderBottomWidth: 0,
  },
  topRow: { alignItems: 'center', justifyContent: 'space-between' },
  label: { alignItems: 'center', gap: spacing.xs },
  hero: { alignItems: 'center', gap: spacing.xxs, paddingVertical: spacing.xs },
  heroValue: { letterSpacing: -2 },
  metaRow: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  divider: { width: 1, height: 48, backgroundColor: colors.border.subtle },
  validity: { flex: 1, gap: 2, paddingHorizontal: spacing.sm },
  codeButton: { alignItems: 'center', gap: spacing.xxs, width: 64 },
  codeIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  dotActive: { backgroundColor: colors.text.primary },
});
