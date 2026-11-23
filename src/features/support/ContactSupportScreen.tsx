import { useState } from 'react';
import { Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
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

  /** { uri } to show it, { base64 } to send it. */
  const [shot, setShot] = useState<{ uri: string; base64: string } | null>(null);

  /**
   * Pick a screenshot, shrink it, keep it until the ticket is sent.
   *
   * Wider than the avatar's 192 pixels on purpose: the customer is attaching
   * this so somebody can READ what it says, and an error message at 192
   * pixels is a grey smudge. 1080 wide is a phone screenshot at its own size.
   *
   * No allowsEditing. A square crop is right for a face and wrong for a
   * screen — it would cut off the half of the error the customer meant to
   * show.
   */
  const pickScreenshot = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
    });
    if (picked.canceled) return;

    const shrunk = await ImageManipulator.manipulateAsync(
      picked.assets[0].uri,
      [{ resize: { width: 1080 } }],
      { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true },
    );
    if (!shrunk.base64) return;

    setShot({ uri: shrunk.uri, base64: shrunk.base64 });
  };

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
      screenshot: shot?.base64,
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

      {/* This had no onPress for weeks: an icon, a label, and nothing
          behind it at either end — support_tickets had no column for a file
          either. Both halves exist now. */}
      <Pressable
        style={styles.attach}
        accessibilityRole="button"
        accessibilityLabel={t('ticket.attach')}
        onPress={() => void pickScreenshot()}
      >
        <LinearGradient
          colors={['rgba(255,107,44,0.14)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.attachRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons
            name={shot ? 'checkmark-circle-outline' : 'image-outline'}
            size={20}
            color={colors.brand.flame}
          />
          <Text variant="caption" color="secondary">
            {shot ? t('ticket.attached') : t('ticket.attach')}
          </Text>
        </View>
      </Pressable>

      {/* Shown back, because an attachment you cannot see is one you cannot
          tell you picked the wrong one. */}
      {shot ? (
        <View style={[styles.shotRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Image source={{ uri: shot.uri }} style={styles.shot} resizeMode="cover" />
          <Pressable
            hitSlop={8}
            accessibilityRole="button"
            onPress={() => setShot(null)}
          >
            <Text variant="captionStrong" color="danger">
              {t('ticket.removeAttachment')}
            </Text>
          </Pressable>
        </View>
      ) : null}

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
  shotRow: {
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  shot: {
    width: 64,
    height: 96,
    borderRadius: radius.md,
    backgroundColor: colors.bg.raised,
  },
  attachRow: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  submit: { marginTop: spacing.xl },
});
