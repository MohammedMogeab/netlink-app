import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../../theme';
import {
  Button,
  Card,
  Input,
  Screen,
  ScreenHeader,
  StatusPill,
  SuccessCelebration,
  Text,
} from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import {
  useDistribute,
  useInventory,
  useQuote,
  useSupplierCustomers,
  useWallet,
} from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { formatDataLabel, formatMoney, toE164Yemen } from '../../shared/utils/format';
import { DataSlider } from '../packages/DataSlider';
import { ConfirmSaleSheet } from './ConfirmSaleSheet';
import type { Contact, Money } from '../../types';

type Channel = 'sms' | 'whatsapp';
/** `custom` means buy-on-demand rather than draw from stock. */
type Selection = { kind: 'stock'; packageId: string } | { kind: 'custom' };

/** 1–100 GB in 1 GB steps, same range the customer builder offers. */
const CUSTOM_SIZES = Array.from({ length: 100 }, (_, i) => (i + 1) * 1024);

/**
 * Sell a voucher to a walk-in customer.
 *
 * Two sources: stock the supplier already owns, or a custom size bought on
 * demand from their wallet — so an unusual request never costs them the sale.
 *
 * Delivery is server-side. The supplier's phone never opens WhatsApp or the
 * SMS composer: NetLink sends the message, which means the supplier does not
 * pay for it, there is no second confirmation step in another app, and
 * delivery can actually be tracked.
 */
