'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton } from '@/components/forms/fields';
import { buttonVariants } from '@/components/ui/button';
import { requestImportedEventRemoval } from '@/lib/api/generated/endpoints/ingest/ingest';
import { RequestImportedEventRemovalBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/** Gerekçe kodları sözleşmeden (`personal_data|incorrect|copyright|cancelled|other`); serbest metin alanı yok. */
export const REMOVAL_REASONS = RequestImportedEventRemovalBody.shape.reason.options;

const schema = z.object({ reason: RequestImportedEventRemovalBody.shape.reason });

/**
 * "Bu kaydın kaldırılmasını iste" (WEB-092; `requestImportedEventRemoval`, BE-210): oturum gerekmez, gövde yalnız
 * gerekçe kodu (ad, adres, serbest metin **yok**: kişisel veri toplanmaz). Go 202 → kayıt anında gizlenir, yönetim
 * inceler; kart "Kayıt gizlendi, ekibimiz inceleyecek" olur. Önbellekteki kart diğer okurlarda kısa sürede düşer.
 */
export function RemovalRequest({ importedEventId }: { importedEventId: string }) {
  const t = useTranslations('importedEvents.removal');
  const idempotency = useIdempotencyKeeper();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const form = useApiForm(schema, {});
  const formId = `removal-${importedEventId}`;
  if (done) {
    return (
      <p role="status" className="m-0 text-sm font-medium text-success">
        {t('done')}
      </p>
    );
  }
  return (
    <div className="mt-2 flex flex-col gap-2">
      <button
        type="button"
        className={buttonVariants({ variant: 'outline', size: 'sm', className: 'self-start' })}
        aria-expanded={open}
        aria-controls={open ? formId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {t('open')}
      </button>
      {open ? (
        <div id={formId}>
          <p className="text-sm text-muted-foreground">{t('intro')}</p>
          <ApiForm
            id={`${formId}-form`}
            form={form}
            labels={{ reason: t('reason') }}
            submit={async (body) =>
              okData(
                await requestImportedEventRemoval(importedEventId, body, {
                  headers: idempotency.headers(body),
                }),
              )
            }
            onSuccess={() => {
              idempotency.reset();
              setDone(true);
            }}
          >
            <RadioGroup
              name="reason"
              options={REMOVAL_REASONS.map((value) => ({ value, label: t(`reasons.${value}`) }))}
              required
            />
            <SubmitButton>{t('submit')}</SubmitButton>
          </ApiForm>
        </div>
      ) : null}
    </div>
  );
}
