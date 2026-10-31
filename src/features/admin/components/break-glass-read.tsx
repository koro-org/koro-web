'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { useApiForm } from '@/lib/forms/use-api-form';

import { breakGlassHeaders, breakGlassSchema, EMPTY_BREAK_GLASS } from '../break-glass';

/**
 * Gerekçeli (break-glass) okuma bölümü (03 §6.3; WEB-015): önce gerekçe (ve isteğe bağlı destek kaydı no) istenir,
 * okuma yalnız düğmeyle yapılır; Go her okumayı denetim kaydına yazar ve tek kişiye ait veride kişiye bildirir. Sonuç
 * ve gerekçe **yalnız bu bileşenin belleğindedir** (adres çubuğu, geçmiş, sorgu önbelleği, tarayıcı deposu yok; sayfadan
 * çıkınca kaybolur). Devam sayfaları aynı başlıklarla istenir (her biri Go'da ayrı bir denetimli okumadır). Gerekçeyle
 * yeniden okuma önceki sonucu siler. MFA'lı oturum gerekirse `useStepUpGuard` doğrulatıp bir kez yineler.
 */
export function BreakGlassRead<T>({
  id,
  title,
  intro,
  submitLabel,
  optionalReason = false,
  read,
  children,
}: {
  id: string;
  title: string;
  intro: string;
  submitLabel: string;
  /** Rolü gerekçesiz okuyabilen kişi için (ör. DPO'nun rıza kayıtları; ipucu, Go karar verir). */
  optionalReason?: boolean;
  read: (headers: Record<string, string>) => Promise<T>;
  children: (data: T, headers: Record<string, string>) => ReactNode;
}) {
  const t = useTranslations('admin.breakGlass');
  const guard = useStepUpGuard();
  const schema = useMemo(() => breakGlassSchema({ optionalReason }), [optionalReason]);
  const form = useApiForm(schema, EMPTY_BREAK_GLASS);
  const [result, setResult] = useState<{
    data: T;
    headers: Record<string, string>;
    generation: number;
  }>();
  return (
    <SectionCard aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <p>{intro}</p>
      <ApiForm
        id={id}
        form={form}
        labels={{ reason: t('reason'), ticket_ref: t('ticketRef') }}
        submit={(values) =>
          guard(async () => {
            setResult(undefined);
            const headers = breakGlassHeaders(values);
            return { data: await read(headers), headers };
          })
        }
        onSuccess={(value) =>
          setResult((s) => ({ ...value, generation: (s?.generation ?? 0) + 1 }))
        }
      >
        <TextField
          name="reason"
          hint={optionalReason ? t('reasonOptionalHint') : t('reasonHint')}
          autoComplete="off"
          required={!optionalReason}
        />
        <TextField name="ticket_ref" hint={t('ticketRefHint')} autoComplete="off" />
        <SubmitButton>{submitLabel}</SubmitButton>
      </ApiForm>
      <div aria-live="polite">
        {result ? <div key={result.generation}>{children(result.data, result.headers)}</div> : null}
      </div>
    </SectionCard>
  );
}