export function SendVoucherScreen() {
  const { t } = useTranslation();
  const isRTL = useIsRTL();

  const { data: inventory = [] } = useInventory();
  const { data: wallet } = useWallet();
  const distribute = useDistribute();
  const quote = useQuote();
  const messageFor = useErrorMessage();

  const walletBalance = wallet?.balance ?? { amount: 0, currency: 'YER' as const };

  const [selection, setSelection] = useState<Selection | null>(null);
  const [customMb, setCustomMb] = useState(5120);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Contact | null>(null);
  const [manualPhone, setManualPhone] = useState('');
  const [channel, setChannel] = useState<Channel>('whatsapp');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Stock arrives asynchronously, so the default selection cannot be computed
  // at mount; settle on the first package once the list lands.
  useEffect(() => {
    if (!selection && inventory.length > 0) {
      setSelection({ kind: 'stock', packageId: inventory[0].packageId });
    }
  }, [selection, inventory]);

  /**
   * The people this supplier has already sold to, searched server-side. Device
   * address-book sync lives on the Contacts screen; here, recent customers are
   * both more useful and cheaper than asking for the contacts permission.
   */
  const { data: customers = [] } = useSupplierCustomers(query.trim() || undefined);
  const contacts: Contact[] = useMemo(
    () =>
      customers.map((c) => ({
        localId: c.id,
        displayName: c.name ?? c.phone,
        phoneE164: c.phone,
        isNetLinkUser: c.isNetLinkUser,
      })),
    [customers],
  );

  const recipient = selected?.phoneE164 ?? toE164Yemen(manualPhone);

  // Indicative until the server quotes it; `send` re-quotes and charges that.
  const customPrice: Money = useMemo(
    () => ({ amount: Math.round((customMb / 1024) * 350) * 100, currency: 'YER' }),
    [customMb],
  );

  const stockItem =
    selection?.kind === 'stock'
      ? inventory.find((i) => i.packageId === selection.packageId)
      : undefined;

  const isCustom = selection?.kind === 'custom';

  const dataMb = isCustom ? customMb : (stockItem?.dataMb ?? 0);
  const cost = isCustom ? customPrice : (stockItem?.wholesalePrice ?? customPrice);
  const retail = isCustom
    ? // Custom sales carry the same markup the catalogue uses.
      { amount: Math.round(customPrice.amount * 1.25), currency: customPrice.currency }
    : (stockItem?.retailPrice ?? customPrice);

  // Stock is already paid for; only a custom size has to come out of the wallet
  // at the moment of sale.
  const affordable = !isCustom || customPrice.amount <= walletBalance.amount;
  const canSend = recipient != null && affordable && selection != null;

  const sending = distribute.isPending || quote.isPending;

  /**
   * Hands the job to the backend, which issues the voucher and sends it. The
   * supplier's handset is never asked to open WhatsApp or the SMS composer —
   * that is the whole reason this moved server-side.
   *
   * A custom size is quoted first so the server prices it, then distributed
   * against that quote; stock goes straight out. Either way the server buys any
   * shortfall from the wallet inside the same call.
   */
  const send = async () => {
    if (!recipient || !selection) return;

    const recipients = [{ phone: recipient, name: selected?.displayName }];

    const body = isCustom
      ? { quoteId: (await quote.mutateAsync({ dataMb: customMb })).quoteId, recipients, channel }
      : { packageId: selection.packageId, recipients, channel };

    await distribute.mutateAsync(body);

    setConfirming(false);
    setSentTo(selected?.displayName ?? recipient);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const reset = () => {
    setSentTo(null);
    setSelected(null);
    setManualPhone('');
    setQuery('');
  };

  if (sentTo) {
    return (
      <Screen scroll tabBarInset edges={['top']}>
        <ScreenHeader title={t('supplier.sendVoucher')} showBack={false} />
        <SuccessCelebration
          title={t('supplier.sentTitle')}
          message={t('supplier.sentBody', {
            name: sentTo,
            channel: t(`supplier.${channel}`),
          })}
          actionLabel={t('supplier.sendAnother')}
          onAction={reset}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll tabBarInset edges={['top']}>
      <ScreenHeader title={t('supplier.sendVoucher')} showBack={false} />

      <Text variant="h3" style={styles.sectionTitle}>
        {t('checkout.package')}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.chipScroll}
      >
        {inventory.map((item) => {
          const active = selection?.kind === 'stock' && item.packageId === selection.packageId;
          const empty = item.count === 0;
          return (
            <Pressable
              key={item.packageId}
              onPress={() => {
                void Haptics.selectionAsync();
                setSelection({ kind: 'stock', packageId: item.packageId });
              }}
              disabled={empty}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled: empty }}
              style={[styles.chip, active && styles.chipActive, empty && styles.chipEmpty]}
            >
              <Text variant="captionStrong" color={active ? 'onBrand' : 'secondary'}>
                {formatDataLabel(item.dataMb)}
              </Text>
              <Text variant="micro" color={active ? 'onBrand' : 'tertiary'}>
                {empty ? t('supplier.outOfStock') : `×${item.count}`}
              </Text>
            </Pressable>
          );
        })}

        {/* Buy-on-demand, so an unusual request never costs the supplier a sale. */}
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            setSelection({ kind: 'custom' });
          }}
          accessibilityRole="radio"
          accessibilityState={{ selected: isCustom }}
          style={[styles.chip, isCustom && styles.chipActive]}
        >
          <Ionicons
            name="options"
            size={18}
            color={isCustom ? colors.text.onBrand : colors.text.secondary}
          />
          <Text
            variant="micro"
            color={isCustom ? 'onBrand' : 'tertiary'}
          >
            {t('supplier.custom')}
          </Text>
        </Pressable>
      </ScrollView>

      {isCustom ? (
        <Card style={styles.customCard}>
          <Text variant="captionStrong" color="secondary">
            {t('supplier.customSize')}
          </Text>
          <DataSlider choices={CUSTOM_SIZES} value={customMb} onChange={setCustomMb} />

          <View style={[styles.priceRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Text variant="caption" color="secondary" style={styles.flex}>
              {t('supplier.chargedToWallet')}
            </Text>
            <Text variant="bodyStrong" color={affordable ? 'primary' : 'danger'}>
              {formatMoney(customPrice)}
            </Text>
          </View>

          {!affordable ? (
            <Text variant="micro" color="danger">
              {t('supplier.insufficientBalance')}
            </Text>
          ) : null}
        </Card>
      ) : null}

      <Text variant="h3" style={styles.sectionTitle}>
        {t('supplier.selectCustomer')}
      </Text>
      <Input
        icon="search-outline"
        placeholder={t('common.search')}
        value={query}
        onChangeText={setQuery}
      />

      <View style={styles.list}>
        {contacts.slice(0, 4).map((c) => {
          const active = selected?.localId === c.localId;
          return (
            <Card
              key={c.localId}
              onPress={() => {
                setSelected(active ? null : c);
                setManualPhone('');
              }}
              style={active ? styles.selectedCard : undefined}
              accessibilityLabel={c.displayName}
            >
              <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <View style={styles.avatar}>
                  <Text variant="captionStrong">{c.displayName.charAt(0)}</Text>
                </View>
                <View style={styles.flex}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {c.displayName}
                  </Text>
                  <Text variant="micro" color="tertiary">
                    {c.phoneE164}
                  </Text>
                </View>
                {c.isNetLinkUser ? (
                  <StatusPill label="NetLink" tone="brand" icon="checkmark-circle" />
                ) : null}
                <Ionicons
                  name={active ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={active ? colors.brand.flame : colors.text.tertiary}
                />
              </View>
            </Card>
          );
        })}
      </View>

      <Text variant="micro" color="tertiary" style={styles.orLabel}>
        {t('supplier.enterNumber')}
      </Text>
      <Input
        icon="call-outline"
        placeholder="+967 7XX XXX XXX"
        value={manualPhone}
        onChangeText={(v) => {
          setManualPhone(v);
          setSelected(null);
        }}
        keyboardType="phone-pad"
      />

      <Text variant="h3" style={styles.sectionTitle}>
        {t('supplier.sendVia')}
      </Text>
      <View style={[styles.channelRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {(['whatsapp', 'sms'] as const).map((ch) => {
          const active = channel === ch;
          return (
            <Pressable
              key={ch}
              onPress={() => setChannel(ch)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={[styles.channel, active && styles.channelActive]}
            >
              <Ionicons
                name={ch === 'whatsapp' ? 'logo-whatsapp' : 'chatbubble-outline'}
                size={24}
                color={active ? colors.brand.flame : colors.text.secondary}
              />
              <Text variant="captionStrong" color={active ? 'brand' : 'secondary'}>
                {t(`supplier.${ch}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text variant="micro" color="tertiary" align="center" style={styles.deliveryNote}>
        {t('supplier.deliveryNote')}
      </Text>

      <Button
        label={t('supplier.send')}
        icon={<Ionicons name="send" size={20} color={colors.text.onBrand} />}
        onPress={() => setConfirming(true)}
        disabled={!canSend}
        style={styles.send}
      />

      {distribute.error || quote.error ? (
        <Text variant="caption" color="danger" align="center" style={styles.sendError}>
          {messageFor(distribute.error ?? quote.error)}
        </Text>
      ) : null}

      {recipient ? (
        <ConfirmSaleSheet
          visible={confirming}
          isCustom={isCustom}
          dataMb={dataMb}
          cost={cost}
          retail={retail}
          walletBalance={walletBalance}
          stockLeft={stockItem?.count}
          recipientName={selected?.displayName ?? recipient}
          recipientPhone={recipient}
          channel={channel}
          sending={sending}
          // Failures surface on the screen behind, so the sheet closes and the
          // supplier can see why rather than staring at a stuck spinner.
          onConfirm={() => void send().catch(() => setConfirming(false))}
          onClose={() => setConfirming(false)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sectionTitle: { marginTop: spacing.lg, marginBottom: spacing.sm },
  chipScroll: { flexGrow: 0 },
  chipRow: { gap: spacing.xs, paddingVertical: spacing.xxs },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    minWidth: 80,
  },
  chipActive: { backgroundColor: colors.brand.flame, borderColor: colors.brand.flame },
  chipEmpty: { opacity: 0.45 },
  customCard: { marginTop: spacing.sm, gap: spacing.sm },
  priceRow: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  list: { gap: spacing.xs, marginTop: spacing.sm },
  selectedCard: { borderColor: colors.brand.flame },
  row: { alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orLabel: { marginTop: spacing.md, marginBottom: spacing.xs, textAlign: 'center' },
  channelRow: { gap: spacing.xs },
  channel: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    gap: spacing.xxs,
  },
  channelActive: { borderColor: colors.brand.flame, backgroundColor: colors.tint.brand },
  deliveryNote: { marginTop: spacing.md },
  sendError: { marginTop: spacing.sm },
  send: { marginTop: spacing.sm },
});
