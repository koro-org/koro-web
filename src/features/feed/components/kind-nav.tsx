import { getTranslations } from 'next-intl/server';

import { SectionNav } from '@/features/me/components/section-nav';

import { KIND_FILTERS, KIND_PARAM, KIND_TABS, type KindFilter } from '../kinds';

/**
 * Bir adrese tür sekmesini ekler; sayfanın diğer süzgeçleri (`query`) korunur, imleç hiç taşınmaz: Go imleci tür
 * kümesine bağlar, süzgeç değişince liste baştan yüklenir.
 */
export function kindHref(
  path: string,
  filter: KindFilter | undefined,
  query: Record<string, string> = {},
): string {
  const params = new URLSearchParams(query);
  if (filter) params.set(KIND_PARAM, filter);
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

/**
 * Gönderi türü sekmeleri (WEB-084): Tümü · Etkinlikler · Fırsatlar · Gönderiler. Akışta (`/duyurular`, `takip`
 * sekmesi korunur) ve kuruluşun duyuru listesinde aynı bileşen; seçili sekme `aria-current="page"`.
 */
export async function KindNav({
  path,
  current,
  query,
}: {
  path: string;
  current: KindFilter | undefined;
  query?: Record<string, string>;
}) {
  const t = await getTranslations('feed.kinds');
  return (
    <SectionNav
      label={t('label')}
      current={kindHref(path, current, query)}
      items={KIND_TABS.map((filter) => ({
        href: kindHref(path, filter, query),
        label: t(filter ? KIND_FILTERS[filter].label : 'all'),
      }))}
    />
  );
}
