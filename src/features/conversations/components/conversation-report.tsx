'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { useStepUpGuard } from '@/components/forms/step-up';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fieldClasses } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { ReportForm } from '@/features/feed/components/report-action';
import { reportReasonBody, type ReportOutcome } from '@/features/feed/report';
import type { ContactCompanyDTO, MessageDTO } from '@/lib/api/generated/model';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { cn } from '@/lib/utils';

import type { ConversationApi } from '../api';
import { displayText } from '../model';

/** Seçimde şirketin kendisi (mesaj kimlikleri UUID; çakışmaz). */
const COMPANY = 'company';
/** Seçenekte mesajın ilk karakterleri (tamamı balonda okunur). */
const EXCERPT = 80;

/**
 * Öğrenci konuşmasındaki "Şikâyet et" (WEB-145; koro-design `konusma.html` `durum=acik`): hedefte balon başına düğme
 * ve sayfa altında "Kuruluşu şikâyet et" yok, konuşma menüsünde tek öğe var. Pencere önce neyin şikâyet edildiğini
 * sordurur: şirketin yüklü mesajlarından biri (BE-162b; en yenisi önce ve varsayılan; Go şikâyet edilen mesajla
 * öncesindeki 5 mesajı kopyalar) ya da şirketin kendisi (`target_type=org`, gönderi/kuruluş şikâyetiyle aynı uç).
 * Kendi mesajın seçenekte yok (Go'da 422). Gerekçe formu ve bilgi metni `ReportForm`'un; mesajda `Idempotency-Key`
 * gövde + mesaj kimliğine bağlı (ağ hatasından sonra aynı seçimle yeniden deneme ikinci şikâyet açmaz, başka mesaja
 * geçince yeni anahtar). Sonuç (yeni / zaten açık şikâyet) bildirimle duyurulur, pencere kapanır.
 */
export function ConversationReportDialog({
  open,
  onOpenChange,
  api,
  messages,
  company,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  api: ConversationApi;
  /** Ekrandaki mesajlar (eskiden yeniye). */
  messages: MessageDTO[];
  company?: ContactCompanyDTO;
}) {
  const t = useTranslations('conversations.detail');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t('report')}</DialogTitle>
        </DialogHeader>
        <ProblemAudienceProvider audience="reader">
          <ReportBody
            api={api}
            messages={messages}
            company={company}
            onClose={() => onOpenChange(false)}
          />
        </ProblemAudienceProvider>
      </DialogContent>
    </Dialog>
  );
}

/** Pencerenin içi: her açılışta yeniden kurulur (seçim ve anahtar o açılışa ait). */
function ReportBody({
  api,
  messages,
  company,
  onClose,
}: {
  api: ConversationApi;
  messages: MessageDTO[];
  company?: ContactCompanyDTO;
  onClose: () => void;
}) {
  const t = useTranslations('conversations.detail');
  const r = useTranslations('feed.report');
  const format = useFormatter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const theirs = messages.filter((m) => m.sender_side === 'company').reverse();
  const [choice, setChoice] = useState(() => theirs[0]?.message_id ?? COMPANY);
  const message = theirs.find((m) => m.message_id === choice);
  const done = (outcome: ReportOutcome) => {
    toast.success(r(outcome === 'existing' ? 'existing' : 'created'));
    onClose();
  };
  const options = [
    ...theirs.map((m) => ({
      value: m.message_id,
      text: excerpt(displayText(m.text)),
      detail: format.dateTime(new Date(m.created_at), { dateStyle: 'medium', timeStyle: 'short' }),
    })),
    ...(company ? [{ value: COMPANY, text: t('reportCompany', { company: company.name }) }] : []),
  ];
  return (
    <>
      {options.length > 1 ? (
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-1 p-0 text-sm font-semibold">{t('reportWhat')}</legend>
          <div className="flex max-h-64 flex-col overflow-y-auto">
            {options.map((option) => (
              <label key={option.value} className={fieldClasses.choice}>
                <input
                  type="radio"
                  name="report-target"
                  value={option.value}
                  checked={choice === option.value}
                  onChange={() => setChoice(option.value)}
                  className={fieldClasses.choiceInput}
                />
                <span className={cn(fieldClasses.choiceLabel, 'min-w-0 break-words')}>
                  <span dir="auto">{option.text}</span>
                  {'detail' in option && option.detail ? (
                    <span className="block text-[13px] leading-[18px] text-muted-foreground">
                      {option.detail}
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      {message ? (
        <ReportForm
          target={{
            target_type: 'message',
            target_id: message.message_id,
            send: (values) =>
              guard(() => {
                const body = reportReasonBody(values);
                return api.report(message.conversation_id, message.message_id, body, {
                  headers: idempotency.headers({ message: message.message_id, ...body }),
                });
              }),
          }}
          title={t('reportMessage')}
          onDone={done}
          onCancel={onClose}
        />
      ) : company ? (
        <ReportForm
          target={{ target_type: 'org', target_id: company.org_id }}
          title={r('openOrg')}
          onDone={done}
          onCancel={onClose}
        />
      ) : null}
    </>
  );
}

function excerpt(text: string): string {
  const chars = Array.from(text.replace(/\s+/g, ' ').trim());
  return chars.length > EXCERPT ? `${chars.slice(0, EXCERPT).join('')}…` : chars.join('');
}
