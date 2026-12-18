'use client';

import { useTranslations } from 'next-intl';
import { useWatch } from 'react-hook-form';

import { QueryStatus } from '@/components/actions/query-status';
import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SubmitButton } from '@/components/forms/fields';
import { toast } from '@/components/ui/toast';
import { NoticeText } from '@/features/consent/notice-text';
import { useCurrentNotices } from '@/features/consent/use-current-notices';
import { OnayPenceresi } from '@/features/me/components/onay-penceresi';
import { useRouter } from '@/i18n/navigation';
import { respondMyContactRequest } from '@/lib/api/generated/endpoints/messaging/messaging';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { conversationPath } from '@/lib/routes';

import { contactShareNotice, respondBody, respondFormSchema } from '../respond-body';

/**
 * İletişim talebine yanıt (koro-design B20 "Yanıtın", WEB-111; `respondMyContactRequest`). Kabulün sonucu yanıttan
 * önce açıkça yazılır (şirket profilin tamamını ve güncel CV'ni görür; şimdi yalnız anonim profili). "E-posta adresimi
 * de paylaş" ayrı, varsayılanı kapalı bir kutudur (açık rıza, `share_contact`); işaretlenince rıza metni
 * (`contact_info_share`) gösterilir ve kanıtı gövdeye girer. "Kabul et" formu gönderir; "Reddet" onay penceresi açar,
 * gerekçe istemez, şirkete gerekçe gitmez. Kabulden sonra Go'nun `conversation_id`'siyle doğrudan konuşmaya gidilir
 * (BE-162b) ve kutu yenilenir; kimlik yoksa sayfa yenilenir. `Idempotency-Key` gövdeye bağlı.
 */
export function RespondForm({ requestId, company }: { requestId: string; company: string }) {
  const t = useTranslations('messages.respond');
  const router = useRouter();
  const notices = useCurrentNotices('student');
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(respondFormSchema, { decision: 'accepted', share_contact: false });
  const share = useWatch({ control: form.control, name: 'share_contact' });
  const notice = contactShareNotice(notices.data ?? []);

  return (
    <section
      aria-labelledby="respond-title"
      className="flex flex-col gap-4 rounded-koro-kart bg-card p-5 ring-[1.5px] ring-border ring-inset [&_p]:mb-0 [&>form]:mb-0"
    >
      <h2 id="respond-title" className="my-0 text-lg leading-6 font-bold">
        {t('title')}
      </h2>
      <p>{t('acceptMeans', { company })}</p>
      <p className="text-[15px] leading-[22px] text-muted-foreground">
        {t('anonymousNow', { company })}
      </p>
      <ApiForm
        id="respond-contact-request"
        form={form}
        labels={{ share_contact: t('shareContact') }}
        submit={async (values) => {
          const body = respondBody({ ...values, decision: 'accepted' }, notice);
          return okData(
            await respondMyContactRequest(requestId, body, { headers: idempotency.headers(body) }),
          );
        }}
        onSuccess={(result) => {
          toast.success(t('acceptedDone'));
          if (result.conversation_id) router.push(conversationPath(result.conversation_id));
          router.refresh();
        }}
      >
        {/* İpucu kutunun değil etiketin hizasında (`koro-talep__paylas`: 22 px kutu + 12 px aralık). */}
        <div className="[&>div>p:last-child]:pl-[34px]">
          <CheckboxField name="share_contact" hint={t('shareContactHint', { company })} />
        </div>
        {share ? (
          notice ? (
            <NoticeText notice={notice} summary={t('readConsent')} />
          ) : (
            <QueryStatus query={notices} loading={t('noticeLoading')} />
          )
        ) : null}
        <div className="flex flex-wrap items-start gap-3">
          <SubmitButton>{t('accept')}</SubmitButton>
          <OnayPenceresi
            run={() => {
              const body = { decision: 'declined' as const };
              return respondMyContactRequest(requestId, body, {
                headers: idempotency.headers(body),
              }).then(okData);
            }}
            appearance={{ variant: 'secondary' }}
            labels={{
              trigger: t('decline'),
              title: t('declineTitle'),
              description: t('declineDescription', { company }),
              confirm: t('declineConfirm'),
              done: t('declinedDone'),
            }}
          />
        </div>
      </ApiForm>
    </section>
  );
}
