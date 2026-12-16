import { EmailVerification } from '@/features/auth/components/email-verification';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('auth.verify.title');

/** E-posta doğrulama (koro-design B14; başlık ve hâller `EmailVerification`'da). */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  return <EmailVerification />;
}
