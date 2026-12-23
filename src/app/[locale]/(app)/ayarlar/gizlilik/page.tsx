import { getTranslations } from 'next-intl/server';

import { HashFocus } from '@/components/hash-focus';
import { wholePage } from '@/components/shell/whole-page';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { noticeAudience } from '@/features/consent/notices';
import { AccessGrants, CompanyBlocks } from '@/features/kvkk/components/access-grants';
import { BolumBasligi } from '@/features/me/components/site-page';
import { fetchMine } from '@/features/me/server/fetch';
import { ConsentsManager } from '@/features/privacy/components/consents-manager';
import { PrivacyForm } from '@/features/privacy/components/privacy-form';
import { privacyLevel } from '@/features/privacy/levels';
import { VerificationRequired } from '@/features/profile/components/verification-required';
import { STUDENT_ABSENT } from '@/features/profile/server/load';
import { SettingsPage } from '@/features/settings/components/settings-page';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  getListMyConsentsUrl,
  type listMyConsentsResponse,
} from '@/lib/api/generated/endpoints/consent/consent';
import {
  getListMyCompanyBlocksUrl,
  type listMyCompanyBlocksResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import {
  getGetMyPrivacyUrl,
  getListMyAccessGrantsUrl,
  type getMyPrivacyResponse,
  type listMyAccessGrantsResponse,
} from '@/lib/api/generated/endpoints/students/students';
import { ACCESS_GRANTS_SECTION_ID, CONSENTS_SECTION_ID } from '@/lib/routes';

export const generateMetadata = titleMetadata('settings.sections.privacy.title');

/**
 * Ayarlar › Gizlilik (koro-design B26, NOTLAR §6.3; WEB-111): Ayarlar menüsünde ama kendi sayfası. Üç bölüm:
 * Görünürlük (`getMyPrivacy`; anahtarlar hemen etkili, rıza aynaları kanıtla; basamak şeridi), İzinler (`#izinler`;
 * rızalar ve geri çekme, `listMyConsents`) ve Şirket erişimleri (`#sirket-erisimleri`; erişim izinleri + engellenen
 * şirketler). Eski `/ayarlar/izinler` ve `/ayarlar/erisim-izinleri` 308 ile çapalarına. Öğrenci doğrulaması yoksa
 * görünürlük yerine doğrulama notu; izinler ve erişimler yine açık (KVKK hakları doğrulamaya bağlı değil). Doğum
 * tarihi istemi bu sayfayı örtmez (rızaların geri çekilmesi; `isBirthDateExemptPath`). Panelin "Profilimi görebilen
 * şirketler" kısayolu (`ACCESS_GRANTS_PATH`) doğrudan Şirket erişimleri bölümünü açar: yükleniyor ekranından sonra da
 * çapaya kaydırılır ve başlığa odaklanılır (`HashFocus`, WEB-178).
 */
async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, me, privacy, consents, grants, blocks] = await Promise.all([
    getTranslations('privacy'),
    getCurrentUser(),
    fetchMine<getMyPrivacyResponse>(getGetMyPrivacyUrl(), { missing: STUDENT_ABSENT }),
    fetchMine<listMyConsentsResponse>(getListMyConsentsUrl()),
    fetchMine<listMyAccessGrantsResponse>(getListMyAccessGrantsUrl()),
    fetchMine<listMyCompanyBlocksResponse>(getListMyCompanyBlocksUrl()),
  ]);
  const activeGrant = grants.items.some((g) => g.status === 'active');
  return (
    <SettingsPage title={t('settings.title')}>
      <HashFocus ids={[CONSENTS_SECTION_ID, ACCESS_GRANTS_SECTION_ID]} />
      <section aria-labelledby="gorunurluk" className="pt-8">
        <BolumBasligi id="gorunurluk">{t('page.visibility')}</BolumBasligi>
        {privacy ? (
          <PrivacyForm
            privacy={privacy}
            isMinor={me.is_minor}
            level={privacyLevel(privacy.discoverable, activeGrant)}
          />
        ) : (
          <VerificationRequired />
        )}
      </section>
      <section
        aria-labelledby={CONSENTS_SECTION_ID}
        className="scroll-mt-[max(6rem,var(--ust-cubuk-yukseklik))] pt-8"
      >
        <BolumBasligi id={CONSENTS_SECTION_ID}>{t('page.consents')}</BolumBasligi>
        <ConsentsManager
          consents={consents}
          audience={noticeAudience(me.signup_persona)}
          mirroredInForm={Boolean(privacy)}
        />
      </section>
      <section
        aria-labelledby={ACCESS_GRANTS_SECTION_ID}
        className="scroll-mt-[max(6rem,var(--ust-cubuk-yukseklik))] pt-8"
      >
        <BolumBasligi id={ACCESS_GRANTS_SECTION_ID}>{t('page.accessGrants')}</BolumBasligi>
        <div className="flex flex-col gap-4">
          <AccessGrants first={grants} />
          <CompanyBlocks first={blocks} />
        </div>
      </section>
    </SettingsPage>
  );
}

export default wholePage(Page);
