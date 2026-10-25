'use client';

import { useTranslations } from 'next-intl';

/**
 * Yerinde kalan formların (profil, ayarlar) "kaydedildi" bildirimi. Canlı bölge (`role="status"`) her zaman
 * DOM'dadır, yalnız metni değişir: ekran okuyucu değişikliği duyurur.
 */
export function SavedStatus({ saved }: { saved: boolean }) {
  const t = useTranslations('forms');
  return <p role="status">{saved ? t('saved') : null}</p>;
}
