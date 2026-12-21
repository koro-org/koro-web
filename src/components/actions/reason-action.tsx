'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { useStepUpGuard } from '@/components/forms/step-up';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Gerekçe isteyen tek eylem (etkinliği iptal et, kaydı org adına iptal et, check-in'i geçersiz kıl …; WEB-010): düğme
 * yerinde küçük bir form açar (gerekçe + onay düğmesi), vazgeçince odak düğmeye döner. Gerekçenin kuralı ucun sözleşme
 * şemasından (`schema`), gövdedeki adı `field` (Go hatası `body.<field>` alana bağlanır). Gönderim `ApiForm` kalıbıyla
 * (çift gönderim, koşul kapısı, MFA adımı); başarıda form kapanır ve `onDone` çalışır.
 */
export function ReasonAction<T>({
  id,
  label,
  destructive = false,
  field,
  reasonLabel,
  hint,
  schema,
  run,
  onDone,
}: {
  id: string;
  /** Düğme ve onay metni (eylemin adı). */
  label: string;
  destructive?: boolean;
  field: string;
  reasonLabel: string;
  hint?: string;
  schema: z.ZodType<string, string>;
  run: (reason: string) => Promise<T>;
  onDone?: (value: T) => void | Promise<void>;
}) {
  const t = useTranslations('appShell.actions');
  const [open, setOpen] = useState(false);
  const returnFocus = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      button.current?.focus();
    }
  }, [open]);

  if (!open) {
    return (
      <button
        type="button"
        ref={button}
        className={buttonVariants({ variant: destructive ? 'destructive' : 'outline' })}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
    );
  }
  return (
    <ReasonForm
      id={id}
      label={label}
      destructive={destructive}
      field={field}
      reasonLabel={reasonLabel}
      hint={hint}
      schema={schema}
      run={run}
      onDone={async (value) => {
        returnFocus.current = true;
        setOpen(false);
        await onDone?.(value);
      }}
      onCancel={() => {
        returnFocus.current = true;
        setOpen(false);
      }}
      cancelLabel={t('cancel')}
      confirmLabel={t('confirm', { action: label })}
    />
  );
}

function ReasonForm<T>({
  id,
  label,
  destructive = false,
  field,
  reasonLabel,
  hint,
  schema,
  run,
  onDone,
  onCancel,
  cancelLabel,
  confirmLabel,
}: {
  id: string;
  label: string;
  destructive?: boolean;
  field: string;
  reasonLabel: string;
  hint?: string;
  schema: z.ZodType<string, string>;
  run: (reason: string) => Promise<T>;
  onDone: (value: T) => Promise<void>;
  onCancel: () => void;
  cancelLabel: string;
  confirmLabel: string;
}) {
  const guard = useStepUpGuard();
  const form = useApiForm(z.object({ [field]: schema }), { [field]: '' });
  return (
    <div role="group" aria-labelledby={`${id}-title`} className="rounded-lg border bg-card p-4">
      <p id={`${id}-title`} tabIndex={-1} ref={focusOnMount} className="mb-3 font-medium">
        {label}
      </p>
      <ApiForm
        id={id}
        form={form}
        labels={{ [field]: reasonLabel }}
        submit={(values) => guard(() => run(String(values[field] ?? '')))}
        onSuccess={(value) => onDone(value)}
      >
        <TextAreaField name={field} hint={hint} rows={3} required />
        <div className="flex flex-wrap gap-2">
          <SubmitButton destructive={destructive}>{confirmLabel}</SubmitButton>
          <button
            type="button"
            onClick={onCancel}
            className={buttonVariants({ variant: 'outline' })}
          >
            {cancelLabel}
          </button>
        </div>
      </ApiForm>
    </div>
  );
}
