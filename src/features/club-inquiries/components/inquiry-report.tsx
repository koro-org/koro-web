'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type RefObject, useState } from 'react';

import { useStepUpGuard } from '@/components/forms/step-up';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fieldClasses } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { displayText } from '@/features/conversations/model';
import { ReportForm } from '@/features/feed/components/report-action';
import type { ClubInquiryMessageDTO } from '@/lib/api/generated/model';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { cn } from '@/lib/utils';

import type { InquiryApi } from '../api';
import type { InquirySide } from '../model';

/** Seçimde talebin kendisi (mesaj kimlikleri UUID; çakışmaz). */
const WHOLE = 'inquiry';

/**
 * Talepte "Şikâyet et" (WEB-203; BE-292): öğrenci konuşmasındaki pencerenin kurumlar arası hâli. Kulüp ve üniversite
 * talebin kendisini ya da şirketin bir mesajını, şirket yalnız karşı tarafın mesajını seçer; kendi mesajın seçenekte
 * yok (Go 422). Karşı tarafa bildirilmez, pencere bunu söyler. `Idempotency-Key` gövde ve talebe bağlı. Sonuç (yeni /
 * zaten açık şikâyet) bildirimle duyurulur.
 */
export function InquiryReportDialog({
  open,
  onOpenChange,
  returnFocus,
  ...body
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pencere kapanınca odağın döneceği menü düğmesi. */
  returnFocus: RefObject<HTMLElement | null>;
  api: InquiryApi;
  inquiryId: string;
  side: InquirySide;
  /** Karşı tarafın ekrandaki mesajları (eskiden yeniye). */
  messages: readonly ClubInquiryMessageDTO[];
}) {
  const t = useTranslations('clubInquiries.report');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
        </DialogHeader>
        <ReportBody {...body} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Pencerenin içi: her açılışta yeniden kurulur (seçim ve anahtar o açılışa ait). */
function ReportBody({
  api,
  inquiryId,
  side,
  messages,
  onClose,
}: {
  api: InquiryApi;
  inquiryId: string;
  side: InquirySide;
  messages: readonly ClubInquiryMessageDTO[];
  onClose: () => void;
}) {
  const t = useTranslations('clubInquiries.report');
  const r = useTranslations('feed.report');
  const format = useFormatter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const options = [
    ...(side === 'host' ? [{ value: WHOLE, text: t('whole'), detail: t('wholeHint') }] : []),
    ...[...messages].reverse().map((m) => ({
      value: m.message_id,
      text: displayText(m.text),
      detail: format.dateTime(new Date(m.created_at), { dateStyle: 'medium', timeStyle: 'short' }),
    })),
  ];
  const [choice, setChoice] = useState(options[0]?.value ?? WHOLE);
  return (
    <>
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-1 p-0 text-sm font-semibold">{t('what')}</legend>
        <div className="-m-1 flex max-h-64 flex-col overflow-y-auto p-1">
          {options.map(({ value, text, detail }) => (
            <label key={value} className={fieldClasses.choice}>
              <input
                type="radio"
                name="report-target"
                value={value}
                checked={choice === value}
                onChange={() => setChoice(value)}
                className={fieldClasses.choiceInput}
              />
              <span className={cn(fieldClasses.choiceLabel, 'min-w-0 break-words')}>
                <span dir="auto" className="line-clamp-2">
                  {text}
                </span>
                <span className="block text-[13px] leading-[18px] text-muted-foreground">
                  {detail}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <ReportForm
        target={{
          target_type: 'message',
          target_id: inquiryId,
          send: (values) =>
            guard(() =>
              api.report(inquiryId, choice === WHOLE ? undefined : choice, values, (body) => ({
                headers: idempotency.headers(body),
              })),
            ),
        }}
        title={t('form')}
        note={t('note')}
        onDone={(outcome) => {
          toast.success(r(outcome));
          onClose();
        }}
        onCancel={onClose}
      />
    </>
  );
}
