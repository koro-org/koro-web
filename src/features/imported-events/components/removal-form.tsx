'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton } from '@/components/forms/fields';
import { KoroSheetClose } from '@/components/koro/koro-sheet';
import { buttonVariants } from '@/components/ui/button';
import { requestImportedEventRemoval } from '@/lib/api/generated/endpoints/ingest/ingest';
import { RequestImportedEventRemovalBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import type { useIdempotencyKeeper } from '@/lib/idempotency';

/** Gerekçe kodları sözleşmeden (`personal_data|incorrect|copyright|cancelled|other`); serbest metin alanı yok. */
const REMOVAL_REASONS = RequestImportedEventRemovalBody.shape.reason.options;

const schema = z.object({ reason: RequestImportedEventRemovalBody.shape.reason });

/** Kaldırma isteğinin gerekçe formu; form kitaplıklarıyla birlikte pencere açılınca iner (`RemovalRequest`, WEB-213). */
export function RemovalForm({
  importedEventId,
  idempotency,
  onDone,
}: {
  importedEventId: string;
  idempotency: ReturnType<typeof useIdempotencyKeeper>;
  onDone: () => void;
}) {
  const t = useTranslations('importedEvents.removal');
  const form = useApiForm(schema, {});
  return (
    <ApiForm
      id={`removal-${importedEventId}-form`}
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
        onDone();
      }}
    >
      <RadioGroup
        name="reason"
        options={REMOVAL_REASONS.map((value) => ({ value, label: t(`reasons.${value}`) }))}
        required
      />
      <p className="m-0 text-[15px] leading-[22px] text-muted-foreground">{t('intro')}</p>
      <div className="mt-2 flex flex-wrap gap-3 *:flex-[1_1_auto]">
        <KoroSheetClose className={buttonVariants({ variant: 'secondary' })}>
          {t('cancel')}
        </KoroSheetClose>
        <SubmitButton>{t('submit')}</SubmitButton>
      </div>
    </ApiForm>
  );
}
