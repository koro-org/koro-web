'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import type { SendMessageBody } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { messageFormSchema } from '../model';

/** Gönderme hakkını değiştiren yanıtlar: konuşmanın güncel hâli yeniden okunur (`can_send`, `status`). */
const STATE_CODES = new Set([
  'messaging.conversation_closed',
  'messaging.awaiting_reply',
  'messaging.inquiry_awaiting_reply',
  'orgs.org_suspended',
]);

/** Yazma formunun kimliği; metin alanı `<kimlik>-text` (`fieldId`). */
export const composerId = (id: string) => `composer-${id}`;

/**
 * Mesaj yaz (`send…ConversationMessage`; WEB-047): düz metin, 1–2000 karakter (sözleşmeden), kontrol/yön karakteri
 * yok. `Idempotency-Key` gövdeye bağlı (ağ hatasından sonra aynı metinle yeniden deneme ikinci mesaj açmaz), başarıda
 * sıfırlanır: aynı metni bilinçli olarak yeniden göndermek yeni mesajdır. Hatalar `ApiForm`'un özetinde (409
 * `messaging.awaiting_reply`, `messaging.conversation_closed`, 403 `orgs.org_suspended`, 429 `message_send`); bunlarda
 * konuşma yeniden okunur ve giriş kutusu `can_send`'e göre kapanır. Şirketin yöneticisi MFA'lı oturum ister
 * (`useStepUpGuard`).
 *
 * Görünüm yüzeye göre (WEB-143): öğrenci sitesinde alan ve düğme yan yana, alt kenarları hizalı (`koro-yazma`,
 * WEB-145: "Mesajın" etiketi yalnız ekran okuyucuya, alan 2 satır ve en az 104 px; 480 px altında alt alta); şirket
 * panelinde (`panel`) 96 px alan bütün genişlikte, altında açıklama (`hint`: sınır ve kalan hak) ve düğme
 * (`p4-yaz-kutu`). Kurumlar arası talebin yazışması da bunu kullanır (WEB-189): isteği `send` ile çağıran verir.
 */
export function MessageComposer<Message>({
  id,
  send,
  onSent,
  onStateChanged,
  panel = false,
  hint,
}: {
  /** Yazışmanın kimliği (`composer-<id>` formu). */
  id: string;
  send: (body: SendMessageBody, options: { headers: Record<string, string> }) => Promise<Message>;
  onSent: (message: Message) => void;
  onStateChanged: () => void;
  panel?: boolean;
  hint?: ReactNode;
}) {
  const t = useTranslations('conversations.composer');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(messageFormSchema, { text: '' });
  return (
    <ApiForm
      id={composerId(id)}
      form={form}
      labels={{ text: t(panel ? 'labelCompany' : 'label') }}
      submit={(values) =>
        guard(async () => {
          const body = { text: values.text };
          try {
            return await send(body, { headers: idempotency.headers(body) });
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
      <div
        className={
          panel
            ? 'flex flex-col items-start gap-3 [&_textarea]:min-h-24 [&_textarea]:max-w-none [&_textarea]:resize-y [&_textarea]:rounded-[10px] [&_textarea]:px-4 [&_textarea]:py-3 [&>*:first-child]:mb-0 [&>*:first-child]:w-full'
            : 'flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-end [&_label]:sr-only [&_textarea]:min-h-26 [&_textarea]:max-w-none [&_textarea]:resize-y [&>*:first-child]:mb-0 [&>*:first-child]:min-w-0 [&>*:first-child]:flex-1'
        }
      >
        <TextAreaField
          name="text"
          rows={2}
          required
          hint={hint ? <span className="panel-govde-kucuk">{hint}</span> : undefined}
        />
        <SubmitButton>{t('submit')}</SubmitButton>
      </div>
    </ApiForm>
  );
}
