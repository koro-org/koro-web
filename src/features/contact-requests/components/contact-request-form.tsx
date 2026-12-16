'use client';

import { PencilIcon, TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { DurumCipi } from '@/components/koro/panel/panel-p2';
import { HataKutusu, ikincilClassName, panelKartClassName } from '@/components/koro/panel/sayfa';
import { YanPanel } from '@/components/koro/panel/yan-panel';
import { buttonVariants } from '@/components/ui/button';
import { SheetClose, SheetTrigger } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { Link } from '@/i18n/navigation';
import { createContactRequest } from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ContactRequestCompanyDTO } from '@/lib/api/generated/model';
import { CreateContactRequestBody } from '@/lib/api/generated/zod/messaging/messaging.zod';
import { ApiError, okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';
import { cn } from '@/lib/utils';

/**
 * Takma adlı öğrenciye iletişim talebi (`createContactRequest`; WEB-013, 03 k19): konu + mesaj; alıcı yalnız şirketin
 * takma adıyla (`anon_id`) belirtilir, kimlik istemciye hiç gelmez. Bir `contact_request` birimi harcanır ve **geri
 * verilmez** (geri çekmede de); bu yüzden form uyarıyla başlar. `Idempotency-Key` zorunlu: aynı gövdeyle yeniden
 * deneme ikinci birim harcamaz. Öğrenci 14 gün içinde yanıtlar; kabul ederse düzey 3 profil açılır. İsteğe bağlı olarak
 * şirketin yayımlanmış bir fırsat çağrısı bağlanır (`opportunity_post_id`; seçenekler sunucuda
 * `listOrgPostsManage?status=published&kind=opportunity_call`, BE-127; Go yine denetler).
 */
const B = CreateContactRequestBody.shape;
const schema = z.object({
  subject: filled(B.subject),
  message: filled(B.message),
  opportunity_post_id: blankAsUndefined(B.opportunity_post_id),
});

export type OpportunityOption = { value: string; label: string };

/** Talebin gönderilemediği engeller (Go'nun cevabı): yanıt bekleyen talep (409), hak yok (403), profil kapalı (404). */
type Block = 'pending' | 'noRight' | 'closed';

function blockOf(error: unknown): Block | undefined {
  if (!(error instanceof ApiError)) return undefined;
  if (error.code === 'messaging.request_pending') return 'pending';
  if (error.code === 'entitlements.not_entitled') return 'noRight';
  if (error.status === 404) return 'closed';
  return undefined;
}

/**
 * Profil sayfasının "İletişim" kartı (koro-design `aday.html` sağ sütun, `#talep-formu` yan paneli; WEB-114):
 * gizlilik notu, "İletişim talebi gönder" (form sağdan yan panelde açılır; ilk odak Vazgeç), denetim notu. Gönderilince
 * kartta "Yanıt bekliyor" + "İletişim taleplerine git"; Go 404 (profil kapandı) → "Bu profile şu an talep
 * gönderilemiyor."
 */
export function ContactRequestForm({
  orgId,
  anonId,
  opportunities = [],
  remaining,
  admin = true,
}: {
  orgId: string;
  anonId: string;
  /** Şirketin yayımlanmış fırsat çağrıları (yalnız kimlik + başlık). */
  opportunities?: readonly OpportunityOption[];
  /** Kalan iletişim talebi hakkı (Go'nun `available[].remaining`'i; yoksa satır yok). */
  remaining?: number;
  /** Hak satın alma bağlantısı (yönetici ipucu). */
  admin?: boolean;
}) {
  const t = useTranslations('contactRequests.form');
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<ContactRequestCompanyDTO>();
  const [block, setBlock] = useState<Block>();
  const paths = orgPanelPaths('company', orgId);
  return (
    <section
      aria-labelledby="aday-iletisim"
      className={cn(panelKartClassName, 'flex flex-col gap-3')}
    >
      <h2 id="aday-iletisim" className="m-0 panel-baslik-3">
        {t('cardTitle')}
      </h2>
      <p className={ikincilClassName}>{t('privacy')}</p>
      {sent ? (
        <div role="status" className="flex flex-col items-start gap-3">
          <DurumCipi ton="uyari" simge="saat">
            {t('pendingChip')}
          </DurumCipi>
          <p className={ikincilClassName}>{t('sentBody')}</p>
          <Link
            href={paths.company.contactRequest(sent.request_id)}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t('sentLink')}
          </Link>
        </div>
      ) : block === 'closed' ? (
        <p className="m-0">{t('closed')}</p>
      ) : (
        <YanPanel
          open={open}
          onOpenChange={setOpen}
          title={t('title')}
          description={t('candidate', { code: anonId })}
          trigger={
            <SheetTrigger asChild>
              <button type="button" className={buttonVariants({ size: 'sm', className: 'w-fit' })}>
                {t('open')}
              </button>
            </SheetTrigger>
          }
        >
          <ContactForm
            orgId={orgId}
            anonId={anonId}
            opportunities={opportunities}
            remaining={remaining}
            admin={admin}
            block={block}
            onBlock={setBlock}
            onSent={(request) => {
              setSent(request);
              setOpen(false);
              toast.success(t('sentToast'));
            }}
          />
        </YanPanel>
      )}
      <p className={ikincilClassName}>{t('auditNote')}</p>
    </section>
  );
}

