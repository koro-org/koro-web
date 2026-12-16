'use client';

import { useTranslations } from 'next-intl';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import type { MessageDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import type { ConversationApi } from '../api';
import { messageFormSchema } from '../model';

/** Gönderme hakkını değiştiren yanıtlar: konuşmanın güncel hâli yeniden okunur (`can_send`, `status`). */
const STATE_CODES = new Set([
  'messaging.conversation_closed',
  'messaging.awaiting_reply',
  'orgs.org_suspended',
]);

/**
 * Mesaj yaz (`send…ConversationMessage`; WEB-047): düz metin, 1–2000 karakter (sözleşmeden), kontrol/yön karakteri
 * yok. `Idempotency-Key` gövdeye bağlı (ağ hatasından sonra aynı metinle yeniden deneme ikinci mesaj açmaz), başarıda
 * sıfırlanır: aynı metni bilinçli olarak yeniden göndermek yeni mesajdır. Hatalar `ApiForm`'un özetinde (409
 * `messaging.awaiting_reply`, `messaging.conversation_closed`, 403 `orgs.org_suspended`, 429 `message_send`); bunlarda
 * konuşma yeniden okunur ve giriş kutusu `can_send`'e göre kapanır. Şirketin yöneticisi MFA'lı oturum ister
 * (`useStepUpGuard`).
 */
export function MessageComposer({
  api,
  conversationId,
  onSent,
  onStateChanged,
}: {
  api: ConversationApi;
  conversationId: string;
  onSent: (message: MessageDTO) => void;
  onStateChanged: () => void;
}) {
  const t = useTranslations('conversations.composer');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(messageFormSchema, { text: '' });
  return (
    <ApiForm
      id={`composer-${conversationId}`}
      form={form}
      labels={{ text: t('label') }}
      submit={(values) =>
        guard(async () => {
          const body = { text: values.text };
          try {
            return await api.send(conversationId, body, { headers: idempotency.headers(body) });
          } catch (error) {
            if (error instanceof ApiError && error.code && STATE_CODES.has(error.code)) {
              onStateChanged();
            }
            throw error;
          }
        })
      }
      onSuccess={(message) => {
        idempotency.reset();
        form.reset({ text: '' });
        onSent(message);
      }}
    >
      <div className="flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-end [&>*:first-child]:min-w-0 [&>*:first-child]:flex-1">
        <TextAreaField name="text" rows={2} required />
        <SubmitButton>{t('submit')}</SubmitButton>
      </div>
    </ApiForm>
  );
}
