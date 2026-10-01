import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { colors, fontFamily, fontFamilyAr, typography, type TypeVariant } from '../../theme';
import { useIsRTL } from '../i18n/useIsRTL';

type ColorKey = keyof typeof colors.text | 'success' | 'warning' | 'danger' | 'info';

export interface TextProps extends RNTextProps {
  variant?: TypeVariant;
  color?: ColorKey;
  align?: TextStyle['textAlign'];
  /** Override the variant's weight without changing its size. */
  weight?: keyof typeof fontFamily;
}

function resolveColor(key: ColorKey): string {
  switch (key) {
    case 'success':
    case 'warning':
    case 'danger':
    case 'info':
      return colors.status[key];
    default:
      return colors.text[key];
  }
}

export function Text({
  variant = 'body',
  color = 'primary',
  align,
  weight,
  style,
  ...rest
}: TextProps) {
  const isRTL = useIsRTL();
  const spec = typography[variant];
  const family = isRTL ? fontFamilyAr : fontFamily;

  return (
    <RNText
      {...rest}
      style={[
        {
          fontSize: spec.fontSize,
          lineHeight: spec.lineHeight,
          fontFamily: family[weight ?? spec.weight],
          color: resolveColor(color),
          textAlign: align ?? (isRTL ? 'right' : 'left'),
          writingDirection: isRTL ? 'rtl' : 'ltr',
        },
        style,
      ]}
    />
  );
}
