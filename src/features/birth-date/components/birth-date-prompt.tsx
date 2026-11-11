'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { Link, useRouter } from '@/i18n/navigation';
import { useUpdateMe } from '@/lib/api/generated/endpoints/identity/identity';
import { ApiError, okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { CONSENTS_PATH, DATA_REQUESTS_PATH } from '@/lib/routes';

import { requiredBirthDate } from '../birth-date';
import { BirthDateField } from './birth-date-field';

const schema = z.object({ birth_date: requiredBirthDate });

/**
 * Kapatılamayan doğum tarihi istemi (`BirthDateGate`): neden istendiği ve tarih girilene dek hesabın 18 yaşından
 * küçük gibi korunduğu kısaca söylenir; tarih `updateMe {birth_date}` ile bir kez yazılır, başarıda sayfa verisi
 * yenilenir (`getMe` artık istemez → içerik görünür). Go tarihi başka yerden yazılmış bulursa (409
 * `identity.birth_date_locked`) ileti gösterilir ve sayfa yenilenir. Vazgeç/kapat yok; kişinin KVKK hakları
 * istemsiz açık ekranlara bağlantıyla (`isBirthDateExemptPath`).
 */
export function BirthDatePrompt() {
  const t = useTranslations('birthDate');
  const router = useRouter();
  const guard = useStepUpGuard();
  const { mutateAsync } = useUpdateMe();
  const form = useApiForm(schema, { birth_date: '' });
  return (
    <main id="main">
      <h1 tabIndex={-1} ref={focusOnMount}>
        {t('prompt.title')}
      </h1>
      <p>{t('prompt.intro')}</p>
      <p>{t('prompt.minor')}</p>
      <ApiForm
        id="birth-date"
        form={form}
        labels={{ birth_date: t('field') }}
        submit={async ({ birth_date }) => {
          try {
            return okData(await guard(() => mutateAsync({ data: { birth_date } })));
          } catch (error) {
            if (error instanceof ApiError && error.code === 'identity.birth_date_locked') {
              router.refresh();
            }
            throw error;
          }
        }}
        onSuccess={() => router.refresh()}
      >
        <BirthDateField required />
        <SubmitButton>{t('prompt.submit')}</SubmitButton>
      </ApiForm>
      <p className="mt-8 text-muted-foreground">{t('prompt.exemptIntro')}</p>
      <ul>
        <li>
          <Link href={DATA_REQUESTS_PATH}>{t('prompt.dataRequestsLink')}</Link>
        </li>
        <li>
          <Link href={CONSENTS_PATH}>{t('prompt.consentsLink')}</Link>
        </li>
      </ul>
    </main>
  );
}
