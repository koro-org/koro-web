'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { AcknowledgeGate } from '@/features/company/components/acknowledge-gate';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import {
  adminPublishNotice,
  adminRetireNotice,
} from '@/lib/api/generated/endpoints/consent/consent';
import type { NoticeDTO } from '@/lib/api/generated/model';
import { AdminPublishNoticeBody } from '@/lib/api/generated/zod/consent/consent.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { type NoticeStep, noticeSteps, publishImpact } from '../model';

/**
 * Metin sürümünü yayımla / emekli et (`adminPublishNotice`, `adminRetireNotice`; DPO · yeniden doğrulama). İkisi de
 * geri alınamaz: yayın aynı anahtardaki yayımlı sürümü emekli eder ve metni dondurur; emekli sürüm yeniden yayımlanmaz.
 * Bu yüzden önce etkisini söyleyen açık onay kapısı (`AcknowledgeGate`), sonra kanıt. **Kullanım koşulları** yayınında
 * uyarı ayrıdır (BE-124): bütün okurlar kabul kapısına düşer, kabul edene kadar yazamaz ve bildirim alır.
 */
export function NoticeTransition({
  notice,
  reauth,
}: {
  notice: Pick<NoticeDTO, 'notice_version_id' | 'status' | 'kind'>;
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.privacy.notices.transition');
  const router = useRouter();
  const [done, setDone] = useState<string>();
  return (
    <SectionCard aria-labelledby="admin-notice-transition-title">
      <h2 id="admin-notice-transition-title">{t('title')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {done}
      </p>
      {noticeSteps(notice).length === 0 ? <p>{t('none')}</p> : null}
      {noticeSteps(notice).map((step) => (
        <TransitionForm
          key={step}
          step={step}
          notice={notice}
          reauth={reauth}
          onDone={() => {
            setDone(t(`done.${step}`));
            router.refresh();
          }}
        />
      ))}
    </SectionCard>
  );
}

const B = AdminPublishNoticeBody.shape;

function TransitionForm({
  step,
  notice,
  reauth,
  onDone,
}: {
  step: NoticeStep;
  notice: Pick<NoticeDTO, 'notice_version_id' | 'kind'>;
  reauth: ReauthKind;
  onDone: () => void;
}) {
  const t = useTranslations('admin.privacy.notices.transition');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(z.object({ reauth: reauthSchema(B.reauth, reauth) }), {
    reauth: EMPTY_REAUTH,
  });
  const warning =
    step === 'publish' ? t(`publishWarnings.${publishImpact(notice)}`) : t('retireWarning');
  const run = step === 'publish' ? adminPublishNotice : adminRetireNotice;
  return (
    <SectionCard aria-labelledby={`admin-notice-${step}-title`}>
      <h3 id={`admin-notice-${step}-title`}>{t(`${step}.title`)}</h3>
      <AcknowledgeGate warning={warning} label={t(`${step}.ack`)}>
        <ApiForm
          id={`admin-notice-${step}`}
          form={form}
          labels={reauthLabels}
          submit={(body) =>
            guard(async () =>
              okData(
                await run(notice.notice_version_id, body, { headers: idempotency.headers(body) }),
              ),
            )
          }
          onSuccess={() => {
            idempotency.reset();
            onDone();
          }}
        >
          <ReauthField kind={reauth} />
          <SubmitButton>{t(`${step}.submit`)}</SubmitButton>
        </ApiForm>
      </AcknowledgeGate>
    </SectionCard>
  );
}
