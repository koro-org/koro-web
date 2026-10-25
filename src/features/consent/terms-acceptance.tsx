'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { QueryStatus } from '@/components/actions/query-status';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { useRouter } from '@/i18n/navigation';
import { useGetNoticeVersion } from '@/lib/api/generated/endpoints/consent/consent';
import { useAcceptTerms } from '@/lib/api/generated/endpoints/identity/identity';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';

import { isTermsNotCurrent, termsAcceptedField } from './terms';
import { TermsField } from './terms-field';

const schema = z.object({ terms_accepted: termsAcceptedField });

/**
 * Engelleyici yeniden kabul ekranı (`TermsGate`). Başarıda sayfa verisi yenilenir (`getMe` artık kabul istemez →
 * içerik görünür); sürüm artık güncel değilse de sayfa yenilenir ve yeni sürümün metni gösterilir.
 */
export function TermsAcceptance({ noticeVersionId }: { noticeVersionId: string }) {
  const t = useTranslations('terms.gate');
  const router = useRouter();
  return (
    <main id="main">
      <h1 tabIndex={-1} ref={focusOnMount}>
        {t('title')}
      </h1>
      <p>{t('intro')}</p>
      <TermsAcceptanceForm
        id="terms-acceptance"
        noticeVersionId={noticeVersionId}
        onAccepted={() => router.refresh()}
        onStale={() => router.refresh()}
      />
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