function ContactForm({
  orgId,
  anonId,
  opportunities,
  remaining,
  admin,
  block,
  onBlock,
  onSent,
}: {
  orgId: string;
  anonId: string;
  opportunities: readonly OpportunityOption[];
  remaining?: number;
  admin: boolean;
  block?: Block;
  onBlock: (block: Block) => void;
  onSent: (request: ContactRequestCompanyDTO) => void;
}) {
  const t = useTranslations('contactRequests.form');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(schema, { subject: '', message: '', opportunity_post_id: '' });
  const id = `contact-${anonId}`;
  return (
    <ApiForm
      id={id}
      form={form}
      aria-label={t('title')}
      labels={{
        subject: t('subject'),
        message: t('message'),
        opportunity_post_id: t('opportunity'),
      }}
      submit={(values) =>
        guard(async () => {
          const body = { anon_id: anonId, ...values };
          try {
            return okData(
              await createContactRequest(orgId, body, { headers: idempotency.headers(body) }),
            );
          } catch (error) {
            const found = blockOf(error);
            if (found) onBlock(found);
            throw error;
          }
        })
      }
      onSuccess={(request) => {
        idempotency.reset();
        onSent(request);
      }}
    >
      <div className="flex flex-col gap-4">
        {block === 'pending' || block === 'noRight' ? (
          <HataKutusu
            small
            icon={TriangleAlertIcon}
            title={t(`blocks.${block}.title`)}
            body={t(`blocks.${block}.body`)}
            action={
              block === 'noRight' ? (
                admin ? (
                  <Link
                    href={orgPanelPaths('company', orgId).offerings}
                    className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                  >
                    {t('blocks.noRight.buy')}
                  </Link>
                ) : (
                  <span className={ikincilClassName}>{t('blocks.noRight.adminOnly')}</span>
                )
              ) : undefined
            }
          />
        ) : null}
        <TextField name="subject" autoComplete="off" required />
        <TextAreaField name="message" rows={4} required />
        {opportunities.length > 0 ? (
          <SelectField
            name="opportunity_post_id"
            empty={t('noOpportunity')}
            options={opportunities}
          />
        ) : null}
        <p className={ikincilClassName}>{t('unitWarning')}</p>
        <p className={ikincilClassName}>{t('privacy')}</p>
        {remaining !== undefined ? (
          <p className="m-0 flex items-start gap-2 panel-govde">
            <PencilIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
            {t('remaining', { count: remaining })}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3 border-t pt-4">
          <SheetClose asChild>
            <button
              type="button"
              autoFocus
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('cancel')}
            </button>
          </SheetClose>
          {block === 'pending' || block === 'noRight' ? (
            <button type="button" disabled className={buttonVariants({ size: 'sm' })}>
              {t('submit')}
            </button>
          ) : (
            <SubmitButton>{t('submit')}</SubmitButton>
          )}
        </div>
      </div>
    </ApiForm>
  );
}
