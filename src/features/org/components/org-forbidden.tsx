import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { BolumDurumu, PanelDurum } from '@/components/koro/panel/panel-durum';
import { buttonVariants } from '@/components/ui/button';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { Link } from '@/i18n/navigation';
import { problemCodes } from '@/lib/api/generated/problem-codes';
import { EDU_VERIFICATION_PATH, SECURITY_PATH } from '@/lib/routes';

import { StepUpRetry } from './step-up-retry';

/**
 * Go'nun 403'ünün ortak ekranı (org paneli, yönetim paneli): kod ne diyorsa o anlatılır, ayrıntı (Go metni) gösterilmez.
 * Çerçeve `PanelDurum` (WEB-193): sayfa başlığı ve sekmeler yerinde, neden tek kartta.
 * - `authz.mfa_required`: kişinin erişimi var, eksik olan yalnız iki adımlı doğrulama (`MfaRequiredScreen`);
 * - kataloğu çevrili diğer kodlar (ör. `orgs.org_suspended`) kendi metniyle; gerisi `fallback`.
 */
export async function ForbiddenScreen({
  code,
  title,
  fallback,
  action,
}: {
  code?: string;
  title: string;
  fallback: string;
  action?: ReactNode;
}) {
  if (code === 'authz.mfa_required') return <MfaRequiredScreen />;
  const t = await getTranslations();
  const known =
    code && problemCodes.has(code) && t.has(`errors.${code}` as never)
      ? t(`errors.${code}` as never)
      : undefined;
  return <PanelDurum title={title} body={known ?? fallback} action={action} />;
}

/**
 * Rol iki adımlı doğrulama istiyor, bu oturumda yok (03 §6.4). Hesapta doğrulama uygulaması kurulu değilse Go'nun
 * `verifyMfa`'sı kodu kabul etmez → düğme kuruluma gider (kurulum oturumu da doğrulanmış sayar); kuruluysa kod
 * penceresi açılır, doğrulanınca sayfa yeniden okunur (`StepUpRetry`).
 */
async function mfaStep() {
  const [t, me] = await Promise.all([getTranslations('org.forbidden'), getCurrentUser()]);
  return {
    title: t('mfaTitle'),
    body: t(me.mfa_enabled ? 'mfaVerifyBody' : 'mfaSetupBody'),
    action: me.mfa_enabled ? (
      <StepUpRetry />
    ) : (
      <Link href={SECURITY_PATH} className={buttonVariants()}>
        {t('mfaSetup')}
      </Link>
    ),
  };
}

async function MfaRequiredScreen() {
  return <PanelDurum {...await mfaStep()} />;
}

/** Aynı uyarı, sayfanın yalnız bir bölümü MFA istediğinde o bölümün yerinde (WEB-207). */
export async function MfaRequiredCard() {
  return <BolumDurumu {...await mfaStep()} />;
}

/**
 * Org paneli 403'ü (WEB-010): `students.verification_required` → öğrenci doğrulama sayfası; gerisi `ForbiddenScreen`.
 */
export async function OrgForbidden({ code }: { code?: string }) {
  const t = await getTranslations('org.forbidden');
  return (
    <ForbiddenScreen
      code={code}
      title={t('title')}
      fallback={t('body')}
      action={
        code === 'students.verification_required' ? (
          <Link href={EDU_VERIFICATION_PATH} className={buttonVariants()}>
            {t('verify')}
          </Link>
        ) : undefined
      }
    />
  );
}

/** Yalnız şirketin öğrenci sayfalarında. Diğer askı hataları kendi genel metnini korur. */
export async function StudentDataSuspended() {
  const t = await getTranslations('org.forbidden');
  return <PanelDurum title={t('title')} body={t('studentDataSuspended')} />;
}
