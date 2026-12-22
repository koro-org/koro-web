import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';

import { HesapBaglanti, HesapBaslik, HesapMetin } from '@/features/auth/components/hesap';
import { toContact } from '@/features/disclosure/view';
import { DeletionCode } from '@/features/instagram/components/deletion-code';
import { LEGAL_PATHS } from '@/features/legal/paths';
import { titleMetadata } from '@/i18n/metadata';
import { Link } from '@/i18n/navigation';
import { initLocale, type LocaleParams } from '@/i18n/server';
import { serverEnv } from '@/lib/env';
import { DATA_REQUESTS_PATH } from '@/lib/routes';

export const generateMetadata = titleMetadata('instagram.deletion.title');

/**
 * Instagram veri silme talebinin açıklaması (WEB-152; Go `INGEST_INSTAGRAM_DELETION_URL`). Oturumsuz; talebin durumu
 * sorulamaz, bu yüzden metin "silindi" demez. İletişim toplanan kayıtlarınkiyle aynı ayardan (`KORO_BOT_CONTACT`);
 * boşsa yalnız başvuru sayfası ve aydınlatma metni.
 */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  await connection(); // iletişim ayarı istek anında; build'de çalışma zamanı env'i yok
  const t = await getTranslations('instagram.deletion');
  const contact = toContact(serverEnv().KORO_BOT_CONTACT);
  return (
    <>
      <HesapBaslik>{t('title')}</HesapBaslik>
      <HesapMetin>{t('what')}</HesapMetin>
      <HesapMetin>{t('requestIntro')}</HesapMetin>
      <HesapBaglanti>
        <Link href={DATA_REQUESTS_PATH}>{t('requestLink')}</Link>
      </HesapBaglanti>
      <HesapMetin>{t('when')}</HesapMetin>
      <DeletionCode />
      {contact ? (
        <p>
          {t('contact')}{' '}
          <a
            href={contact.href}
            className="font-semibold wrap-anywhere text-primary underline underline-offset-3"
          >
            {contact.label}
          </a>
        </p>
      ) : null}
      <HesapBaglanti>
        <Link href={LEGAL_PATHS.privacy_notice}>{t('noticeLink')}</Link>
      </HesapBaglanti>
    </>
  );
}
