import { useEffect, useState } from 'react';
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
import * as Haptics from 'expo-haptics';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, control, fontFamily, radius, spacing, typography } from '../../theme';
import { Button, Text } from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useCodeAvailability, useQuote, useQuotePreview } from '../../shared/data';
import { useErrorMessage } from '../../shared/i18n/useErrorMessage';
import { formatData, formatMoney } from '../../shared/utils/format';
import { DataSlider } from './DataSlider';
import type { Money, Package } from '../../types';

/**
 * 1–100 GB in 1 GB steps. A custom package is priced by the server, so unlike
 * the fixed catalogue it can be any size the customer asks for.
 */
const DATA_CHOICES = Array.from({ length: 100 }, (_, i) => (i + 1) * 1024);

/**
 * 1–90 days, every day.
 *
 * This was four buttons — 1, 7, 30, 90 — because those are the four
 * durations the server has a price factor for. It prices any day between
 * them now, on the straight line joining the two it sits between, so a
 * fortnight costs 1.2108 where a week is 1.15 and a month is 1.35.
 *
 * 90 is the end of the line and not an arbitrary stop: past it there is no
 * anchor to interpolate towards, and the server refuses rather than
 * extrapolating a price from a curve that ends.
 */
const VALIDITY_CHOICES = Array.from({ length: 90 }, (_, i) => i + 1);

/** Every voucher issued by NetLink carries this prefix. */
const CODE_PREFIX = 'NL';

/**
 * The alphabet a code is drawn from, and how much of one a customer may
 * choose.
 *
 * ─── Both of these were wrong ────────────────────────────────────────────
 *
 * The field said 4 to 10 characters and accepted ten. internal/code says six
 * — code.MaxVanity, and it always has. A customer typing seven was told by
 * this screen that his code was fine and found out otherwise at fulfilment,
 * which is after paying: the one moment a refusal costs him rather than
 * inconveniencing him.
 *
 * The alphabet has no O or 0 and no I or 1, because somebody reads these
 * down a telephone and NL0OIl is not a code anybody can dictate. This field
 * accepted all four and the server would have rejected them.
 *
 * Six is not a limitation to work around. A code is the whole credential
 * here — there is no password beside it — and the eight random characters
 * the server appends are the entire reason one cannot be guessed. Letting a
 * customer choose more of his own code lets him choose a weaker one.
 */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_MIN = 3;
const CODE_MAX = 6;

