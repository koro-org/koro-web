'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { requestImportedEventRemoval } from '@/lib/api/generated/endpoints/ingest/ingest';
import { RequestImportedEventRemovalBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/** Gerekçe kodları sözleşmeden (`personal_data|incorrect|copyright|cancelled|other`); serbest metin alanı yok. */
export const REMOVAL_REASONS = RequestImportedEventRemovalBody.shape.reason.options;

const schema = z.object({ reason: RequestImportedEventRemovalBody.shape.reason });

/**
 * "Bilgi hatalı mı? **Bildir**" (07 §6.2; WEB-092 `requestImportedEventRemoval`, BE-210; WEB-099 detayının sayfa
 * sonu): tetikleyici bağlantı görünümlü düğme, gerekçe diyalogda (5 gerekçe). Oturum gerekmez, gövde yalnız gerekçe
 * kodu (ad, adres, serbest metin **yok**: kişisel veri toplanmaz). Go 202 → kayıt anında gizlenir, yönetim inceler;
 * diyalog "Kayıt gizlendi, ekibimiz inceleyecek" der, kapanınca tetikleyicinin yerinde aynı durum satırı kalır.
 */
export function RemovalRequest({ importedEventId }: { importedEventId: string }) {
  const t = useTranslations('importedEvents.removal');
  const ui = useTranslations('ui');
  const idempotency = useIdempotencyKeeper();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const form = useApiForm(schema, {});
  const formId = `removal-${importedEventId}`;
  if (done && !open) {
    return (
      <span role="status" className="text-sm font-medium text-success">
        {t('done')}
      </span>
    );
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-2 hover:underline"
        >
          {t('open')}
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('intro')}</DialogDescription>
        </DialogHeader>
        {done ? (
          <>
            <p role="status" className="m-0 text-sm font-medium text-success">
              {t('done')}
            </p>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">{ui('close')}</Button>
              </DialogClose>
            </DialogFooter>
          </>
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
            <SubmitButton>{t('submit')}</SubmitButton>
          </ApiForm>
        )}
      </DialogContent>
    </Dialog>
  );
}
