import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { problemCodes } from '@/lib/api/generated/problem-codes';
import { EDU_VERIFICATION_PATH } from '@/lib/routes';

import { StepUpRetry } from './step-up-retry';

/**
 * Go'nun 403'ü (org paneli): kod ne diyorsa o anlatılır, ayrıntı (Go metni) gösterilmez.
 * - `authz.mfa_required`: rol MFA'lı oturum ister → oturumu doğrula, sayfa yenilenir (`StepUpRetry`);
 * - `students.verification_required`: öğrenci doğrulaması → doğrulama sayfası;
 * - kataloğu çevrili diğer kodlar (ör. `orgs.org_suspended`) kendi metniyle; gerisi genel "erişimin yok".
 */
export async function OrgForbidden({ code }: { code?: string }) {
  const t = await getTranslations();
  const known =
    code && problemCodes.has(code) && t.has(`errors.${code}` as never)
      ? t(`errors.${code}` as never)
      : undefined;
  return (
    <main id="main">
      <h1>{t('org.forbidden.title')}</h1>
      <p>{known ?? t('org.forbidden.body')}</p>
      {code === 'authz.mfa_required' ? <StepUpRetry /> : null}
      {code === 'students.verification_required' ? (
        <p>
          <Link href={EDU_VERIFICATION_PATH}>{t('org.forbidden.verify')}</Link>
        </p>
      ) : null}
    </main>
  );
}
