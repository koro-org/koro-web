import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

import type { DisclosureView } from '../view';

/** Bildirimde istenenler, kapsam içi/dışı ve güvenli liman koşulları: metin anahtarları (sıra burada). */
const REPORT_ITEMS = ['where', 'steps', 'impact', 'contact'] as const;
const IN_SCOPE = ['web', 'api', 'mobile'] as const;
const OUT_OF_SCOPE = ['dos', 'social', 'physical', 'thirdParty', 'noImpact'] as const;
const SAFE_HARBOR_RULES = ['ownAccounts', 'stopOnData', 'noDisruption', 'confidential'] as const;

const EXTERNAL_LINK = 'font-medium text-primary underline underline-offset-2';

/**
 * Site içi sorumlu ifşa sayfası (WEB-079, uyum R-6). İletişim adresi koda yazılmaz: security.txt ile aynı ayardan
 * (`KORO_SECURITY_CONTACT`); yoksa dürüst boş durum (yer tutucu adres yanlış yere bildirim gönderir). Süreler ve
 * güvenli liman ifadesi taslaktır (hukuk incelemesi bekliyor; WEB-079 ticket'ı).
 */
export async function DisclosurePage({ view }: { view: DisclosureView }) {
  const t = await getTranslations('disclosure');
  const { contact } = view;
  if (!contact) {
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <EmptyState title={t('empty')} description={t('emptyDescription')} />
      </main>
    );
  }
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p className="text-lg text-muted-foreground">{t('intro')}</p>

      <SectionCard aria-labelledby="disclosure-report">
        <h2 id="disclosure-report">{t('report.title')}</h2>
        <p>
          {contact.kind === 'email' ? t('report.email') : t('report.form')}{' '}
          <a
            href={contact.href}
            className={`${EXTERNAL_LINK} break-all`}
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
        <p className="text-sm text-muted-foreground">{t('report.noPersonalData')}</p>
        {view.policyUrl ? (
          <p>
            <a href={view.policyUrl} rel="noopener noreferrer" className={EXTERNAL_LINK}>
              {t('report.policy')}
            </a>
          </p>
        ) : null}
      </SectionCard>

      <SectionCard aria-labelledby="disclosure-scope">
        <h2 id="disclosure-scope">{t('scope.title')}</h2>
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
      </SectionCard>

      <SectionCard aria-labelledby="disclosure-response">
        <h2 id="disclosure-response">{t('response.title')}</h2>
        <ol className="list-decimal ps-6">
          <li>{t('response.acknowledge')}</li>
          <li>{t('response.assess')}</li>
          <li>{t('response.resolve')}</li>
        </ol>
      </SectionCard>

      <SectionCard aria-labelledby="disclosure-safe-harbor">
        <h2 id="disclosure-safe-harbor">{t('safeHarbor.title')}</h2>
        <p>{t('safeHarbor.body')}</p>
        <ul className="list-disc ps-6">
          {SAFE_HARBOR_RULES.map((key) => (
            <li key={key}>{t(`safeHarbor.rules.${key}`)}</li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t('safeHarbor.law')}</p>
      </SectionCard>
    </main>
  );
}
