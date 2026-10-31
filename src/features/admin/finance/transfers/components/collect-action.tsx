'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { RadioGroup } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { adminListPayeeReceivables } from '@/lib/api/generated/endpoints/ledger/ledger';
import { adminCreateReceivableCollection } from '@/lib/api/generated/endpoints/payments/payments';
import type { ReceivableLineList } from '@/lib/api/generated/model';
import { AdminCreateReceivableCollectionBody } from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { formatMoney } from '@/lib/money';

import { ToggleSection } from '../../../components/toggle-section';
import { StepForm } from '../../components/step-action';
import { PayeeSearch } from '../../payees/components/payee-search';
import type { PayeeSearchRow, TransferDetailView } from '../../view';

/**
 * Havaleyi alacak tahsilatına ayırma (03 §5.16 `payments.receivable.*`, 06 H-59; BE-068/129; WEB-017/021). Kalem kimliği
 * elle yazılmaz: finans yöneticisi alacaklıyı arar (`PayeeSearch`, bellekte), Go o alacaklının **açık alacak
 * kalemlerini** verir (`adminListPayeeReceivables`: ödenmiş hakedişin sonradan iade edilen kalemleri, kalan alacak ve
 * toplam Go'nun kuruşları) ve yönetici birini seçer. Alacaklı değişince seçim formu baştan kurulur (eski seçim
 * taşınmaz). Talep `Idempotency-Key` ile; onay başka bir finans yöneticisinde.
 */
const COLLECT = AdminCreateReceivableCollectionBody.shape;

type Picked = { payee: PayeeSearchRow; lines: ReceivableLineList };

export function CollectAction({
  transfer: tr,
  onDone,
}: {
  transfer: TransferDetailView;
  onDone: () => void;
}) {
  const t = useTranslations('admin.finance.transfers.steps');
  const tc = useTranslations('admin.finance.common');
  const { tk, has } = useKeyTranslator();
  const [picked, setPicked] = useState<Picked>();
  const [errorKey, setErrorKey] = useState<string>();
  const pick = async (payee: PayeeSearchRow) => {
    setErrorKey(undefined);
    try {
      setPicked({ payee, lines: okData(await adminListPayeeReceivables(payee.payee_id)) });
    } catch (error) {
      setPicked(undefined);
      setErrorKey(problemMessageKey(error, has));
    }
  };
  const titleId = 'transfer-collect-title';
  return (
    <ToggleSection label={t('collect')}>
      {(close) => (
        <div role="group" aria-labelledby={titleId}>
          <p id={titleId} tabIndex={-1} ref={focusOnMount}>
            {t('collect')}
          </p>
          <p>{t('collectIntro')}</p>
          <PayeeSearch
            id="transfer-collect-payee"
            pick={{ label: t('collectPick'), onPick: (row) => void pick(row) }}
          />
          <p role="alert">{errorKey ? tk(errorKey) : null}</p>
          {picked ? (
            <SectionCard aria-labelledby="transfer-collect-lines-title" aria-live="polite">
              <h2 id="transfer-collect-lines-title">
                {t('collectLinesTitle', { title: picked.payee.title, org: picked.payee.org_name })}
              </h2>
              <p>
                {t('collectTotal', {
                  amount: formatMoney(picked.lines.total_amount, picked.lines.currency),
                })}
              </p>
              {picked.lines.items.length === 0 ? (
                <p>{t('collectNoLines')}</p>
              ) : (
                <StepForm
                  key={picked.payee.payee_id}
                  id="transfer-collect"
                  submitLabel={t('collect')}
                  schema={z.object({ order_line_id: COLLECT.order_line_id })}
                  defaults={{ order_line_id: '' }}
                  labels={{ order_line_id: t('collectLine') }}
                  run={async ({ order_line_id }, keyFor) => {
                    const body = { incoming_transfer_id: tr.transfer_id, order_line_id };
                    return okData(
                      await adminCreateReceivableCollection(body, { headers: keyFor(body) }),
                    );
                  }}
                  onDone={() => {
                    close();
                    onDone();
                  }}
                >
                  <RadioGroup
                    name="order_line_id"
                    required
                    options={picked.lines.items.map((line) => ({
                      value: line.line_id,
                      label: t('collectLineOption', {
                        orderNo: line.order_no,
                        amount: formatMoney(line.amount, line.currency),
                      }),
                    }))}
                  />
                </StepForm>
              )}
            </SectionCard>
          ) : null}
          <button type="button" onClick={close} className={buttonVariants({ variant: 'outline' })}>
            {tc('cancel')}
          </button>
        </div>
      )}
    </ToggleSection>
  );
}
