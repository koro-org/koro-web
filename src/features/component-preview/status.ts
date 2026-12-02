/**
 * Önizlemenin durum sekmeleri (`?durum=`). `'use client'` modülünden ayrı: sunucu sayfası (`page.tsx`) bu sabitleri
 * kullanır; istemci modülünden içe aktarılan değer sunucuda yalnız istemci başvurusudur (dizi değil).
 */
export const PREVIEW_PATH = '/bilesenler';
export const PREVIEW_STATUSES = ['all', 'failed', 'paused'] as const;
export type PreviewStatus = (typeof PREVIEW_STATUSES)[number];

export function previewStatus(value: string | string[] | undefined): PreviewStatus {
  return PREVIEW_STATUSES.find((status) => status === value) ?? 'all';
}