/** A code the customer did not have to think of. */
function randomCode(length = 5): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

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


  const codeValid = new RegExp(
    `^[${CODE_ALPHABET}]{${CODE_MIN},${CODE_MAX}}$`,
  ).test(code);
  const fullCode = `${CODE_PREFIX}${code}`;

  const quote = useQuote();
  const messageFor = useErrorMessage();
  // Debounced so dragging the slider does not fire a request per frame.
  const [debouncedCode, setDebouncedCode] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedCode(codeValid ? fullCode : ''), 400);
    return () => clearTimeout(timer);
  }, [fullCode, codeValid]);

  /*
    The sliders are debounced for the same reason the code field is: a drag
    is sixty value changes a second, and each one would be a request.

    300ms rather than the code field's 400 — a price is the number the
    customer is watching while he drags, and a longer wait reads as the
    screen having stopped responding to him.
  */
  const [settled, setSettled] = useState({ dataMb: 5120, validityDays: 7 });
  useEffect(() => {
    const timer = setTimeout(() => setSettled({ dataMb, validityDays }), 300);
    return () => clearTimeout(timer);
  }, [dataMb, validityDays]);

  const preview = useQuotePreview(settled.dataMb, settled.validityDays);

  const availability = useCodeAvailability(debouncedCode);
  const codeTaken = availability.data?.available === false;
  const showCodeError = codeTouched && code.length > 0 && (!codeValid || codeTaken);

  /**
   * The live price, from the server, re-fetched as the sliders move.
   *
   * ─── Why there is no longer a guess here ─────────────────────────────
   *
   * There was one: 350 a gigabyte with a logarithmic duration curve, none of
   * which anybody had ever set. It showed 2,800 for five gigabytes over a
   * month while the price the business had actually decided was 1,518.75 —
   * a number 84% too high, on the screen, in the big orange type, right up
   * until the real quote replaced it.
   *
   * It existed because the quote endpoint did not, so the guess was the only
   * number available. The endpoint exists now. A price nobody set is worse
   * than a spinner, because a spinner does not quote a figure the customer
   * may act on.
   */
  const price: Money | null = preview.data?.unitPrice ?? quote.data?.unitPrice ?? null;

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
        {/*
          flexShrink here too, or the cap above has nothing to act on.

          sheetWrap caps the height, sheet and the scroll area agree to
          shrink — but this sat between them with no style at all, sizing
          itself to its content. A chain of shrinking views is only as good
          as its least willing link, and this was it.
        */}
        <SafeAreaView edges={['bottom']} style={styles.safeArea}>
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
            /*
              flexShrink, or the footer leaves the screen.

              sheetWrap caps the sheet at 92% of the window, and a ScrollView
              with no shrink rule still lays out at its full content height
              inside that cap — so the content wins and the pinned footer,
              which holds the price AND the Continue button, is pushed past
              the bottom edge.

              It fit until the duration became a slider. Four small buttons
              were about a hundred points tall; a histogram, a track and its
              bounds are nearer five hundred. The bug was always here; the
              content had simply never been tall enough to find it.
            */
            style={styles.scroll}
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
            {/*
              Four buttons until now, because four durations were all the
              server could price. It prices every day between them on the
              line joining its anchors, so the whole range is real.
            */}
            <View style={styles.sliderWrap}>
              <DataSlider
                choices={VALIDITY_CHOICES}
                value={validityDays}
                onChange={setValidityDays}
                format={(days) => ({
                  value: String(days),
                  unit: days === 1 ? t('packages.daySingular') : t('packages.dayUnit'),
                })}
              />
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
                onChangeText={(v) =>
                  setCode(
                    v
                      .toUpperCase()
                      // O and 0, I and 1 are not in the alphabet, and a
                      // customer who types one means the letter that looks
                      // like it. Dropping the character silently leaves him
                      // typing into a field that ignores him.
                      .replace(/[O0]/g, 'Q')
                      .replace(/[I1]/g, 'J')
                      .replace(new RegExp(`[^${CODE_ALPHABET}]`, 'g'), '')
                      .slice(0, CODE_MAX),
                  )
                }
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

              {/*
                A code the customer does not have to think of.

                The field was a blank box with a format rule under it and
                nothing else — fine for somebody who wants NLAHMED, and a
                dead end for everybody who just wants to get on with buying.
                It is also the only control here that could not be satisfied
                by dragging something.
              */}
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  setCode(randomCode());
                  setCodeTouched(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('packages.codeRandom')}
                hitSlop={12}
                style={styles.dice}
              >
                <Ionicons name="dice" size={20} color={colors.brand.flame} />
              </Pressable>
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
                  {/*
                    This said "your login code will be NLAHMED", and it will
                    not be. code.Generate returns the prefix, then what the
                    customer chose, then EIGHT random characters — which are
                    the entire reason a code cannot be guessed, since the
                    code is the whole credential and there is no password
                    beside it.

                    A customer told his code is NLAHMED writes NLAHMED down,
                    goes to a hotspot, and cannot log in. The screen now says
                    what is true: his code will START with this.
                  */}
                  {t('packages.codePreview')}{' '}
                  <Text variant="micro" color="brand">
                    {CODE_PREFIX}
                    {code}
                    <Text variant="micro" color="tertiary">…</Text>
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
                  {price ? formatMoney(price) : '—'}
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
    flexShrink: 1,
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
  safeArea: { flexShrink: 1 },
  scroll: { flexShrink: 1 },
  body: { paddingBottom: spacing.lg },
  label: { marginTop: spacing.lg, marginBottom: spacing.sm, paddingHorizontal: spacing.lg },
  sliderWrap: { paddingHorizontal: spacing.lg },
  hint: { marginTop: spacing.xs, paddingHorizontal: spacing.lg },
  dice: {
    paddingHorizontal: spacing.sm,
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
