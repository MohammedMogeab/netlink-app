import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import { Button, Card, ConfirmDialog, Input, Screen, ScreenHeader, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useSession } from '../../shared/store/session';
import {
  useLogout,
  useRemovePhoto,
  useRequestDeletion,
  useSetPhoto,
  useUpdateProfile,
} from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';

/**
 * Account details (SRS FR-PRF-02).
 *
 * Phone is read-only here: changing it re-identifies the account and has to go
 * through OTP, so it is not a field you can quietly edit.
 */
export function EditProfileScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const user = useSession((s) => s.user);

  const updateProfile = useUpdateProfile();
  const requestDeletion = useRequestDeletion();
  const logout = useLogout();
  const messageFor = useErrorMessage();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const setPhoto = useSetPhoto();
  const removePhoto = useRemovePhoto();

  /**
   * Pick a photo, shrink it on the phone, send it.
   *
   * The resize is the whole reason this is fast. A camera produces three to
   * eight megabytes; the server wants 192x192, which is about six kilobytes.
   * Uploading the original would be the difference between finishing and
   * timing out twice on a weak connection, and the server would throw away
   * everything above 192 pixels anyway.
   *
   * allowsEditing gives the square crop, so the circle on this screen never
   * cuts somebody's face off.
   */
  const pickPhoto = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (picked.canceled) return;

    const shrunk = await ImageManipulator.manipulateAsync(
      picked.assets[0].uri,
      [{ resize: { width: 192, height: 192 } }],
      { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG, base64: true },
    );
    if (!shrunk.base64) return;

    setPhoto.mutate(shrunk.base64);
  };

  const initials = user?.fullName
    .split(' ')
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('');

  const save = () => {
    updateProfile.mutate(
      { fullName: fullName.trim(), email: email.trim() || undefined },
      { onSuccess: () => navigation.goBack() },
    );
  };


  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('profile.myAccount')} />

      <View style={styles.avatarBlock}>
        {user?.avatarUrl ? (
          // A data URI from GET /me, so it is already in hand — no second
          // request, and it renders with no network at all.
          <Image source={{ uri: user.avatarUrl }} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={styles.avatar}>
            <Text variant="h1">{initials}</Text>
          </View>
        )}

        <View style={styles.avatarActions}>
          <Pressable
            hitSlop={8}
            accessibilityRole="button"
            onPress={() => void pickPhoto()}
            disabled={setPhoto.isPending}
          >
            <Text variant="captionStrong" color="brand">
              {setPhoto.isPending ? t('common.loading') : t('account.changePhoto')}
            </Text>
          </Pressable>

          {user?.avatarUrl ? (
            <Pressable
              hitSlop={8}
              accessibilityRole="button"
              onPress={() => removePhoto.mutate()}
              disabled={removePhoto.isPending}
            >
              <Text variant="captionStrong" color="danger">
                {t('common.remove')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.form}>
        <Input
          icon="person-outline"
          label={t('auth.fullName')}
          value={fullName}
          onChangeText={setFullName}
          textContentType="name"
        />
        <Input
          icon="mail-outline"
          label={t('auth.email')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          textContentType="emailAddress"
        />

        <View>
          <Text variant="caption" color="secondary" style={styles.label}>
            {t('auth.phone')}
          </Text>
          <Card style={styles.lockedField}>
            <View style={[styles.lockedRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Ionicons name="call-outline" size={20} color={colors.text.tertiary} />
              <Text variant="body" color="secondary" style={styles.flex}>
                {user?.phone}
              </Text>
              <Ionicons name="lock-closed" size={16} color={colors.text.tertiary} />
            </View>
          </Card>
          <Text variant="micro" color="tertiary" style={styles.note}>
            {t('account.phoneNote')}
          </Text>
        </View>

        {updateProfile.error ? (
          <Text variant="caption" color="danger" align="center" style={styles.note}>
            {messageFor(updateProfile.error)}
          </Text>
        ) : null}

        <Button
          label={t('account.save')}
          onPress={save}
          loading={updateProfile.isPending}
          style={styles.save}
        />
      </View>

      <Text variant="micro" color="tertiary" style={styles.groupLabel}>
        {t('account.dangerZone')}
      </Text>
      <Card style={styles.danger}>
        <Text variant="caption" color="secondary">
          {t('account.deleteBody')}
        </Text>
        <Button
          label={t('profile.deleteAccount')}
          variant="secondary"
          icon={<Ionicons name="trash-outline" size={20} color={colors.status.danger} />}
          onPress={() => setConfirmingDelete(true)}
          style={styles.deleteButton}
        />
      </Card>

      {/* Required by both app stores (SRS FR-PRF-07), so it ships from day one. */}
      <ConfirmDialog
        visible={confirmingDelete}
        icon="trash-outline"
        destructive
        title={t('profile.deleteAccount')}
        message={t('account.deleteBody')}
        confirmLabel={t('account.deleteConfirm')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmingDelete(false)}
        // Opens a 30-day window rather than deleting outright, then signs out.
        // Signing back in during that window cancels it.
        onConfirm={() =>
          requestDeletion.mutate(undefined, {
            onSettled: () => {
              setConfirmingDelete(false);
              logout.mutate();
            },
          })
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  avatarBlock: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  avatarActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    borderWidth: 2,
    borderColor: colors.brand.flame,
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: { gap: spacing.md },
  label: { marginBottom: spacing.xs, marginStart: spacing.xxs },
  lockedField: { backgroundColor: colors.bg.raised },
  lockedRow: { alignItems: 'center', gap: spacing.sm },
  note: { marginTop: spacing.xs, marginStart: spacing.xxs },
  save: { marginTop: spacing.xs },
  groupLabel: { marginTop: spacing.xxl, marginBottom: spacing.xs, marginStart: spacing.xxs },
  danger: { gap: spacing.md, borderColor: 'rgba(239,68,68,0.3)' },
  deleteButton: { alignSelf: 'stretch' },
});
