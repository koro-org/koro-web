import { EduVerification } from '@/features/auth/components/edu-verification';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('auth.eduVerify.title');

/** Öğrenci doğrulama bağlantısı (koro-design B14 `durum=ogrenci`; başlık ve hâller `EduVerification`'da). */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  return <EduVerification />;
}
