import { EmailChangeConfirm } from '@/features/settings/components/email-change-confirm';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('settings.emailConfirm.title');

/** E-posta değişikliği onayı (koro-design B14 `durum=degisiklik`; başlık ve hâller `EmailChangeConfirm`'de). */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  return <EmailChangeConfirm />;
}
