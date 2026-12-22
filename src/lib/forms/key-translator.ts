'use client';

import { useTranslations } from 'next-intl';

import { useProblemAudience } from '@/lib/api/problem-audience';

/**
 * Çalışma anında seçilen çeviri anahtarları için (`errors.<code>`, `forms.errors.*`). Anahtarlar
 * `problemMessageKey` / `zodIssueKey` / `has` denetiminden geçtiği için tip denetimi burada gevşetilir.
 * Ayrı modül (WEB-211): düğme ve çıkış gibi form çizmeyen bileşenler react-hook-form ile zod'u getirmesin.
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
