import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, control, fontFamily, radius, spacing, typography } from '../../theme';
import { Button, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useCodeAvailability, useQuote } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { formatData, formatMoney } from '../../shared/utils/format';
import { DataSlider } from './DataSlider';
import type { Money, Package } from '../../types';

/**
 * 1–100 GB in 1 GB steps. A custom package is priced by the server, so unlike
 * the fixed catalogue it can be any size the customer asks for.
 */
const DATA_CHOICES = Array.from({ length: 100 }, (_, i) => (i + 1) * 1024);
const VALIDITY_CHOICES = [1, 7, 30, 90];

/** Every voucher issued by NetLink carries this prefix. */
const CODE_PREFIX = 'NL';
const CODE_MIN = 4;
const CODE_MAX = 10;

/**
 * Build-your-own package, presented as a bottom sheet.
 *
 * Data and validity map to real columns on the packages table
 * (`data_limit_bytes`, `validity_seconds`). The code becomes the card's
 * `username`, which is what the customer types at the hotspot login.
 */
export function CustomPackageScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();

  const [dataMb, setDataMb] = useState(5120);
  const [validityDays, setValidityDays] = useState(7);
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);


  const codeValid = new RegExp(`^[A-Z0-9]{${CODE_MIN},${CODE_MAX}}$`).test(code);
  const fullCode = `${CODE_PREFIX}${code}`;

  const quote = useQuote();
  const messageFor = useErrorMessage();
  // Debounced so dragging the slider does not fire a request per frame.
  const [debouncedCode, setDebouncedCode] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedCode(codeValid ? fullCode : ''), 400);
    return () => clearTimeout(timer);
  }, [fullCode, codeValid]);

  const availability = useCodeAvailability(debouncedCode);
  const codeTaken = availability.data?.available === false;
  const showCodeError = codeTouched && code.length > 0 && (!codeValid || codeTaken);

  /**
   * Indicative only, and shown as such while the real quote loads. Pricing is
   * the server's decision (SRS FR-CUR-01) — `buy` will not proceed on this
   * number, it re-quotes and carries the returned `quoteId` into checkout.
   */
  const estimate: Money = useMemo(() => {
    const perGb = 350;
    const gb = dataMb / 1024;
    const durationFactor = 1 + Math.log2(validityDays + 1) * 0.12;
    const yer = Math.round((gb * perGb * durationFactor) / 50) * 50;
    return { amount: yer * 100, currency: 'YER' };
  }, [dataMb, validityDays]);

  const price = quote.data?.unitPrice ?? estimate;

  const buy = () => {
    quote.mutate(
      { dataMb, validityDays, desiredCode: fullCode },
      {
        onSuccess: (result) => {
          const pkg: Package = {
            id: `custom_${dataMb}_${validityDays}`,
            name: fullCode,
            dataMb,
            validityDays,
            price: result.unitPrice,
            iconType: 'power',
          };
          navigation.navigate('Checkout', { pkg, quoteId: result.quoteId });
        },
      },
    );
  };

  const selected = formatData(dataMb);

  return (
    <View style={styles.root}>
      {/* Tapping outside dismisses, as a sheet should. */}
      <Pressable style={styles.scrim} onPress={navigation.goBack} accessibilityRole="button" />

      {/*
        The keyboard used to sit on top of the sheet.

        "اختر رمزك" is the last field, just above the pinned footer, so when
        the keyboard opened it covered the input, the hint underneath it and
        the price — and nothing moved. The customer was typing their access
        code blind, with the preview of that code hidden behind the keys.

        height, not padding, on Android: the sheet is bottom-anchored inside a
        transparentModal, and padding pushes content down inside a container
        that has not shrunk, which moves the field further under the keyboard
        rather than out from under it. iOS wants padding for the same reason
        reversed — there the view is resized for us.
      */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.sheetWrap}
      >
        <SafeAreaView edges={['bottom']}>
          <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.titleBlock}>
            <Text variant="h2" align="center">
              {t('packages.customTitle')}
            </Text>
            <Text variant="caption" color="secondary" align="center">
              {t('packages.customSubtitle')}
            </Text>
          </View>

          {/*
            keyboardShouldPersistTaps, or the first tap on anything while the
            keyboard is open is swallowed to dismiss it. Changing the duration
            after typing a code would need two taps, and the first one would
            look like the button not working.
          */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {/* ---- Data ---- */}
            <Text variant="captionStrong" color="secondary" style={styles.label}>
              {t('packages.chooseData')}
            </Text>
            <View style={styles.sliderWrap}>
              <DataSlider choices={DATA_CHOICES} value={dataMb} onChange={setDataMb} />
            </View>

            {/* ---- Validity ---- */}
            <Text variant="captionStrong" color="secondary" style={styles.label}>
              {t('packages.chooseValidity')}
            </Text>
            <View style={[styles.segment, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {VALIDITY_CHOICES.map((days) => {
                const active = days === validityDays;
                return (
                  <Pressable
                    key={days}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setValidityDays(days);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={styles.segmentItem}
                  >
                    {active ? (
                      <LinearGradient
                        colors={[...colors.brand.gradientSoft]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFill}
                      />
                    ) : null}
                    <Text variant="bodyStrong" color={active ? 'onBrand' : 'secondary'}>
                      {days}
                    </Text>
                    <Text variant="micro" color={active ? 'onBrand' : 'tertiary'}>
                      {days === 1 ? t('packages.daySingular') : t('packages.dayUnit')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* ---- Custom code ---- */}
            <Text variant="captionStrong" color="secondary" style={styles.label}>
              {t('packages.chooseCode')}
            </Text>

            {/*
              Always left-to-right, even in Arabic.

              This mirrored with the rest of the screen, and the result was a
              field that contradicted the line underneath it. The NL badge
              moved to the right edge and the typed part sat to its left, so
              the customer read

                  NNNNNKBB  NL

              while the preview below said NLNNNNNKBB. Two different strings
              for one code, on one screen, and the one they were typing into
              was the wrong one.

              A code is an identifier, not prose. NL is a fixed prefix of a
              Latin string and has to come first on the screen because it
              comes first in the code — the same reason the transaction
              reference is pinned LTR.
            */}
            <View
              style={[
                styles.codeField,
                showCodeError && styles.codeFieldError,
              ]}
            >
              <View style={styles.prefix}>
                <Text variant="bodyStrong" color="onBrand">
                  {CODE_PREFIX}
                </Text>
              </View>
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_MAX))}
                onBlur={() => setCodeTouched(true)}
                placeholder={t('packages.codePlaceholder')}
                placeholderTextColor={colors.text.tertiary}
                autoCapitalize="characters"
                autoCorrect={false}
                // textAlign and writingDirection both, because textAlign
                // alone still lets the paragraph direction flip under an RTL
                // locale and the caret start on the wrong side.
                style={[styles.codeInput, styles.codeInputLTR]}
              />
            </View>

            <Text
              variant="micro"
              color={showCodeError ? 'danger' : 'tertiary'}
              style={styles.hint}
            >
              {showCodeError
                ? codeTaken
                  ? t('errors.CODE_TAKEN')
                  : t('packages.codeInvalid')
                : t('packages.codeHint')}
            </Text>

            {/* The server proposes free alternatives when a code is taken —
                tapping one is faster than the user inventing another. */}
            {codeTaken && availability.data?.suggestions.length ? (
              <View style={[styles.suggestions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {availability.data.suggestions.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => {
                      setCode(s.replace(CODE_PREFIX, ''));
                      void Haptics.selectionAsync();
                    }}
                    style={styles.suggestion}
                    accessibilityRole="button"
                  >
                    <Text variant="micro" color="brand">
                      {s}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {codeValid && !codeTaken ? (
              <View style={styles.codePreview}>
                <Ionicons name="key" size={14} color={colors.brand.flame} />
                <Text variant="micro" color="secondary">
                  {t('packages.codePreview')}{' '}
                  <Text variant="micro" color="brand">
                    {CODE_PREFIX}
                    {code}
                  </Text>
                </Text>
              </View>
            ) : null}
          </ScrollView>

          {/* ---- Price + action, pinned ---- */}
          <View style={styles.footer}>
            <View style={[styles.priceRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View>
                <Text variant="micro" color="tertiary">
                  {t('packages.yourPrice')}
                </Text>
                <Text variant="h1" color="brand">
                  {formatMoney(price)}
                </Text>
              </View>
              <Text variant="micro" color="tertiary" style={styles.summary}>
                {selected.value} {selected.unit} ·{' '}
                {validityDays === 1
                  ? t('packages.oneDay')
                  : t('packages.days', { count: validityDays })}
              </Text>
            </View>

            {quote.error ? (
              <Text variant="micro" color="danger" align="center" style={styles.hint}>
                {messageFor(quote.error)}
              </Text>
            ) : null}

            <Button
              label={t('common.continue')}
              onPress={buy}
              loading={quote.isPending}
              disabled={!codeValid || codeTaken}
            />
          </View>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg.overlay,
  },
  sheetWrap: { maxHeight: '92%' },
  sheet: {
    backgroundColor: colors.bg.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.border.medium,
    paddingBottom: spacing.md,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border.medium,
    alignSelf: 'center',
    marginTop: spacing.sm,
  },
  titleBlock: { alignItems: 'center', gap: 2, paddingTop: spacing.md, paddingHorizontal: spacing.lg },
  body: { paddingBottom: spacing.lg },
  label: { marginTop: spacing.lg, marginBottom: spacing.sm, paddingHorizontal: spacing.lg },
  sliderWrap: { paddingHorizontal: spacing.lg },
  hint: { marginTop: spacing.xs, paddingHorizontal: spacing.lg },
  segment: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.bg.raised,
    borderRadius: radius.pill,
    padding: spacing.xxs,
    gap: spacing.xxs,
  },
  segmentItem: {
    flex: 1,
    height: 48,
    borderRadius: radius.pill,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeInputLTR: { textAlign: 'left', writingDirection: 'ltr' },
  codeField: {
    // Both, and neither is redundant.
    //
    // flexDirection was supplied inline and is now here, because the inline
    // one was the thing doing the mirroring. direction is what actually pins
    // it: under an RTL locale React Native flips `row` by itself, so without
    // this the badge would walk back to the right edge on an Arabic phone and
    // the bug would look fixed everywhere except where it happens.
    flexDirection: 'row',
    direction: 'ltr',

    marginHorizontal: spacing.lg,
    height: control.height,
    borderRadius: radius.md,
    backgroundColor: colors.bg.raised,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignItems: 'center',
    overflow: 'hidden',
  },
  codeFieldError: { borderColor: colors.status.danger },
  prefix: {
    height: '100%',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.brand.ember,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeInput: {
    flex: 1,
    color: colors.text.primary,
    fontSize: typography.body.fontSize,
    fontFamily: fontFamily.medium,
    letterSpacing: 2,
    paddingHorizontal: spacing.md,
  },
  suggestions: { gap: spacing.xxs, marginTop: spacing.xs, flexWrap: 'wrap' },
  suggestion: {
    paddingVertical: spacing.xxs,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.tint.brand,
  },
  codePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xs,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  priceRow: { alignItems: 'flex-end', justifyContent: 'space-between' },
  summary: { paddingBottom: spacing.xxs },
});
