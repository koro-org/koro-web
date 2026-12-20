import { PasswordReset } from '@/features/auth/components/password-reset';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { HOME_AFTER_LOGIN, safeNextPath } from '@/lib/routes';

export const generateMetadata = titleMetadata('auth.reset.title');

/** Şifre sıfırlama (koro-design B16; başlık ve adımlar `PasswordReset`'te). */
export default async function Page({
  params,
  searchParams,
}: LocaleParams & { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await initLocale(params);
  const { next } = await searchParams;
  const target = safeNextPath(typeof next === 'string' ? next : undefined);
  return <PasswordReset returnTo={target === HOME_AFTER_LOGIN ? undefined : target} />;
}
