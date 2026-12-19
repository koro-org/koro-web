'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { z } from 'zod';

import { QueryStatus } from '@/components/actions/query-status';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { HesapBaslik, HesapKarti, HesapMetin } from '@/features/auth/components/hesap';
import { Link, useRouter } from '@/i18n/navigation';
import { useGetNoticeVersion } from '@/lib/api/generated/endpoints/consent/consent';
import { useAcceptTerms } from '@/lib/api/generated/endpoints/identity/identity';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';

import { isTermsNotCurrent, termsAcceptedField } from './terms';
import { TermsField } from './terms-field';

const schema = z.object({ terms_accepted: termsAcceptedField });

/**
 * Engelleyici yeniden kabul ekranı (`TermsGate`). Başarıda sayfa verisi yenilenir (`getMe` artık kabul istemez →
 * içerik görünür); sürüm artık güncel değilse de sayfa yenilenir ve yeni sürümün metni gösterilir. `exemptHref`:
 * kabulsüz açık kalan konuşmalara bağlantı (kapat / sessize al; T-404). `exemptSection`: bu ekranda kapıdan muaf
 * kalan bölüm (güvenlik ayarlarının telefon/SMS bölümü; WEB-067), formun altında bir açıklamayla.
 */
export function TermsAcceptance({
  noticeVersionId,
  exemptHref,
  exemptSection,
}: {
  noticeVersionId: string;
  exemptHref?: string;
  exemptSection?: ReactNode;
}) {
  const t = useTranslations('terms.gate');
  const router = useRouter();
  return (
    <main id="main">
      <HesapKarti>
        <HesapBaslik headingRef={focusOnMount}>{t('title')}</HesapBaslik>
        <HesapMetin>{t('intro')}</HesapMetin>
        {exemptHref ? (
          <p className="text-muted-foreground">
            {t('exemptIntro')} <Link href={exemptHref}>{t('exemptLink')}</Link>
          </p>
        ) : null}
        <TermsAcceptanceForm
          id="terms-acceptance"
          noticeVersionId={noticeVersionId}
          onAccepted={() => router.refresh()}
          onStale={() => router.refresh()}
        />
      </HesapKarti>
      {exemptSection ? (
        <div className="mt-8 flex flex-col gap-4">
          <p className="text-muted-foreground">{t('exemptSectionIntro')}</p>
          {exemptSection}
        </div>
      ) : null}
    </main>
  );
}

/**
 * Koşul metni + zorunlu kutu + kabul (kapı ekranı ve `TermsPromptProvider` diyaloğu ortak). Metin Go'dan
 * (`getNoticeVersion`, public), kabul `POST /me/terms-acceptances` (`acceptTerms`; tarayıcı istemcisi
 * `X-Koro-Client: web` gönderir, Go kanalı buradan yazar). Go sürüm artık güncel değil derse
 * (`consent.terms_not_current`) kutu boşalır ve `onStale` yeni sürümü getirir; ileti kalır.
 */
export function TermsAcceptanceForm({
  id,
  noticeVersionId,
  onAccepted,
  onStale,
}: {
  id: string;
  noticeVersionId: string;
  onAccepted: () => void;
  onStale: () => void;
}) {
  const t = useTranslations('terms.gate');
  const guard = useStepUpGuard();
  const form = useApiForm(schema, { terms_accepted: false });
  const notice = useGetNoticeVersion(noticeVersionId, { query: { select: okData } });
  const { mutateAsync } = useAcceptTerms();

  if (!notice.data) return <QueryStatus query={notice} loading={t('loading')} />;
  return (
    <ApiForm
      id={id}
      form={form}
      labels={{ terms_accepted: t('accept') }}
      submit={async () => {
        try {
          return okData(
            await guard(() => mutateAsync({ data: { notice_version_id: noticeVersionId } })),
          );
        } catch (error) {
          if (isTermsNotCurrent(error)) {
            form.setValue('terms_accepted', false);
            onStale();
          }
          throw error;
        }
      }}
      onSuccess={onAccepted}
    >
      <p>{t('version', { version: notice.data.version })}</p>
      <TermsField notice={notice.data} />
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
