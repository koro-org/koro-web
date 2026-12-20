import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { PanelSectionTabs } from '@/components/shell/panel-section';
import { LinkRow } from '@/components/ui/link-row';
import { Notice } from '@/components/ui/notice';
import { Link } from '@/i18n/navigation';
import { problemCodes } from '@/lib/api/generated/problem-codes';
import { EDU_VERIFICATION_PATH } from '@/lib/routes';

import { StepUpRetry } from './step-up-retry';

/**
 * Go'nun 403'ünün ortak ekranı (org paneli, yönetim paneli): kod ne diyorsa o anlatılır, ayrıntı (Go metni) gösterilmez.
 * - `authz.mfa_required`: rol MFA'lı oturum ister → oturumu doğrula, sayfa yenilenir (`StepUpRetry`; `stepUp: false`
 *   ise çağıran kendi yönlendirmesini `children`'da verir, ör. TOTP kurulu değil);
 * - kataloğu çevrili diğer kodlar (ör. `orgs.org_suspended`) kendi metniyle; gerisi `fallback`.
 * Şirket panelinin bölüm kipinde sekme şeridi `main`'in üstünde (`PanelSectionTabs`, WEB-166; eski kabuk yeri gibi,
 * `main` yalnız açıklamayı taşır); öteki panellerde şerit kabukta.
 */
export async function ForbiddenScreen({
  code,
  title,
  fallback,
  stepUp = true,
  children,
}: {
  code?: string;
  title: string;
  fallback: string;
  stepUp?: boolean;
  children?: ReactNode;
}) {
  const t = await getTranslations();
  const known =
    code && problemCodes.has(code) && t.has(`errors.${code}` as never)
      ? t(`errors.${code}` as never)
      : undefined;
  return (
    <>
      <PanelSectionTabs />
      <main id="main">
        <h1>{title}</h1>
        <Notice variant="warning" className="mb-4">
          {known ?? fallback}
        </Notice>
        {stepUp && code === 'authz.mfa_required' ? <StepUpRetry /> : null}
        {children}
      </main>
    </>
  );
}

/**
 * Org paneli 403'ü (WEB-010): `students.verification_required` → öğrenci doğrulama sayfası; gerisi `ForbiddenScreen`.
 */
export async function OrgForbidden({ code }: { code?: string }) {
  const t = await getTranslations('org.forbidden');
  return (
    <ForbiddenScreen code={code} title={t('title')} fallback={t('body')}>
      {code === 'students.verification_required' ? (
        <LinkRow>
          <Link href={EDU_VERIFICATION_PATH}>{t('verify')}</Link>
        </LinkRow>
      ) : null}
    </ForbiddenScreen>
  );
}

/** Yalnız şirketin öğrenci sayfalarında. Diğer askı hataları kendi genel metnini korur. */
export async function StudentDataSuspended() {
  const t = await getTranslations('org.forbidden');
  return (
    <>
      <PanelSectionTabs />
      <main id="main">
        <h1>{t('title')}</h1>
        <Notice role="alert" variant="warning">
          {t('studentDataSuspended')}
        </Notice>
      </main>
    </>
  );
}
