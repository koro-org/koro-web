'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';

import { QueryStatus } from '@/components/actions/query-status';
import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, RadioGroup, SubmitButton } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { SectionCard } from '@/components/ui/card';
import { NoticeText } from '@/features/consent/notice-text';
import { useCurrentNotices } from '@/features/consent/use-current-notices';
import { useRouter } from '@/i18n/navigation';
import { respondMyContactRequest } from '@/lib/api/generated/endpoints/messaging/messaging';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { conversationPath } from '@/lib/routes';

import { contactShareNotice, respondBody, respondFormSchema } from '../respond-body';

/**
 * İletişim talebine yanıt (`respondMyContactRequest`). Kabul şirkete profilin tamamına (seviye 3) ve güncel CV'ye
 * erişim verir; bu sonuç yanıt verilmeden önce açıkça yazılır. E-posta paylaşımı ayrı, varsayılanı kapalı bir kutudur
 * ve yalnız kabulde görünür; işaretlenirse rıza metni (`contact_info_share`) gösterilir ve kanıtı gövdeye girer.
 * Ret gerekçe istemez, şirkete gerekçe gitmez. Kabulden sonra Go'nun yanıtındaki `conversation_id` ile doğrudan açılan
 * konuşmaya gidilir (BE-162b); kimlik yoksa sonuç paneli + sayfa yenilenir.
 */
export function RespondForm({ requestId, company }: { requestId: string; company: string }) {
  const t = useTranslations('messages.respond');
  const router = useRouter();
  const notices = useCurrentNotices('student');
  const idempotency = useIdempotencyKeeper();
  const [answered, setAnswered] = useState<'accepted' | 'declined'>();
  const form = useApiForm(respondFormSchema, { decision: undefined, share_contact: false });
  const decision = useWatch({ control: form.control, name: 'decision' });
  const share = useWatch({ control: form.control, name: 'share_contact' });
  const notice = contactShareNotice(notices.data ?? []);

  if (answered)
    return <ResultPanel title={t(answered === 'accepted' ? 'acceptedDone' : 'declinedDone')} />;

  return (
    <SectionCard aria-labelledby="respond-title">
      <h2 id="respond-title">{t('title')}</h2>
      <p className="text-muted-foreground">{t('acceptMeans', { company })}</p>
      <ApiForm
        id="respond-contact-request"
        form={form}
        labels={{
          decision: t('decision'),
          ...(decision === 'accepted' ? { share_contact: t('shareContact') } : {}),
        }}
        submit={async (values) => {
          const body = respondBody(values, notice);
          return okData(
            await respondMyContactRequest(requestId, body, { headers: idempotency.headers(body) }),
          );
        }}
        onSuccess={(result, values) => {
          setAnswered(values.decision);
          if (values.decision === 'accepted' && result.conversation_id) {
            router.push(conversationPath(result.conversation_id));
          } else {
            router.refresh();
          }
        }}
      >
        <RadioGroup
          name="decision"
          required
          options={[
            { value: 'accepted', label: t('accept') },
            { value: 'declined', label: t('decline') },
          ]}
        />
        {decision === 'accepted' ? (
          <>
            <CheckboxField name="share_contact" hint={t('shareContactHint', { company })} />
            {share ? (
              notice ? (
                <NoticeText notice={notice} summary={t('readConsent')} />
              ) : (
                <QueryStatus query={notices} loading={t('noticeLoading')} />
              )
            ) : null}
          </>
        ) : null}
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
