import { getTranslations } from 'next-intl/server';

import {
  HukukiBasi,
  MetinBolumu,
  MetinDuzen,
  MetinYayimlanmadi,
} from '@/features/legal/components/metin-duzen';

import type { DisclosureView } from '../view';

/** Bildirimde istenenler, kapsam içi/dışı: metin anahtarları (sıra burada). */
const REPORT_ITEMS = ['where', 'steps', 'impact', 'contact'] as const;
const IN_SCOPE = ['web', 'api', 'mobile'] as const;
const OUT_OF_SCOPE = ['dos', 'social', 'physical', 'thirdParty', 'noImpact'] as const;

/**
 * Bölümler (koro-design S1 B29 `adim=guvenlik`): Kapsam · Açığı nasıl bildirirsin? · Bizden ne bekleyebilirsin? Taslaktaki dördüncü
 * "Güvenli liman" bölümü çıkarıldı (koro-design#3 A14, WEB-125).
 */
const SECTIONS = ['scope', 'report', 'response'] as const;
const sectionId = (key: (typeof SECTIONS)[number]) => `guvenlik-${key}`;

const EXTERNAL_LINK = 'font-medium text-primary underline underline-offset-2';

/**
 * Site içi sorumlu ifşa sayfası (WEB-079, uyum R-6; görünüm S1 B29, WEB-112): hukuki menü, içindekiler solda, metin
 * sütununda bölümler. İletişim adresi koda yazılmaz: security.txt ile aynı ayardan (`KORO_SECURITY_CONTACT`); yoksa
 * "Bu metin henüz yayımlanmadı." (yer tutucu adres yanlış yere bildirim gönderir). Süreler taslaktır (hukuk incelemesi
 * bekliyor; WEB-079 ticket'ı).
 */
export async function DisclosurePage({ view }: { view: DisclosureView }) {
  const t = await getTranslations('disclosure');
  const { contact } = view;
  if (!contact) {
    return (
      <main id="main" className="pb-14">
        <HukukiBasi current="security" />
        <MetinYayimlanmadi />
      </main>
    );
  }
  return (
    <main id="main" className="pb-14">
      <HukukiBasi current="security" />
      <MetinDuzen toc={SECTIONS.map((key) => ({ id: sectionId(key), label: t(`${key}.title`) }))}>
        <MetinBolumu id={sectionId('scope')} title={t('scope.title')}>
          <h3>{t('scope.inTitle')}</h3>
          <ul className="list-disc ps-6">
            {IN_SCOPE.map((key) => (
              <li key={key}>{t(`scope.in.${key}`)}</li>
            ))}
          </ul>
          <h3>{t('scope.outTitle')}</h3>
          <ul className="list-disc ps-6">
            {OUT_OF_SCOPE.map((key) => (
              <li key={key}>{t(`scope.out.${key}`)}</li>
            ))}
          </ul>
        </MetinBolumu>

        <MetinBolumu id={sectionId('report')} title={t('report.title')}>
          <p>
            {contact.kind === 'email' ? t('report.email') : t('report.form')}{' '}
            <a
              href={contact.href}
              className={`${EXTERNAL_LINK} wrap-anywhere`}
              rel={contact.kind === 'url' ? 'noopener noreferrer' : undefined}
            >
              {contact.label}
            </a>
          </p>
          <p>{t('report.include')}</p>
          <ul className="list-disc ps-6">
            {REPORT_ITEMS.map((key) => (
              <li key={key}>{t(`report.items.${key}`)}</li>
            ))}
          </ul>
          <p className="mt-3">{t('report.noPersonalData')}</p>
          {view.policyUrl ? (
            <p>
              <a href={view.policyUrl} rel="noopener noreferrer" className={EXTERNAL_LINK}>
                {t('report.policy')}
              </a>
            </p>
          ) : null}
        </MetinBolumu>

        <MetinBolumu id={sectionId('response')} title={t('response.title')}>
          <ol className="list-decimal ps-6">
            <li>{t('response.acknowledge')}</li>
            <li>{t('response.assess')}</li>
            <li>{t('response.resolve')}</li>
          </ol>
        </MetinBolumu>
      </MetinDuzen>
    </main>
  );
}
