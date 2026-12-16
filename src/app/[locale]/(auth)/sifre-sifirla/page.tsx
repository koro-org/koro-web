import { PasswordReset } from '@/features/auth/components/password-reset';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('auth.reset.title');

/** Şifre sıfırlama (koro-design B16; başlık ve adımlar `PasswordReset`'te). */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  return <PasswordReset />;
}
