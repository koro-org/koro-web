'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton } from '@/components/forms/fields';
import {
  KoroSheet,
  KoroSheetClose,
  KoroSheetContent,
  KoroSheetTrigger,
} from '@/components/koro/koro-sheet';
import { buttonVariants } from '@/components/ui/button';
import { EVENTS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { requestImportedEventRemoval } from '@/lib/api/generated/endpoints/ingest/ingest';
import { RequestImportedEventRemovalBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/** Gerekçe kodları sözleşmeden (`personal_data|incorrect|copyright|cancelled|other`); serbest metin alanı yok. */
export const REMOVAL_REASONS = RequestImportedEventRemovalBody.shape.reason.options;

const schema = z.object({ reason: RequestImportedEventRemovalBody.shape.reason });

/**
 * "Bilgi hatalı mı? **Bildir**" (koro-design S1 `#bildir-sheet`; 07 §6.2, WEB-092 `requestImportedEventRemoval`,
 * BE-210): metin düğmesi pencereyi açar: "Bu kayıtta ne yanlış?", gerekçe radyoları (5), "Hesap gerekmez.", Vazgeç ·
 * Bildir. Oturum gerekmez, gövde yalnız gerekçe kodu (kişisel veri toplanmaz). Go 202 → kayıt anında gizlenir;
 * pencere "Teşekkürler. Kaydı gizledik, ekibimiz inceleyecek." + "Etkinliklere dön" olur; kapanınca tetikleyicinin yerinde
 * durum satırı kalır.
 */
export function RemovalRequest({ importedEventId }: { importedEventId: string }) {
  const t = useTranslations('importedEvents.removal');
  const idempotency = useIdempotencyKeeper();
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(false);
  const form = useApiForm(schema, {});
  const formId = `removal-${importedEventId}`;
  if (done && !open) {
    // Pencere kapanınca tetikleyicinin yerinde aynı durum satırı kalır (yeniden bildirim yok).
    return (
      <span role="status" className="text-[15px] font-medium text-foreground">
        {t('done')}
      </span>
    );
  }
  return (
    <KoroSheet open={open} onOpenChange={setOpen}>
      <KoroSheetTrigger asChild>
        <button
          type="button"
          className="-ml-2 inline-flex min-h-11 items-center rounded-full px-2 text-[15px] font-semibold text-foreground underline underline-offset-[3px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t('open')}
        </button>
      </KoroSheetTrigger>
      <KoroSheetContent
        title={t('title')}
        actions={
          done ? (
            <Link href={EVENTS_PATH} className={buttonVariants()}>
              {t('back')}
            </Link>
          ) : undefined
        }
      >
        {done ? (
          <div role="status" className="flex flex-col gap-3 pt-2">
            <p className="m-0 text-[26px] leading-8 font-bold tracking-[-0.02em]">
              {t('doneTitle')}
            </p>
            <p className="m-0 text-base leading-6 text-muted-foreground">{t('done')}</p>
          </div>
        ) : (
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
            <p className="m-0 text-[15px] leading-[22px] text-muted-foreground">{t('intro')}</p>
            <div className="mt-2 flex flex-wrap gap-3 *:flex-[1_1_auto]">
              <KoroSheetClose className={buttonVariants({ variant: 'secondary' })}>
                {t('cancel')}
              </KoroSheetClose>
              <SubmitButton>{t('submit')}</SubmitButton>
            </div>
          </ApiForm>
        )}
      </KoroSheetContent>
    </KoroSheet>
  );
}
