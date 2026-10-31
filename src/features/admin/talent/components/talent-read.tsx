'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { isUuid } from '@/lib/ids';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

import { isTalentClosed, talentHeaders, talentReasonField } from '../model';

/**
 * Talent okuması (WEB-018): önce erişim gerekçesi (ve rapor için öznenin kullanıcı kimliği, dağılım için isteğe bağlı
 * üniversite), okuma yalnız düğmeyle. Gerekçe, kimlik ve sonuç **yalnız bu bileşenin belleğinde** (adres, geçmiş,
 * sorgu önbelleği, tarayıcı deposu yok; sayfadan çıkınca kaybolur). Go her okumayı gerekçesiyle denetler. 404 =
 * denetçi uçları kapalı (bayrak; sonuç yerine durum yazılır). Yazmalardan sonra `reload` aynı girdi ve gerekçeyle
 * yeniden okur. MFA'lı oturum gerekirse `useStepUpGuard` doğrulatıp bir kez yineler.
 */
export type TalentReadInput = { userId?: string; universityId?: string };

export type TalentReadContext = {
  headers: Record<string, string>;
  input: TalentReadInput;
  reload: () => Promise<void>;
};

const uuidField = z
  .string()
  .trim()
  .toLowerCase()
  .refine((v) => v === '' || isUuid(v), { message: FORM_ERROR_KEYS.format });

export function TalentRead<T>({
  id,
  title,
  intro,
  submitLabel,
  subject = false,
  universities,
  read,
  children,
}: {
  id: string;
  title: string;
  intro: string;
  submitLabel: string;
  /** Öznenin kullanıcı kimliği zorunlu (kişi raporu). */
  subject?: boolean;
  /** Verilirse isteğe bağlı üniversite süzgeci (dağılım). */
  universities?: readonly { value: string; label: string }[];
  read: (input: TalentReadInput, headers: Record<string, string>) => Promise<T>;
  children: (data: T, context: TalentReadContext) => ReactNode;
}) {
  const t = useTranslations('admin.talent.access');
  const guard = useStepUpGuard();
  const schema = useMemo(
    () =>
      z
        .object({
          reason: talentReasonField(),
          user_id: uuidField,
          university_id: blankAsUndefined(z.string().optional()),
        })
        .superRefine((value, ctx) => {
          if (subject && !value.user_id) {
            ctx.addIssue({ code: 'custom', path: ['user_id'], message: FORM_ERROR_KEYS.required });
          }
        }),
    [subject],
  );
  const form = useApiForm(schema, { reason: '', user_id: '', university_id: '' });
  const [closed, setClosed] = useState(false);
  const [result, setResult] = useState<{
    data: T;
    headers: Record<string, string>;
    input: TalentReadInput;
    generation: number;
  }>();

  const load = async (input: TalentReadInput, headers: Record<string, string>) => {
    try {
      const data = await read(input, headers);
      setClosed(false);
      return { data, headers, input };
    } catch (error) {
      if (isTalentClosed(error)) setClosed(true);
      throw error;
    }
  };

  // Yazmadan sonra aynı gerekçeyle yeniden okuma: sonuç yerinde güncellenir (alt bileşenlerin bildirimi kalır).
  const reload = async () => {
    if (!result) return;
    const next = await guard(() => load(result.input, result.headers));
    setResult((s) => (s ? { ...next, generation: s.generation } : s));
  };

  return (
    <SectionCard aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <p>{intro}</p>
      <ApiForm
        id={id}
        form={form}
        labels={{
          reason: t('reason'),
          ...(subject ? { user_id: t('userId') } : {}),
          ...(universities ? { university_id: t('university') } : {}),
        }}
        submit={(values) =>
          guard(async () => {
            setResult(undefined);
            const input: TalentReadInput = {
              ...(subject && values.user_id ? { userId: values.user_id } : {}),
              ...(values.university_id ? { universityId: values.university_id } : {}),
            };
            return load(input, talentHeaders(values.reason));
          })
        }
        onSuccess={(value) =>
          setResult((s) => ({ ...value, generation: (s?.generation ?? 0) + 1 }))
        }
      >
        <TextField name="reason" hint={t('reasonHint')} autoComplete="off" required />
        {subject ? (
          <TextField
            name="user_id"
            hint={t('userIdHint')}
            autoComplete="off"
            spellCheck={false}
            required
          />
        ) : null}
        {universities ? (
          <SelectField
            name="university_id"
            empty={t('allUniversities')}
            options={universities}
            hint={t('universityHint')}
          />
        ) : null}
        <SubmitButton>{submitLabel}</SubmitButton>
      </ApiForm>
      {closed ? (
        <Notice role="status" className="mb-3">
          {t('closed')}
        </Notice>
      ) : null}
      <div aria-live="polite">
        {result ? (
          <div key={result.generation}>
            {children(result.data, { headers: result.headers, input: result.input, reload })}
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}
