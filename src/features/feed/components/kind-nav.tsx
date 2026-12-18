import { getTranslations } from 'next-intl/server';

import { CipBaglanti } from '@/components/koro/cip';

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
 * Gönderi türü çipleri (WEB-084; görünüm koro-design B10 `koro-cipler--serit`, WEB-111): Tümü · Etkinlikler ·
 * Fırsatlar · Gönderiler. Her çip bir adres (imleç düşer); ortak çip (`CipBaglanti`: seçili iki temada mor + onay
 * simgesi), seçili olan `aria-current="page"`. Akışta ve kuruluşun duyuru listesinde aynı bileşen.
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
    <nav aria-label={t('label')} className="mb-4">
      <ul className="m-0 flex list-none gap-2.5 overflow-x-auto p-0 pb-1">
        {KIND_TABS.map((filter) => {
          const selected = filter === current;
          return (
            <li key={filter ?? 'all'} className="shrink-0">
              <CipBaglanti
                href={kindHref(path, filter, query)}
                selected={selected}
                aria-current={selected ? 'page' : undefined}
              >
                {t(filter ? KIND_FILTERS[filter].label : 'all')}
              </CipBaglanti>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
