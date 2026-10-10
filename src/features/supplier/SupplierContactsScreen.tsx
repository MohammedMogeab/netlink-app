import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  ErrorState,
  Skeleton,
  Screen,
  ScreenHeader,
  StatusPill,
  Text,
} from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useSyncContacts } from '../../shared/data';
import { requestAccess as requestContactsAccess } from '../../shared/contacts/contacts';
import type { Contact } from '../../types';

/**
 * Supplier contact list.
 *
 * The riskiest screen in the app: both stores scrutinise contact access, and a
 * rejection here blocks the whole release. The rules it has to keep (SRS
 * FR-CON-01..10):
 *
 *   · permission is requested only when the supplier chooses to use it, never
 *     at launch or during onboarding
 *   · only name and phone number are read — no emails, addresses or photos
 *   · matching happens on device; nothing but salted hashes may ever be sent
 *   · the feature stays fully usable without permission, by typing a number
 *   · access is revocable in-app, and revoking deletes what was stored
 */
export function SupplierContactsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();

  // Starts denied by design: nothing is read until the supplier opts in.
  const [granted, setGranted] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [query, setQuery] = useState('');
  const [confirmingRevoke, setConfirmingRevoke] = useState(false);

  // The address book, read on this device and never uploaded. The server only
  // ever sees SHA-256 digests — see shared/contacts/contacts.ts.
  const sync = useSyncContacts();

  const results: Contact[] = useMemo(() => {
    if (!granted) return [];
    const q = query.trim().toLowerCase();
    return (sync.data ?? [])
      .filter(
        (c) =>
          q === '' ||
          c.displayName.toLowerCase().includes(q) ||
          c.phoneE164.includes(q),
      )
      .map((c) => ({
        localId: c.id,
        displayName: c.displayName,
        phoneE164: c.phoneE164,
        isNetLinkUser: c.isNetLinkUser,
      }));
  }, [granted, query, sync.data]);

  /**
   * The prompt happens here and only here — on a tap, after the card above
   * has explained why. A system dialog with no context is the one people
   * deny, and on a second denial there is no way to ask again.
   */
  const requestAccess = async () => {
    const outcome = await requestContactsAccess();
    if (outcome === 'granted') {
      setGranted(true);
      sync.mutate();
      return;
    }
    // Denied-for-good: the only route left is the phone's settings app, so
    // say that instead of leaving a button that now does nothing.
    setBlocked(outcome === 'unavailable');
  };

  /**
   * Revoking clears what is on screen.
   *
   * Nothing was stored — the hashes are built, sent and dropped — so there is
   * no file to delete. What this undoes is the app holding the address book
   * in memory, and it stops the list being shown. The phone's own permission
   * is revoked in its settings, which the message says.
   */
  const revoke = () => {
    setGranted(false);
    setQuery('');
    setConfirmingRevoke(false);
    sync.reset();
  };

  if (!granted) {
    return (
      <Screen scroll tabBarInset edges={['top']}>
        <ScreenHeader title={t('supplier.contacts')} />

        <Card style={styles.explainer}>
          <View style={styles.explainerInner}>
            <View style={styles.iconRing}>
              <Ionicons name="people" size={32} color={colors.brand.flame} />
            </View>

            <Text variant="h3" align="center">
              {t('supplier.contactsPermissionTitle')}
            </Text>
            <Text variant="caption" color="secondary" align="center" style={styles.explainerBody}>
              {t('supplier.contactsPermissionBody')}
            </Text>

            {blocked && (
              <Text variant="caption" color="danger" align="center" style={styles.explainerBody}>
                {t('supplier.contactsBlocked')}
              </Text>
            )}

            <View style={styles.actions}>
              <Button
                label={t('supplier.contactsAllow')}
                onPress={() => void requestAccess()}
                loading={sync.isPending}
                disabled={blocked}
              />
              {/* The feature must work without permission, so this is a real
                  path, not a dismissal. */}
              <Button
                label={t('supplier.contactsSkip')}
                variant="secondary"
                onPress={() => navigation.navigate('SendVoucher')}
              />
            </View>
          </View>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen scroll tabBarInset edges={['top']}>
      <ScreenHeader title={t('supplier.contacts')} />

      <View style={styles.search}>
        <Input
          icon="search-outline"
          placeholder={t('supplier.searchContacts')}
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <Text variant="micro" color="tertiary" style={styles.count}>
        {t('supplier.contactsSynced', { count: results.length })}
      </Text>

      {sync.isPending && <Skeleton />}

      {sync.isError && (
        <ErrorState message={t('supplier.contactsFailed')} onRetry={() => sync.mutate()} />
      )}

      {!sync.isPending && !sync.isError && results.length === 0 ? (
        <EmptyState icon="person-outline" title={t('supplier.noContactsMatched')} />
      ) : (
        <View style={styles.list}>
          {results.map((contact) => (
            <ContactRow
              key={contact.localId}
              contact={contact}
              onPress={() => navigation.navigate('SendVoucher')}
            />
          ))}
        </View>
      )}

      <Button
        label={t('supplier.revokeAccess')}
        variant="secondary"
        icon={<Ionicons name="close-circle-outline" size={20} color={colors.status.danger} />}
        onPress={() => setConfirmingRevoke(true)}
        style={styles.revoke}
      />

      <ConfirmDialog
        visible={confirmingRevoke}
        icon="close-circle-outline"
        destructive
        title={t('supplier.revokeAccess')}
        message={t('supplier.revokeBody')}
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmingRevoke(false)}
        onConfirm={revoke}
      />
    </Screen>
  );
}

function ContactRow({ contact, onPress }: { contact: Contact; onPress: () => void }) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();

  return (
    <Card onPress={onPress} accessibilityLabel={contact.displayName}>
      <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={styles.avatar}>
          <Text variant="captionStrong">{contact.displayName.charAt(0)}</Text>
        </View>

        <View style={styles.text}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {contact.displayName}
          </Text>
          <Text variant="micro" color="tertiary">
            {contact.phoneE164}
          </Text>
        </View>

        {contact.isNetLinkUser ? (
          <StatusPill label={t('supplier.netlinkCustomer')} tone="brand" icon="checkmark-circle" />
        ) : null}

        <Ionicons
          name={isRTL ? 'chevron-back' : 'chevron-forward'}
          size={18}
          color={colors.text.tertiary}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  explainer: { marginTop: spacing.xl },
  explainerInner: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  iconRing: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  explainerBody: { maxWidth: 300 },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.lg },
  search: { marginVertical: spacing.md },
  count: { marginBottom: spacing.sm, marginStart: spacing.xxs },
  list: { gap: spacing.xs },
  row: { alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  revoke: { marginTop: spacing.xl },
});
