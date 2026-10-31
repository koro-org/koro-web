'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { TextAreaField } from '@/components/forms/fields';
import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { EvidenceStateNote } from '@/features/files/components/evidence-file';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminApproveReceivableCollection,
  adminListReceivableCollections,
  adminRejectReceivableCollection,
} from '@/lib/api/generated/endpoints/payments/payments';
import type {
  AdminListReceivableCollectionsParams,
  ReceivableCollectionDTO,
} from '@/lib/api/generated/model';
import {
  AdminApproveReceivableCollectionBody,
  AdminRejectReceivableCollectionBody,
} from '@/lib/api/generated/zod/payments/payments.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { useEnumLabel } from '../../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../../list';
import { canHint } from '../../../roles';
import { Eye, Field, WaitingNote } from '../../components/eyes';
import { StepAction } from '../../components/step-action';
import { type ReceivableStep, receivableSteps } from '../../four-eyes';

/**
 * Alacak tahsilatları (`adminListReceivableCollections`; 03 §5.16 `payments.receivable.*`, §6.1; BE-068; WEB-017).
 * Hakedişi ödenmiş bir kalem sonradan iade edilince alacaklının Koro'ya borcu doğar (06 H-59); alacaklı bu borcu
 * havaleyle öderse finans o havaleyi (dekontlu, eşleşmemiş) kalemin alacağına ayırır. Tutar havalenin tamamıdır
 * (Go'nun). Talep edenden **farklı** bir fin yeniden doğrulamayla onaylar: tahsilat, banka dekontu ve dengeli defter
 * kaydı birlikte yazılır (geri alınamaz; otomatik hakediş mahsubu yok). Ret herhangi bir fin, havale serbest kalır.
 * Kaynak havalenin dekontu reddedilmişse kısa not; yenileme havale sayfasında (tahsilat aynı dosyayı izler, BE-154b).
 */
const F = ADMIN_PATHS.finance;
const APPROVE = AdminApproveReceivableCollectionBody.shape;
const REJECT = AdminRejectReceivableCollectionBody.shape;

export function ReceivableListView({
  params,
  first,
  me,
  roles,
  reauth,
}: {
  params: AdminListReceivableCollectionsParams;
  first: CursorPage<ReceivableCollectionDTO>;
  me: string;
  roles: readonly string[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.finance.receivables');
  const label = useEnumLabel();
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<ReceivableCollectionDTO>(first, (cursor) =>
    adminListReceivableCollections({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  const canManage = canHint(roles, 'receivableManage');
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((c) => {
          const hint = receivableSteps(c, me);
          return (
            <CardListItem key={c.collection_id}>
              <article aria-labelledby={`receivable-${c.collection_id}`}>
                <h2 id={`receivable-${c.collection_id}`}>
                  {formatMoney(c.amount, c.currency)} ·{' '}
                  {label('admin.finance.receivables.statuses', c.status)}
                </h2>
                <DescriptionList>
                  <dt>{t('fields.transfer')}</dt>
                  <dd>
                    <Link href={F.transfer(c.incoming_transfer_id)}>
                      {t('fields.transferLink', { ref: c.bank_reference })}
                    </Link>
                  </dd>
                  <dt>{t('fields.line')}</dt>
                  <dd>
                    <Link href={F.order(c.order_id)}>{t('fields.orderLink')}</Link> ·{' '}
                    <code>{c.order_line_id}</code>
                  </dd>
                  <dt>{t('fields.payee')}</dt>
                  <dd>
                    <Link href={F.payee(c.org_id, c.payee_id)}>{t('fields.payeeLink')}</Link>
                  </dd>
                  <Eye
                    label={t('fields.requested')}
                    by={c.requested_by}
                    at={c.created_at}
                    me={me}
                  />
                  <Eye label={t('fields.approved')} by={c.approved_by} at={c.approved_at} me={me} />
                  <Eye label={t('fields.rejected')} by={c.rejected_by} at={c.rejected_at} me={me} />
                  <Field label={t('fields.rejectionReason')} value={c.rejection_reason} />
                </DescriptionList>
                <EvidenceStateNote purpose="transfer_receipt" state={c.receipt_file_state} />
                {canManage ? <WaitingNote waiting={hint.waiting} /> : null}
                {canManage
                  ? hint.steps.map((step) => (
                      <ReceivableStepAction
                        key={step}
                        step={step}
                        collection={c}
                        reauth={reauth}
                        onDone={() => {
                          setNotice(t(`results.${step}`));
                          router.refresh();
                        }}
                      />
                    ))
                  : null}
              </article>
            </CardListItem>
          );
        })}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function ReceivableStepAction({
  step,
  collection: c,
  reauth,
  onDone,
}: {
  step: ReceivableStep;
  collection: ReceivableCollectionDTO;
  reauth: ReauthKind;
  onDone: () => void;
}) {
  const t = useTranslations('admin.finance.receivables.steps');
  const tc = useTranslations('admin.finance.common');
  const reauthLabels = useReauthLabels(reauth);
  const id = `receivable-${c.collection_id}-${step}`;
  return step === 'approve' ? (
    <StepAction
      id={id}
      label={t('approve')}
      intro={t('approveIntro', { amount: formatMoney(c.amount, c.currency) })}
      warning={{ text: t('approveWarning'), ack: tc('ack') }}
      schema={z.object({ reauth: reauthSchema(APPROVE.reauth, reauth) })}
      defaults={{ reauth: EMPTY_REAUTH }}
      labels={reauthLabels}
      run={async (body, keyFor) =>
        okData(
          await adminApproveReceivableCollection(c.collection_id, body, { headers: keyFor(body) }),
        )
      }
      onDone={onDone}
    >
      <ReauthField kind={reauth} />
    </StepAction>
  ) : (
    <StepAction
      id={id}
      label={t('reject')}
      schema={z.object({ note: REJECT.note })}
      defaults={{ note: '' }}
      labels={{ note: t('note') }}
      run={async (body, keyFor) =>
        okData(
          await adminRejectReceivableCollection(c.collection_id, body, { headers: keyFor(body) }),
        )
      }
      onDone={onDone}
    >
      <TextAreaField name="note" hint={tc('reasonHint')} rows={3} required />
    </StepAction>
  );
}
