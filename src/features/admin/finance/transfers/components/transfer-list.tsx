'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { adminQueryIncomingTransfers } from '@/lib/api/generated/endpoints/payments/payments';
import type { IncomingTransferDTO, QueryTransfersInputBody } from '@/lib/api/generated/model';
import { AdminQueryIncomingTransfersBody } from '@/lib/api/generated/zod/payments/payments.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { ADMIN_PAGE_SIZE } from '../../../list';
import { mappedPage, mapPage, toTransferView, type TransferView } from '../../view';
import { TransferRows } from './transfer-rows';

/**
 * Gelen havaleler (`adminQueryIncomingTransfers` POST gövdesi, BE-128; en yeni değer tarihi önce; 03 §5.16 `payments.transfer.list` pad +
 * fin; WEB-017). Sunucudan gelen ilk sayfa görünüm modelidir (gönderici IBAN'ı maskeli), devamı tarayıcıdan eşlenerek.
 */
function TransferListView({
  params,
  first,
}: {
  params: QueryTransfersInputBody;
  first: CursorPage<TransferView>;
}) {
  const pages = useCursorPages<TransferView>(first, (cursor) =>
    mappedPage<IncomingTransferDTO, TransferView>(
      adminQueryIncomingTransfers({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
      toTransferView,
    ),
  );
  return <TransferRows pages={pages} />;
}

/**
 * Havale arama (WEB-017). Ölçüt açıklamanın, gönderici adının ya da banka referansının bir parçası, ya da tam
 * referans kodu; değer tarihi aralığı ve durum. **KVKK:** gönderici adı kişi adı olabilir: ölçütler ve sonuçlar yalnız
 * bu bileşenin belleğindedir (adres, geçmiş, sorgu önbelleği, tarayıcı deposu, istek dizgisi yok; otomatik doldurma
 * kapalı), arama yalnız düğmeyle.
 */
const Q = AdminQueryIncomingTransfersBody.shape;

const schema = z.object({
  q: blankAsUndefined(Q.q.unwrap().trim().optional()),
  value_date_from: blankAsUndefined(Q.value_date_from.unwrap().optional()),
  value_date_to: blankAsUndefined(Q.value_date_to.unwrap().optional()),
});

type Search = {
  params: QueryTransfersInputBody;
  first: CursorPage<TransferView>;
  generation: number;
};

export function TransferSearch({
  status,
  first,
}: {
  status?: QueryTransfersInputBody['status'];
  first: CursorPage<TransferView>;
}) {
  const t = useTranslations('admin.finance.transfers.search');
  const guard = useStepUpGuard();
  const [search, setSearch] = useState<Search>();
  const form = useApiForm(schema, { q: '', value_date_from: '', value_date_to: '' });
  return (
    <>
      <SectionCard aria-labelledby="transfer-search-title">
        <h2 id="transfer-search-title">{t('title')}</h2>
        <ApiForm
          id="transfer-search"
          form={form}
          labels={{
            q: t('q'),
            value_date_from: t('from'),
            value_date_to: t('to'),
          }}
          submit={(values) =>
            guard(async () => {
              const params: QueryTransfersInputBody = {
                ...(values.q ? { q: values.q } : {}),
                ...(values.value_date_from ? { value_date_from: values.value_date_from } : {}),
                ...(values.value_date_to ? { value_date_to: values.value_date_to } : {}),
                ...(status ? { status } : {}),
              };
              const page = okData(
                await adminQueryIncomingTransfers({ ...params, limit: ADMIN_PAGE_SIZE }),
              );
              return { params, first: mapPage(page, toTransferView) };
            })
          }
          onSuccess={(result) =>
            setSearch((s) => ({ ...result, generation: (s?.generation ?? 0) + 1 }))
          }
        >
          <TextField
            name="q"
            hint={t('qHint')}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
          />
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <TextField name="value_date_from" type="date" />
            <TextField name="value_date_to" type="date" />
          </div>
          <div className="flex flex-wrap gap-2">
            <SubmitButton>{t('submit')}</SubmitButton>
            {search ? (
              <Button
                type="button"
                variant="outline"
                disabled={form.formState.isSubmitting}
                onClick={() => {
                  form.reset();
                  setSearch(undefined);
                  form.setFocus('q');
                }}
              >
                {t('clear')}
              </Button>
            ) : null}
          </div>
        </ApiForm>
      </SectionCard>
      {search ? (
        <SectionCard aria-labelledby="transfer-results-title" aria-live="polite">
          <h2 id="transfer-results-title">{t('results')}</h2>
          <TransferListView key={search.generation} params={search.params} first={search.first} />
        </SectionCard>
      ) : (
        <TransferListView params={status ? { status } : {}} first={first} />
      )}
    </>
  );
}
