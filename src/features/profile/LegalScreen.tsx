import { Linking, StyleSheet, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { colors, spacing } from '../../theme';
import { Screen, ScreenHeader, Text } from '../../shared/ui';
import { formatDate } from '../../shared/utils/format';
import type { RootStackParamList } from '../../app/navigation/types';

/**
 * Terms and privacy (SRS NFR-PRIV-02), one screen driven by a param.
 *
 * ─── Why this is a summary and not the policy ────────────────────────────
 *
 * The full documents live at netlinks.dev/privacy and /terms, and that URL is
 * what Google Play is given. This screen is the readable short version for
 * somebody who is already holding the phone.
 *
 * It is deliberately NOT a link alone. A customer inside a partner router's
 * walled garden has no internet until they have paid, and netlinks.dev is not
 * in the garden — so a screen that only linked out would be blank for exactly
 * the people deciding whether to trust us with a phone number.
 *
 * ─── Why two languages and not ten ───────────────────────────────────────
 *
 * The app ships ten locales and a parity test that fails CI if a string is
 * missing from any of them. Legal text is the one place where satisfying that
 * test would make things worse: a machine translation of a privacy policy into
 * Swedish is not a Swedish privacy policy, it is a liability that reads
 * fluently. landing/src/pages/Legal.tsx made the same call — Record<'ar'|'en'>
 * — and this mirrors it, which is also why this copy is not in i18n.
 *
 * Arabic and English are the two languages this is actually written in.
 * Everyone else gets English, which is honest, rather than a translation
 * nobody qualified has read.
 */

// Set by hand when the text changes. Never new Date().
//
// This screen used to render formatDate(new Date()), so it claimed the policy
// had been revised today — every day, for every reader. A document that
// asserts a date it does not have is worse than one with no date at all.
const LAST_UPDATED = '2026-11-21';

const FULL_POLICY_URL = 'https://netlinks.dev';

type Doc = {
  intro: string;
  sections: { h: string; p: string }[];
  more: string;
};

export function LegalScreen() {
  const { t, i18n } = useTranslation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Legal'>>();

  const isPrivacy = params.doc === 'privacy';
  const title = isPrivacy ? t('profile.privacyPolicy') : t('profile.termsOfService');

  const lang: 'ar' | 'en' = i18n.language?.startsWith('ar') ? 'ar' : 'en';
  const doc = (isPrivacy ? PRIVACY : TERMS)[lang];
  const url = `${FULL_POLICY_URL}/${isPrivacy ? 'privacy' : 'terms'}`;

  return (
    <Screen scroll edges={['top']}>
      <ScreenHeader title={title} />

      <Text variant="caption" color="secondary" style={styles.intro}>
        {doc.intro}
      </Text>

      <Text variant="micro" color="tertiary" style={styles.updated}>
        {t('legal.updated', { date: formatDate(LAST_UPDATED) })}
      </Text>

      <View style={styles.body}>
        {doc.sections.map((section) => (
          <View key={section.h} style={styles.section}>
            <Text variant="h3">{section.h}</Text>
            <Text variant="caption" color="secondary">
              {section.p}
            </Text>
          </View>
        ))}

        <Text
          variant="caption"
          style={styles.link}
          onPress={() => {
            void Linking.openURL(url);
          }}
        >
          {doc.more}
        </Text>
      </View>
    </Screen>
  );
}

// ─── Privacy ─────────────────────────────────────────────────────────────

const PRIVACY: Record<'ar' | 'en', Doc> = {
  en: {
    intro:
      'What NetLink records about you, why, who can see it, and how to have it deleted.',
    sections: [
      {
        h: 'Who we are',
        p: 'NetLink is a service operated by SSTD. Where this says "we", it means that company, and that company is responsible for your data. Contact: support@netlinks.dev',
      },
      {
        h: 'What we collect',
        p: 'Your name and phone number, because together they are your account. Your device type and app version. The packages you buy and what you paid. And your session data: how much you used, through which network, and when.',
      },
      {
        h: 'Your access code',
        p: 'The code itself is never stored in a readable form. We keep a keyed fingerprint of it, so copying the database does not yield a working code.',
      },
      {
        h: 'Who sees it',
        p: 'The operator whose network you connect through sees that a session happened and how much data it used. They do not see your name, your other sessions, or anything you did online.',
      },
      {
        h: 'Payments',
        p: 'Handled by the provider you choose. NetLink never stores card numbers or wallet PINs.',
      },
      {
        h: 'Your rights',
        p: 'You can edit your details in the app, and ask for your account to be deleted by writing to support@netlinks.dev from the number registered to it.',
      },
    ],
    more: 'Read the full privacy policy at netlinks.dev/privacy',
  },
  ar: {
    intro: 'ما الذي تسجّله نت لينك عنك، ولماذا، ومن يمكنه رؤيته، وكيف تطلب حذفه.',
    sections: [
      {
        h: 'من نحن',
        p: 'نت لينك خدمة تُشغّلها شركة SSTD. عندما تقول هذه الصفحة "نحن" فهي تعني تلك الشركة، وهي الجهة المسؤولة عن بياناتك. للتواصل: support@netlinks.dev',
      },
      {
        h: 'ما الذي نجمعه',
        p: 'اسمك ورقم هاتفك، لأنهما حسابك. ونوع جهازك وإصدار التطبيق. والباقات التي اشتريتها وما دفعته. وبيانات جلساتك: كم استهلكت، ومن أي شبكة، ومتى.',
      },
      {
        h: 'رمز الدخول',
        p: 'لا نحفظ الرمز نفسه بصيغة يمكن قراءتها. نحفظ بصمة مشفّرة منه، فمن ينسخ قاعدة البيانات لا يحصل على رمز صالح.',
      },
      {
        h: 'من يرى بياناتك',
        p: 'المشغّل الذي اتصلت عبر شبكته يرى أن جلسة حدثت وكم استهلكت فيها. لا يرى اسمك، ولا جلساتك الأخرى، ولا ما فعلته على الإنترنت.',
      },
      {
        h: 'الدفع',
        p: 'يتم عبر مزوّد الدفع الذي تختاره. نت لينك لا تحفظ أرقام البطاقات ولا أرقام المحافظ السرية.',
      },
      {
        h: 'حقوقك',
        p: 'يمكنك تعديل بياناتك داخل التطبيق، وطلب حذف حسابك بمراسلة support@netlinks.dev من الرقم المسجّل في الحساب.',
      },
    ],
    more: 'اقرأ سياسة الخصوصية كاملة على netlinks.dev/privacy',
  },
};

// ─── Terms ───────────────────────────────────────────────────────────────

const TERMS: Record<'ar' | 'en', Doc> = {
  en: {
    intro: 'What you get when you buy a NetLink package, and what you do not.',
    sections: [
      {
        h: 'The service',
        p: 'NetLink is operated by SSTD. These terms are an agreement between you and that company. NetLink joins independent wifi networks across Yemen so one code and one balance work across all of them; the networks are owned and run by their owners.',
      },
      {
        h: 'Your account',
        p: 'Your phone number identifies your account. Keep your password and access code private — anyone holding them can spend your balance.',
      },
      {
        h: 'Packages and validity',
        p: 'A package ends when its data runs out, its time is used, or its validity period ends — whichever comes first. Validity starts at first successful connection, not at purchase.',
      },
      {
        h: 'One connection at a time',
        p: 'Your code authenticates one device at a time. Signing in elsewhere ends the previous session.',
      },
      {
        h: 'Refunds',
        p: 'An unused package can be refunded. Data already consumed cannot. Write to support@netlinks.dev with your number and roughly when you bought.',
      },
    ],
    more: 'Read the full terms at netlinks.dev/terms',
  },
  ar: {
    intro: 'ما الذي تحصل عليه عند شراء باقة نت لينك، وما الذي لا تحصل عليه.',
    sections: [
      {
        h: 'الخدمة',
        p: 'نت لينك تُشغّلها شركة SSTD، وهذه الشروط اتفاق بينك وبين تلك الشركة. نت لينك تجمع شبكات واي فاي مستقلة في اليمن ليعمل رمز واحد ورصيد واحد عبرها جميعًا، والشبكات يملكها ويديرها أصحابها.',
      },
      {
        h: 'حسابك',
        p: 'رقم هاتفك هو حسابك. احتفظ بكلمة المرور ورمز الدخول لنفسك — من يملكهما يستطيع إنفاق رصيدك.',
      },
      {
        h: 'الباقة وصلاحيتها',
        p: 'تنتهي الباقة عند نفاد بياناتها أو وقتها أو انتهاء مدة صلاحيتها، أيّها جاء أولًا. تبدأ الصلاحية من أول اتصال ناجح، لا من لحظة الشراء.',
      },
      {
        h: 'اتصال واحد في كل مرة',
        p: 'رمزك يصادق جهازًا واحدًا في كل مرة. الدخول من جهاز آخر ينهي الجلسة السابقة.',
      },
      {
        h: 'الاسترجاع',
        p: 'الباقة غير المستخدمة يمكن استرجاعها. البيانات المستهلكة لا تُسترجع. راسلنا على support@netlinks.dev ومعك رقمك ووقت الشراء تقريبًا.',
      },
    ],
    more: 'اقرأ الشروط كاملة على netlinks.dev/terms',
  },
};

const styles = StyleSheet.create({
  intro: { marginTop: spacing.md },
  updated: { marginTop: spacing.sm, marginStart: spacing.xxs },
  body: { gap: spacing.lg, marginTop: spacing.lg },
  section: { gap: spacing.xs },
  link: { color: colors.text.brand, marginTop: spacing.sm },
});
