'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { cardClassName } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import { cancelMyRegistration } from '@/lib/api/generated/endpoints/events/events';
import { CancelMyRegistrationBody } from '@/lib/api/generated/zod/events/events.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

const schema = z.object({ reason: blankAsUndefined(CancelMyRegistrationBody.shape.reason) });

/**
 * Kaydı iptal (`cancelMyRegistration`): onaylı kayıt iptal edilir (bilet geçersiz, sıradaki kişi yeri alır), bekleyen
 * ya da bekleme listesindeki kayıt geri çekilir. Gerekçe isteğe bağlı. Süre geçtiyse Go `events.registration_closed`.
 * Başarıdan sonra kayıt sayfası sunucuda yeniden çizilir.
 */
export function CancelRegistrationForm({ registrationId }: { registrationId: string }) {
  const t = useTranslations('myEvents.cancel');
  const router = useRouter();
  const [done, setDone] = useState(false);
  const form = useApiForm(schema, { reason: '' });
  if (done) return <ResultPanel title={t('done')} />;
  return (
    <section aria-labelledby="cancel-registration-title" className={cn(cardClassName, 'mb-6')}>
      <h2 id="cancel-registration-title">{t('title')}</h2>
      <p className="text-muted-foreground">{t('intro')}</p>
      <ApiForm
        id="cancel-registration"
        form={form}
        labels={{ reason: t('reason') }}
        submit={async (values) => okData(await cancelMyRegistration(registrationId, values))}
        onSuccess={() => {
          setDone(true);
          router.refresh();
        }}
      >
        <TextAreaField name="reason" hint={t('reasonHint')} rows={2} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </section>
  );
}
