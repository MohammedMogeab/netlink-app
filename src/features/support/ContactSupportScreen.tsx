import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, fontFamily, radius, spacing, typography } from '../../theme';
import { Button, Card, EmptyState, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useCreateTicket } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import type { ApiFaq } from '../../shared/api';

const CATEGORIES = [
  { id: 'payment', icon: 'card-outline', labelKey: 'ticket.catPayment' },
  { id: 'connection', icon: 'wifi-outline', labelKey: 'ticket.catConnection' },
  { id: 'account', icon: 'person-outline', labelKey: 'ticket.catAccount' },
  { id: 'other', icon: 'ellipsis-horizontal', labelKey: 'ticket.catOther' },
] as const;

type CategoryId = (typeof CATEGORIES)[number]['id'];

/** Support ticket (SRS FR-HLP-03). */
export function ContactSupportScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();

  const createTicket = useCreateTicket();
  const messageFor = useErrorMessage();

  const [category, setCategory] = useState<CategoryId>('connection');
  const [message, setMessage] = useState('');

  /** The screen's categories and the API's differ by one name. */
  const API_CATEGORY: Record<CategoryId, ApiFaq['category']> = {
    payment: 'payment',
    connection: 'connecting',
    account: 'account',
    other: 'account',
  };

  const submit = () => {
    createTicket.mutate({
      subject: t(CATEGORIES.find((c) => c.id === category)!.labelKey),
      body: message.trim(),
      category: API_CATEGORY[category],
    });
  };

  if (createTicket.isSuccess) {
    return (
      <Screen scroll edges={['top']}>
        <ScreenHeader title={t('support.contactSupport')} />
        <EmptyState
          icon="checkmark-circle-outline"
          title={t('ticket.sent')}
          // The reference is what support asks for first, so lead with it.
          message={`${t('ticket.sentBody')}\n${createTicket.data.reference}`}
          actionLabel={t('common.close')}
          onAction={navigation.goBack}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('support.contactSupport')} />

      <Text variant="captionStrong" color="secondary" style={styles.label}>
        {t('ticket.category')}
      </Text>
      <View style={styles.grid}>
        {CATEGORIES.map((c) => {
          const active = c.id === category;
          return (
            <Pressable
              key={c.id}
              onPress={() => setCategory(c.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={[styles.category, active && styles.categoryActive]}
            >
              <Ionicons
                name={c.icon}
                size={22}
                color={active ? colors.brand.flame : colors.text.secondary}
              />
              <Text variant="captionStrong" color={active ? 'brand' : 'secondary'}>
                {t(c.labelKey)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text variant="captionStrong" color="secondary" style={styles.label}>
        {t('ticket.describe')}
      </Text>
      <Card style={styles.messageCard} padded={false}>
        <TextInput
          value={message}
          onChangeText={setMessage}
          multiline
          numberOfLines={6}
          placeholder={t('ticket.describeHint')}
          placeholderTextColor={colors.text.tertiary}
          textAlignVertical="top"
          style={[styles.message, { textAlign: isRTL ? 'right' : 'left' }]}
        />
      </Card>

      <Pressable style={styles.attach} accessibilityRole="button">
        <LinearGradient
          colors={['rgba(255,107,44,0.14)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.attachRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="image-outline" size={20} color={colors.brand.flame} />
          <Text variant="caption" color="secondary">
            {t('ticket.attach')}
          </Text>
        </View>
      </Pressable>

      {createTicket.error ? (
        <Text variant="caption" color="danger" align="center" style={styles.label}>
          {messageFor(createTicket.error)}
        </Text>
      ) : null}

      <Button
        label={t('ticket.submit')}
        onPress={submit}
        loading={createTicket.isPending}
        disabled={message.trim().length < 10}
        style={styles.submit}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { marginTop: spacing.lg, marginBottom: spacing.sm, marginStart: spacing.xxs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  category: {
    width: '48%',
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    gap: spacing.xxs,
  },
  categoryActive: { borderColor: colors.brand.flame, backgroundColor: colors.tint.brand },
  messageCard: { padding: spacing.md },
  message: {
    minHeight: 132,
    color: colors.text.primary,
    fontSize: typography.body.fontSize,
    fontFamily: fontFamily.regular,
    padding: 0,
  },
  attach: {
    marginTop: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border.medium,
    overflow: 'hidden',
  },
  attachRow: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  submit: { marginTop: spacing.xl },
});
