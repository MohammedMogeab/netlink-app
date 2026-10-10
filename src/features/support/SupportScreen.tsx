import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { colors, spacing } from '../../theme';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Screen,
  ScreenHeader,
  Skeleton,
  Text,
} from '../../shared/ui';
import { useIsRTL } from '../../shared/i18n/useIsRTL';
import { useAppConfig, useFaqs } from '../../shared/data';
import { useReducedMotion } from '../../shared/hooks/useReducedMotion';

/**
 * Help centre.
 *
 * Answers come from the server rather than the bundle so a wrong or outdated
 * one can be corrected the same day instead of waiting on a store release —
 * which matters most for the questions that generate support load, like why a
 * package has not started counting down yet.
 */
export function SupportScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const isRTL = useIsRTL();
  const reduced = useReducedMotion();

  const faqs = useFaqs();
  const config = useAppConfig();

  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();
  const results = (faqs.data ?? []).filter(
    (faq) =>
      !needle ||
      faq.question.toLowerCase().includes(needle) ||
      faq.answer.toLowerCase().includes(needle),
  );

  // Reanimated rather than `LayoutAnimation`: the latter is a no-op under the
  // New Architecture and logs a warning saying so.
  const toggle = (id: string) => setOpenId((current) => (current === id ? null : id));

  // WhatsApp is the dominant support channel in this market (FR-HLP-05).
  const whatsapp = config.data?.supportChannels.find((c) => c.kind === 'whatsapp')?.value;
  const openWhatsApp = () => {
    void Linking.openURL(`https://wa.me/${(whatsapp ?? '+967700000000').replace(/\D/g, '')}`);
  };

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={t('support.title')} />

      <View style={styles.search}>
        <Input
          icon="search-outline"
          placeholder={t('support.searchHelp')}
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <View style={styles.list}>
        {faqs.isPending ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} height={56} />)
        ) : faqs.isError ? (
          // Checked before "no results": with the endpoint missing this
          // screen showed a search-for-nothing empty state, which reads as
          // "we have no answers for you" rather than "we could not ask".
          <ErrorState onRetry={() => void faqs.refetch()} retrying={faqs.isFetching} />
        ) : results.length === 0 ? (
          <EmptyState
            icon="search-outline"
            title={t('support.noResults')}
            message={t('support.noResultsBody')}
            actionLabel={t('support.contactSupport')}
            onAction={() => navigation.navigate('ContactSupport')}
          />
        ) : (
          results.map((faq) => {
            const open = openId === faq.id;
            return (
              <Animated.View
                key={faq.id}
                layout={reduced ? undefined : LinearTransition.duration(220)}
              >
                <Card onPress={() => toggle(faq.id)} accessibilityLabel={faq.question}>
                  <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Ionicons
                      name="help-circle-outline"
                      size={22}
                      color={open ? colors.brand.flame : colors.text.secondary}
                    />
                    <Text variant="body" style={styles.flex}>
                      {faq.question}
                    </Text>
                    {/* Rotating the chevron rather than swapping the glyph keeps
                      the control readable in both reading directions. */}
                    <Ionicons
                      name="chevron-down"
                      size={18}
                      color={colors.text.tertiary}
                      style={open ? styles.chevronOpen : undefined}
                    />
                  </View>

                  {open ? (
                    <Animated.View
                      entering={reduced ? undefined : FadeIn.duration(180)}
                      exiting={reduced ? undefined : FadeOut.duration(120)}
                    >
                      <Text
                        variant="caption"
                        color="secondary"
                        style={[styles.answer, { textAlign: isRTL ? 'right' : 'left' }]}
                      >
                        {faq.answer}
                      </Text>
                    </Animated.View>
                  ) : null}
                </Card>
              </Animated.View>
            );
          })
        )}
      </View>

      <View style={styles.actions}>
        <Button
          label={t('support.whatsappSupport')}
          icon={<Ionicons name="logo-whatsapp" size={20} color={colors.text.onBrand} />}
          onPress={openWhatsApp}
        />
        <Button
          label={t('support.contactSupport')}
          variant="secondary"
          onPress={() => navigation.navigate('ContactSupport')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  search: { marginVertical: spacing.md },
  row: { alignItems: 'center', gap: spacing.sm },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  answer: { marginTop: spacing.sm, lineHeight: 22 },
  list: { gap: spacing.xs },
  actions: { gap: spacing.sm, marginTop: spacing.xxl },
});
