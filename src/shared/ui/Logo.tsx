import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { spacing } from '../../theme';
import { useIsRTL } from '../i18n/useIsRTL';
import { Text } from './Text';

// Alpha variant: the original PNG carries an opaque black field, which shows
// as a box on every dark surface in the app.
const MARK = require('../../../assets/brand/logo-mark-alpha.png');

export interface LogoProps {
  size?: number;
  /** Show the "NetLink" wordmark beside the mark. */
  withWordmark?: boolean;
  /** Show the brand tagline under the wordmark. */
  withTagline?: boolean;
}

export function Logo({ size = 44, withWordmark = true, withTagline = false }: LogoProps) {
  const { t } = useTranslation();
  const isRTL = useIsRTL();

  return (
    <View style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <Image
        source={MARK}
        style={{ width: size, height: size }}
        contentFit="contain"
        accessibilityLabel="NetLink"
      />

      {withWordmark ? (
        <View style={isRTL ? styles.textRtl : styles.textLtr}>
          {/* Two-tone split mirrors the logo: "Net"/"نت" plain, "Link"/"لينك" in brand. */}
          <Text variant="h1" align={isRTL ? 'right' : 'left'} style={styles.wordmark}>
            {isRTL ? 'نت' : 'Net'}
            <Text variant="h1" color="brand" style={styles.wordmark}>
              {isRTL ? 'لينك' : 'Link'}
            </Text>
          </Text>
          {withTagline ? (
            <Text variant="micro" color="secondary" align={isRTL ? 'right' : 'left'}>
              {t('common.tagline')}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.xs },
  textLtr: { alignItems: 'flex-start' },
  textRtl: { alignItems: 'flex-end' },
  wordmark: { letterSpacing: -0.5 },
});
