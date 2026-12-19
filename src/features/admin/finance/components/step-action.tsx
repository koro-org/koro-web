'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { DefaultValues, Path } from 'react-hook-form';
import type { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { AcknowledgeGate } from '@/features/company/components/acknowledge-gate';
import { type ApiFormSchema, useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { ToggleSection } from '../../components/toggle-section';

/**
 * Finans akışının tek adımı (onayla, reddet, EFT'yi kaydet, iptal et …; WEB-017). Düğme yerinde formu açar
 * (`ToggleSection`; vazgeçince odak düğmeye döner). Gövdenin kuralı ucun sözleşme şemasından (`schema`, alanlar
 * `children`); gönderim `ApiForm` kalıbıyla (çift gönderim, koşul kapısı, MFA adımı, yeniden doğrulama hatasında
 * sayfa yenileme).
 *
 * - **Geri alınamaz para adımı** (`warning`): form açık onay kutusunun (`AcknowledgeGate`) arkasındadır; gerekçe ve
 *   yeniden doğrulama kanıtı ucun sözleşmesi istiyorsa şemadadır.
 * - `Idempotency-Key`: `run` gerçek istek gövdesiyle `keyFor(body)` çağırır (aynı gövde = aynı anahtar; dosya
 *   yüklenen adımda gövde yüklemeden sonra kurulur). Başarıda anahtar sıfırlanır. Kayıt oluşturan
 *   gövdede tam IBAN varsa çağıran özetini verir (`keyFor(await bodyDigest(komut))`, WEB-137).
 * - Başarıda form kapanır, `onDone` sonucu alır (bildirim + sunucu verisini yenileme çağıranda).
 */
export type KeyFor = (body: unknown) => Record<string, string>;

export function StepAction<S extends ApiFormSchema, R>({
  id,
  label,
  submitLabel,
  destructive = false,
  intro,
  warning,
  schema,
  defaults,
  labels,
  run,
  onDone,
  children,
}: {
  id: string;
  /** Düğmenin ve adım başlığının metni. */
  label: string;
  /** Gönder düğmesi (varsayılan: `label`). */
  submitLabel?: string;
  intro?: ReactNode;
  warning?: { text: string; ack: string };
  destructive?: boolean;
  schema: S;
  defaults: DefaultValues<z.input<S>>;
  labels: Readonly<Partial<Record<Path<z.input<S>>, string>>>;
  run: (values: z.output<S>, keyFor: KeyFor) => Promise<R>;
  onDone: (result: R) => void | Promise<void>;
  children?: ReactNode;
}) {
  const t = useTranslations('admin.finance.common');
  const titleId = `${id}-title`;
  return (
    <ToggleSection label={label} destructive={destructive}>
      {(close) => {
        const form = (
          <StepForm
            id={id}
            submitLabel={submitLabel ?? label}
            destructive={destructive}
            schema={schema}
            defaults={defaults}
            labels={labels}
            run={run}
            onDone={async (result) => {
              close();
              await onDone(result);
            }}
          >
            {children}
          </StepForm>
        );
        return (
          <div role="group" aria-labelledby={titleId}>
            <p id={titleId} tabIndex={-1} ref={focusOnMount}>
              {label}
            </p>
            {intro ? <div>{intro}</div> : null}
            {warning ? (
              <AcknowledgeGate warning={warning.text} label={warning.ack}>
                {form}
              </AcknowledgeGate>
            ) : (
              form
            )}
            <button
              type="button"
              onClick={close}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('cancel')}
            </button>
          </div>
        );
      }}
    </ToggleSection>
  );
}

/** Adımın formu (yerinde açılmadan, sayfada sabit duran formlar da kullanır: ör. hakediş oluşturma). */
export function StepForm<S extends ApiFormSchema, R>({
  id,
  submitLabel,
  destructive = false,
  schema,
  defaults,
  labels,
  run,
  onDone,
  children,
}: {
  id: string;
  submitLabel: string;
  destructive?: boolean;
  schema: S;
  defaults: DefaultValues<z.input<S>>;
  labels: Readonly<Partial<Record<Path<z.input<S>>, string>>>;
  run: (values: z.output<S>, keyFor: KeyFor) => Promise<R>;
  onDone: (result: R) => void | Promise<void>;
  children?: ReactNode;
}) {
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(schema, defaults);
  return (
    <ApiForm
      id={id}
      form={form}
      labels={labels}
      submit={(values) => guard(() => run(values, (body) => idempotency.headers(body)))}
      onSuccess={async (result) => {
        idempotency.reset();
        await onDone(result);
      }}
    >
      {children}
      <SubmitButton destructive={destructive}>{submitLabel}</SubmitButton>
    </ApiForm>
  );
}
