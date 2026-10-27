'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { type DefaultValues, type FieldValues, useForm, type UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';

import { useProblemAudience } from '@/lib/api/problem-audience';

import { zodIssueKey } from './zod-messages';

/**
 * Formun durum kısmı: react-hook-form + Orval'ın ürettiği Zod şeması (teknik rapor §4.1). Hata iletileri çeviri
 * anahtarıdır (`zodIssueKey`). İlk hatalı alana otomatik odak kapalıdır: gönderim hatasında odağı hata özeti alır
 * (`ApiForm`). Gönderim (istek, çift gönderim koruması, Go hatasının alanlara dağıtılması) `ApiForm`'dadır.
 */
export type ApiFormSchema = z.ZodType<FieldValues, FieldValues>;

export type ApiFormReturn<TSchema extends ApiFormSchema> = UseFormReturn<
  z.input<TSchema>,
  unknown,
  z.output<TSchema>
>;

export function useApiForm<TSchema extends ApiFormSchema>(
  schema: TSchema,
  defaultValues: DefaultValues<z.input<TSchema>>,
): ApiFormReturn<TSchema> {
  return useForm<z.input<TSchema>, unknown, z.output<TSchema>>({
    resolver: zodResolver(schema, { error: zodIssueKey }),
    defaultValues,
    shouldFocusError: false,
  });
}

/**
 * Çalışma anında seçilen çeviri anahtarları için (`errors.<code>`, `forms.errors.*`). Anahtarlar
 * `problemMessageKey` / `zodIssueKey` / `has` denetiminden geçtiği için tip denetimi burada gevşetilir.
 * `audience`: hata metninin okuru (`ProblemAudienceProvider`; WEB-026), `problemMessageKey`'e geçirilir.
 */
export function useKeyTranslator() {
  const t = useTranslations();
  const audience = useProblemAudience();
  return {
    tk: (key: string) => t(key as never),
    has: (key: string) => t.has(key as never),
    audience,
  };
}
