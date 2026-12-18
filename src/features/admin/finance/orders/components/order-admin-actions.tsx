'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { z } from 'zod';

import { FileField, TextAreaField, TextField } from '@/components/forms/fields';
import { SectionCard } from '@/components/ui/card';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { Link, useRouter } from '@/i18n/navigation';
import { adminResolveOrderLineDispute } from '@/lib/api/generated/endpoints/orders/orders';
import { adminConfirmDirectPayment } from '@/lib/api/generated/endpoints/payments/payments';
import { AdminResolveOrderLineDisputeBody } from '@/lib/api/generated/zod/orders/orders.zod';
import { AdminConfirmDirectPaymentBody } from '@/lib/api/generated/zod/payments/payments.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { ADMIN_PATHS } from '@/lib/routes';

import { StepAction } from '../../components/step-action';

/**
 * Sipariş üzerindeki finans adımları (WEB-017):
 *
 * - **İtiraz çözümü** (`adminResolveOrderLineDispute`; 03 §5.15 `orders.line.resolve_dispute` pad + fin): teslim
 *   edildi say ya da iade et. İadede kalem iptal edilir ve Koro'nun o kalemdeki bütün parası (kısmi iade yok; tutar Go
 *   bulur, gönderilmez) iade bekleyen para listesine düşer; iadeyi finans dört gözle açar. İki sonuç da geri alınamaz.
 * - **Model C doğrudan ödeme teyidi** (`adminConfirmDirectPayment`; k27, yalnız fin; Idempotency-Key): alıcının
 *   alacaklıya yaptığı havalenin dekontu (`transfer_receipt`) ve siparişin referans kodu (finans yöneticisi kendisi
 *   yazar). Yanıtı kaybolan teyit aynı dekont ve aynı anahtarla yinelenir (`useUploadKeeper`). Doğrudan tutar Koro'nun defterine girmez; Koro ücreti de tamamlanınca sipariş ödenir. Geri alınamaz.
 */
const RESOLVE = AdminResolveOrderLineDisputeBody.shape;
const DIRECT = AdminConfirmDirectPaymentBody.shape;

export function DisputeResolution({ lineId, title }: { lineId: string; title: string }) {
  const t = useTranslations('admin.finance.orders.dispute');
  const tc = useTranslations('admin.finance.common');
  const router = useRouter();
  const [notice, setNotice] = useState<ReactNode>();
  return (
    <div>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {(['fulfilled', 'refund'] as const).map((outcome) => (
        <StepAction
          key={outcome}
          id={`dispute-${lineId}-${outcome}`}
          label={t(outcome)}
          intro={t(`${outcome}Intro`, { title })}
          warning={{ text: t(`${outcome}Warning`), ack: tc('ack') }}
          schema={z.object({ note: RESOLVE.note })}
          defaults={{ note: '' }}
          labels={{ note: t('note') }}
          run={async ({ note }, keyFor) => {
            const body = { outcome, note };
            return okData(
              await adminResolveOrderLineDispute(lineId, body, { headers: keyFor(body) }),
            );
          }}
          onDone={() => {
            setNotice(
              outcome === 'refund' ? (
                <>
                  {t('refunded')} <Link href={ADMIN_PATHS.finance.refunds}>{t('refundsLink')}</Link>
                </>
              ) : (
                t('fulfilledDone')
              ),
            );
            router.refresh();
          }}
        >
          <TextAreaField name="note" hint={tc('reasonHint')} rows={3} required />
        </StepAction>
      ))}
    </div>
  );
}

const directSchema = z.object({
  expected_order_no: filled(DIRECT.expected_order_no),
  evidence: fileSchema('transfer_receipt'),
});

export function DirectPaymentConfirmation({ orderId }: { orderId: string }) {
  const t = useTranslations('admin.finance.orders.direct');
  const tc = useTranslations('admin.finance.common');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const uploads = useUploadKeeper();
  return (
    <SectionCard aria-labelledby="order-direct-title">
      <h2 id="order-direct-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <StepAction
        id="order-direct"
        label={t('action')}
        warning={{ text: t('warning'), ack: tc('ack') }}
        schema={directSchema}
        defaults={{ expected_order_no: '' }}
        labels={{ expected_order_no: t('orderNo'), evidence: t('evidence') }}
        run={({ expected_order_no, evidence }, keyFor) =>
          uploadAndAttach(
            evidence,
            'transfer_receipt',
            async (fileId) => {
              const body = { order_id: orderId, expected_order_no, evidence_file_id: fileId };
              return okData(await adminConfirmDirectPayment(body, { headers: keyFor(body) }));
            },
            { keeper: uploads.begin({ orderId, expected_order_no }, [evidence]) },
          )
        }
        onDone={(result) => {
          setNotice(result.order.paid ? t('donePaid') : t('doneWaiting'));
          router.refresh();
        }}
      >
        <TextField
          name="expected_order_no"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="off"
          hint={t('orderNoHint')}
          required
        />
        <FileField
          name="evidence"
          accept={UPLOAD_RULES.transfer_receipt.mime_types}
          hint={t('evidenceHint', { mb: maxMegabytes('transfer_receipt') })}
          required
        />
      </StepAction>
    </SectionCard>
  );
}
