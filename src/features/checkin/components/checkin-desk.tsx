'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { noticeVariants } from '@/components/ui/notice';
import { useRouter } from '@/i18n/navigation';
import { createCheckin } from '@/lib/api/generated/endpoints/events/events';
import type { CheckinResultDTO, CreateCheckinInputBody } from '@/lib/api/generated/model';
import { CreateCheckinBody } from '@/lib/api/generated/zod/events/events.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { IDEMPOTENCY_HEADER, newIdempotencyKey } from '@/lib/idempotency';

/**
 * Kapıda elle kod girişi (`createCheckin`, `method: manual_code`; WEB-010). Kamera ile QR okuma bu sürümde yok
 * (bağımlılık + kamera izni; ticket'ta öneri). Her okutma bir "tarama"dır: `client_scan_id` + zorunlu
 * `Idempotency-Key` + cihaz saati. Aynı kodun yeniden denemesi (ağ hatası) **aynı taramayı** gönderir: Go ilk cevabı
 * yineler, çift giriş olmaz; cevap gelince sonraki kod yeni taramadır. İş sonuçları 200'dür (`result`): giriş
 * yapıldı, daha önce okutuldu (ilk okutma zamanı + okutan), onaylı değil, bilet geçersiz, başka etkinliğin bileti,
 * bulunamadı; son ikisinde katılımcı bilgisi gelmez. Katılımcı yalnız ad + soyadı baş harfiyle gösterilir; düzenleyen
 * askıdayken Go katılımcıyı ve okutanı göndermez (BE-251), sonuç adsız yazılır.
 *
 * Sonuç alanında yalnız güncel girişin durumu durur (WEB-176, K09): yeni kodun ilk karakterinde, boş gönderimde ve
 * istek sürerken önceki kişinin sonucu kalkar ("Kod kontrol ediliyor"); yanıt gelmezse "sonuç alınamadı" yazılır,
 * aynı kod yeniden gönderilir. Önceki kişinin adı ekranda tutulmaz (son okutmalar listesi ayrıdır).
 */
const schema = z.object({ manual_code: filled(CreateCheckinBody.shape.manual_code.unwrap()) });

type Pending = { code: string; body: CreateCheckinInputBody; key: string };

/** Sonuç alanının durumu: yalnız güncel girişe aittir. */
type Desk =
  | { phase: 'idle' }
  | { phase: 'checking' }
  | { phase: 'failed'; code: string }
  | { phase: 'done'; result: CheckinResultDTO };

const IDLE: Desk = { phase: 'idle' };

export function CheckinDesk({ eventId }: { eventId: string }) {
  const t = useTranslations('checkin.desk');
  const router = useRouter();
  const guard = useStepUpGuard();
  const pending = useRef<Pending | null>(null);
  const [desk, setDesk] = useState<Desk>(IDLE);
  const form = useApiForm(schema, { manual_code: '' });

  // Yeni kod yazılınca önceki sonuç kalkar. Başarısız kodun kendisi yeniden gönderilecekse uyarı kalır.
  useEffect(() => {
    const sub = form.watch((values, { name, type }) => {
      if (type !== 'change' || name !== 'manual_code') return;
      const code = (values.manual_code ?? '').trim();
      setDesk((d) => (d.phase === 'done' || (d.phase === 'failed' && d.code !== code) ? IDLE : d));
    });
    return () => sub.unsubscribe();
  }, [form]);

  const scan = (code: string): Pending => {
    if (pending.current?.code !== code) {
      pending.current = {
        code,
        body: {
          method: 'manual_code',
          manual_code: code,
          client_scan_id: crypto.randomUUID(),
          scanned_at: new Date().toISOString(),
        },
        key: newIdempotencyKey(),
      };
    }
    return pending.current;
  };

  return (
    <SectionCard aria-labelledby="checkin-desk-title">
      <h2 id="checkin-desk-title">{t('title')}</h2>
      <p className="text-muted-foreground">{t('intro')}</p>
      {/* Kapıda hızlı okuma: büyük, eş aralıklı kod alanı ve tam genişlik düğme (WEB-048b). */}
      {/* Boş ya da geçersiz gönderimde de önceki sonuç kalkar; istek sürerken (`checking`) dokunulmaz. */}
      <div
        className="[&_button[type=submit]]:w-full sm:[&_button[type=submit]]:w-auto [&_input]:font-mono [&_input]:text-2xl [&_input]:tracking-widest"
        onSubmitCapture={() => setDesk((d) => (d.phase === 'checking' ? d : IDLE))}
      >
        <ApiForm
          id="checkin-desk"
          form={form}
          labels={{ manual_code: t('code') }}
          submit={async ({ manual_code }) => {
            const code = manual_code.trim();
            setDesk({ phase: 'checking' });
            try {
              return await guard(async () => {
                const { body, key } = scan(code);
                return okData(
                  await createCheckin(eventId, body, { headers: { [IDEMPOTENCY_HEADER]: key } }),
                );
              });
            } catch (error) {
              setDesk({ phase: 'failed', code });
              throw error;
            }
          }}
          onSuccess={(answer) => {
            pending.current = null;
            setDesk({ phase: 'done', result: answer });
            form.reset({ manual_code: '' });
            form.setFocus('manual_code');
            router.refresh();
          }}
        >
          <TextField
            name="manual_code"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="none"
            hint={t('codeHint')}
            required
          />
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      </div>
      <CheckinResult desk={desk} />
    </SectionCard>
  );
}

/** Okutma sonucunun rengi (yalnız görünüm; metin sonucu söyler). */
const RESULT_TONE = {
  ok: 'success',
  already_checked_in: 'warning',
  not_confirmed: 'destructive',
  revoked: 'destructive',
  wrong_event: 'destructive',
  not_found: 'destructive',
} as const satisfies Record<CheckinResultDTO['result'], 'success' | 'warning' | 'destructive'>;

function CheckinResult({ desk }: { desk: Desk }) {
  const t = useTranslations('checkin.results');
  const format = useFormatter();
  const time = (iso: string) => format.dateTime(new Date(iso), { timeStyle: 'short' });
  const result = desk.phase === 'done' ? desk.result : undefined;
  return (
    <div role="status" className="mt-4">
      {desk.phase === 'checking' ? (
        <p className={noticeVariants({ variant: 'info', className: 'm-0 text-base' })}>
          {t('checking')}
        </p>
      ) : null}
      {desk.phase === 'failed' ? (
        <p className={noticeVariants({ variant: 'warning', className: 'm-0 text-base' })}>
          <strong>{t('failed')}</strong> {t('failedHint')}
        </p>
      ) : null}
      {result ? (
        <div
          className={noticeVariants({
            variant: RESULT_TONE[result.result],
            className: 'border-2 text-base',
          })}
        >
          <p>
            <strong className="text-lg">{t(result.result)}</strong>
            {result.attendee ? ` · ${result.attendee.attendee_display}` : null}
          </p>
          {result.result === 'already_checked_in' && result.previous ? (
            <p>
              {result.previous.staff_display
                ? t('previous', {
                    time: time(result.previous.checked_in_at),
                    staff: result.previous.staff_display,
                  })
                : t('previousNoStaff', { time: time(result.previous.checked_in_at) })}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
